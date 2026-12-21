CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := CURRENT_TIMESTAMP; RETURN NEW; END $$;
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema='public' AND column_name='updated_at'
  LOOP EXECUTE format('CREATE TRIGGER touch_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()',t); END LOOP;
END $$;

ALTER TABLE organization_units ADD CHECK(parent_unit_id IS DISTINCT FROM id);
CREATE UNIQUE INDEX one_active_organization_root ON organization_units ((true)) WHERE parent_unit_id IS NULL AND is_active;
ALTER TABLE positions ADD CHECK(reports_to_position_id IS DISTINCT FROM id);
CREATE FUNCTION lock_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_advisory_xact_lock(7363601); RETURN NULL; END $$;
CREATE TRIGGER lock_organization_tree BEFORE INSERT OR UPDATE OR DELETE ON organization_units FOR EACH STATEMENT EXECUTE FUNCTION lock_hierarchy();
CREATE TRIGGER lock_position_tree BEFORE INSERT OR UPDATE OR DELETE ON positions FOR EACH STATEMENT EXECUTE FUNCTION lock_hierarchy();
CREATE FUNCTION validate_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_column text; has_cycle boolean;
BEGIN
  parent_column := CASE TG_TABLE_NAME WHEN 'organization_units' THEN 'parent_unit_id' ELSE 'reports_to_position_id' END;
  EXECUTE format('WITH RECURSIVE paths AS (
    SELECT id AS origin,id,%1$I AS parent,ARRAY[id] AS path,false AS cycle FROM %2$I
    UNION ALL
    SELECT w.origin,p.id,p.%1$I,w.path||p.id,p.id=ANY(w.path)
    FROM paths w JOIN %2$I p ON p.id=w.parent WHERE NOT w.cycle
  ) SELECT EXISTS(SELECT 1 FROM paths WHERE cycle)',parent_column,TG_TABLE_NAME) INTO has_cycle;
  IF has_cycle THEN RAISE EXCEPTION 'Hierarchy cycle in %',TG_TABLE_NAME USING ERRCODE='23514'; END IF;
  IF TG_TABLE_NAME='organization_units' THEN
    IF EXISTS(SELECT 1 FROM organization_units c JOIN organization_units p ON p.id=c.parent_unit_id WHERE c.is_active AND NOT p.is_active)
    THEN RAISE EXCEPTION 'Active organization requires an active parent' USING ERRCODE='23514'; END IF;
    IF EXISTS(SELECT 1 FROM organization_units WHERE is_active) AND
       (SELECT count(*) FROM organization_units WHERE is_active AND parent_unit_id IS NULL)<>1
    THEN RAISE EXCEPTION 'Active organization must have exactly one root' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER validate_organization_tree AFTER INSERT OR UPDATE OR DELETE ON organization_units DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_hierarchy();
CREATE CONSTRAINT TRIGGER validate_position_tree AFTER INSERT OR UPDATE OR DELETE ON positions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_hierarchy();

ALTER TABLE user_assignments ADD CHECK(valid_until IS NULL OR valid_until>valid_from);
ALTER TABLE user_assignments ADD CONSTRAINT one_occupant_per_position EXCLUDE USING gist(position_id WITH =,tstzrange(valid_from,valid_until,'[)') WITH &&) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE user_assignments ADD CONSTRAINT one_primary_assignment_per_user EXCLUDE USING gist(user_id WITH =,tstzrange(valid_from,valid_until,'[)') WITH &&) WHERE(is_primary) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE user_assignments ADD UNIQUE(id,user_id);
ALTER TABLE leads ADD CONSTRAINT customer_segment_membership FOREIGN KEY(customer_id,segment_id) REFERENCES customer_segments(customer_id,segment_id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CHECK(currency_code ~ '^[A-Z]{3}$');
ALTER TABLE logins ADD CHECK(expires_at>logged_in_at);
ALTER TABLE activities ADD CHECK((latitude IS NULL)=(longitude IS NULL));
ALTER TABLE activities ADD CHECK(latitude BETWEEN -90 AND 90);
ALTER TABLE activities ADD CHECK(longitude BETWEEN -180 AND 180);

CREATE FUNCTION valid_object_keys(keys text[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT NOT EXISTS(SELECT 1 FROM unnest(keys) AS k WHERE k IS NULL OR btrim(k)='' OR k ~* '^(https?|data|file):');
$$;
ALTER TABLE activities ADD CHECK(valid_object_keys(photo_keys));
ALTER TABLE leave_requests ADD CHECK(valid_object_keys(attachment_keys));
ALTER TABLE content_items ADD CHECK(valid_object_keys(media_keys));
ALTER TABLE users ADD CHECK(avatar_object_key IS NULL OR valid_object_keys(ARRAY[avatar_object_key]));

CREATE FUNCTION activity_requires_lead() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE activity uuid;
BEGIN
  IF TG_TABLE_NAME='activities' THEN activity := CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END;
  ELSE activity := CASE WHEN TG_OP='DELETE' THEN OLD.activity_id ELSE NEW.activity_id END; END IF;
  IF EXISTS(SELECT 1 FROM activities WHERE id=activity) AND NOT EXISTS(SELECT 1 FROM lead_activities WHERE activity_id=activity)
  THEN RAISE EXCEPTION 'Activity must have at least one lead' USING ERRCODE='23514'; END IF;
  IF TG_TABLE_NAME='lead_activities' AND TG_OP='UPDATE' THEN
    IF OLD.activity_id IS DISTINCT FROM NEW.activity_id AND
       EXISTS(SELECT 1 FROM activities WHERE id=OLD.activity_id) AND NOT EXISTS(SELECT 1 FROM lead_activities WHERE activity_id=OLD.activity_id)
    THEN RAISE EXCEPTION 'Original activity must retain at least one lead' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER activity_has_lead AFTER INSERT OR UPDATE ON activities DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION activity_requires_lead();
CREATE CONSTRAINT TRIGGER activity_pair_has_lead AFTER INSERT OR UPDATE OR DELETE ON lead_activities DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION activity_requires_lead();

ALTER TABLE leave_requests ADD CHECK(end_date>=start_date);
ALTER TABLE leave_requests ADD CHECK((decided_by IS NULL)=(decided_at IS NULL));
ALTER TABLE leave_requests ADD CHECK(decided_at IS NULL OR decided_at>=submitted_at);
ALTER TABLE leave_requests ADD CHECK(decided_by IS NULL OR decided_by<>applicant_user_id);
ALTER TABLE leave_requests ADD CONSTRAINT applicant_assignment_matches_user FOREIGN KEY(applicant_assignment_id,applicant_user_id) REFERENCES user_assignments(id,user_id);
CREATE FUNCTION validate_leave_request() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a user_assignments%ROWTYPE; status_code text; parent uuid;
BEGIN
  IF TG_OP='INSERT' OR ROW(NEW.applicant_assignment_id,NEW.approver_position_id,NEW.submitted_at) IS DISTINCT FROM ROW(OLD.applicant_assignment_id,OLD.approver_position_id,OLD.submitted_at) THEN
    SELECT * INTO a FROM user_assignments WHERE id=NEW.applicant_assignment_id;
    IF NEW.submitted_at<a.valid_from OR (a.valid_until IS NOT NULL AND NEW.submitted_at>=a.valid_until)
    THEN RAISE EXCEPTION 'Applicant assignment is not valid at submission' USING ERRCODE='23514'; END IF;
    SELECT reports_to_position_id INTO parent FROM positions WHERE id=a.position_id;
    IF parent IS DISTINCT FROM NEW.approver_position_id
    THEN RAISE EXCEPTION 'Approver position must be direct supervisor of applicant assignment' USING ERRCODE='23514'; END IF;
  END IF;
  SELECT code INTO status_code FROM leave_statuses WHERE id=NEW.status_id;
  IF status_code='APPROVED' AND NEW.decided_by IS NULL THEN RAISE EXCEPTION 'Approved request needs decision actor and time' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validate_leave BEFORE INSERT OR UPDATE ON leave_requests FOR EACH ROW EXECUTE FUNCTION validate_leave_request();
ALTER TABLE attendance ADD UNIQUE(user_id,business_date);
CREATE FUNCTION validate_attendance_leave() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mode text; valid boolean;
BEGIN
 SELECT code INTO mode FROM work_modes WHERE id=NEW.work_mode_id;
 IF mode='CUTI' THEN
   SELECT EXISTS(SELECT 1 FROM leave_requests l JOIN leave_statuses s ON s.id=l.status_id
     WHERE l.id=NEW.leave_request_id AND l.applicant_user_id=NEW.user_id AND s.code='APPROVED'
       AND NEW.business_date BETWEEN l.start_date AND l.end_date) INTO valid;
   IF NOT valid THEN RAISE EXCEPTION 'CUTI needs approved request for same user and date' USING ERRCODE='23514'; END IF;
 ELSIF NEW.leave_request_id IS NOT NULL THEN RAISE EXCEPTION 'Work attendance must not reference leave' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_attendance BEFORE INSERT OR UPDATE ON attendance FOR EACH ROW EXECUTE FUNCTION validate_attendance_leave();

ALTER TABLE content_target_rules ADD CHECK(num_nonnulls(user_id,organization_unit_id,position_id,role_id,lead_id,product_id,segment_id,lead_type_id,status_class_id)>0);
ALTER TABLE content_target_rules ADD CHECK(NOT include_descendants OR organization_unit_id IS NOT NULL);
ALTER TABLE content_deliveries ADD UNIQUE(content_item_id,user_id);

CREATE INDEX positions_parent ON positions(reports_to_position_id);
CREATE INDEX positions_unit ON positions(organization_unit_id);
CREATE INDEX assignments_user_period ON user_assignments(user_id,valid_from,valid_until);
CREATE INDEX assignments_position_period ON user_assignments(position_id,valid_from,valid_until);
CREATE INDEX leads_creator_date ON leads(created_by,created_at);
CREATE INDEX leads_owner_status ON leads(assigned_to_user_id,current_status_id);
CREATE INDEX leads_unit_status ON leads(organization_unit_id,current_status_id);
CREATE INDEX leads_customer_segment ON leads(customer_id,segment_id);
CREATE INDEX activities_actor_date ON activities(performed_by,occurred_at);
CREATE INDEX lead_activities_activity ON lead_activities(activity_id,lead_id);
CREATE INDEX lead_events_timeline ON lead_events(lead_id,occurred_at);
CREATE INDEX leave_request_queue ON leave_requests(approver_position_id,status_id,submitted_at);
CREATE INDEX content_rule_content ON content_target_rules(content_item_id);
CREATE INDEX deliveries_user_read ON content_deliveries(user_id,is_read);
CREATE INDEX targets_by_target ON user_targets(target_id);
