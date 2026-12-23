-- Existing PostgreSQL schema before adoption of Flyway.
SET search_path = public;

CREATE TABLE organization_units (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    parent_unit_id uuid,
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    address text,
    region varchar(200),
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT organization_units_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE positions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    organization_unit_id uuid NOT NULL,
    reports_to_position_id uuid,
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT positions_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE roles (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT roles_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE users (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    username varchar(120) NOT NULL,
    sales_account varchar(100) NOT NULL,
    full_name varchar(200) NOT NULL,
    password_hash text NOT NULL,
    avatar_object_key text,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT users_pkey PRIMARY KEY (id),
    UNIQUE (username),
    UNIQUE (sales_account)
);

CREATE TABLE user_assignments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    position_id uuid NOT NULL,
    is_primary boolean NOT NULL DEFAULT FALSE,
    valid_from timestamptz NOT NULL,
    valid_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT user_assignments_pkey PRIMARY KEY (id)
);

CREATE TABLE user_roles (
    user_id uuid NOT NULL,
    role_id uuid NOT NULL,
    CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id)
);

CREATE TABLE user_monitoring_scopes (
    user_id uuid NOT NULL,
    organization_unit_id uuid NOT NULL,
    CONSTRAINT user_monitoring_scopes_pkey PRIMARY KEY (user_id, organization_unit_id)
);

CREATE TABLE logins (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    session_token_hash text NOT NULL,
    logged_in_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL,
    logged_out_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT logins_pkey PRIMARY KEY (id),
    UNIQUE (session_token_hash)
);

CREATE TABLE customer_categories (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT customer_categories_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE segments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    description text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT segments_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE products (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT products_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE lead_types (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT lead_types_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE lead_sources (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT lead_sources_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE status_classes (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT status_classes_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE activity_types (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activity_types_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE lead_event_types (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT lead_event_types_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE customers (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    reference_no varchar(100) NOT NULL,
    name varchar(250) NOT NULL,
    customer_category_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT customers_pkey PRIMARY KEY (id),
    UNIQUE (reference_no)
);

CREATE TABLE customer_segments (
    customer_id uuid NOT NULL,
    segment_id uuid NOT NULL,
    CONSTRAINT customer_segments_pkey PRIMARY KEY (customer_id, segment_id)
);

CREATE TABLE statuses (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    status_class_id uuid NOT NULL,
    description text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT statuses_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE leads (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    customer_id uuid NOT NULL,
    segment_id uuid NOT NULL,
    product_id uuid NOT NULL,
    organization_unit_id uuid NOT NULL,
    lead_type_id uuid NOT NULL,
    source_id uuid NOT NULL,
    created_by uuid,
    assigned_to_user_id uuid NOT NULL,
    current_status_id uuid NOT NULL,
    amount numeric(20,2) NOT NULL,
    currency_code char(3) NOT NULL,
    expired_date date,
    due_date date,
    closed_at timestamptz,
    remarks text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT leads_pkey PRIMARY KEY (id)
);

CREATE TABLE activities (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    activity_type_id uuid NOT NULL,
    performed_by uuid NOT NULL,
    occurred_at timestamptz NOT NULL,
    description text,
    photo_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
    latitude numeric(9,6),
    longitude numeric(10,6),
    location_address text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activities_pkey PRIMARY KEY (id)
);

CREATE TABLE lead_activities (
    lead_id uuid NOT NULL,
    activity_id uuid NOT NULL,
    status_id uuid NOT NULL,
    next_action_date date,
    remarks text,
    CONSTRAINT lead_activities_pkey PRIMARY KEY (lead_id, activity_id)
);

CREATE TABLE lead_events (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    lead_id uuid NOT NULL,
    event_type_id uuid NOT NULL,
    actor_user_id uuid,
    previous_status_id uuid,
    new_status_id uuid,
    previous_owner_id uuid,
    new_owner_id uuid,
    occurred_at timestamptz NOT NULL,
    remarks text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT lead_events_pkey PRIMARY KEY (id)
);

CREATE TABLE lead_comments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    lead_id uuid NOT NULL,
    author_user_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT lead_comments_pkey PRIMARY KEY (id)
);

CREATE TABLE work_modes (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT work_modes_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE leave_types (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT leave_types_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE leave_statuses (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT leave_statuses_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE leave_requests (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    applicant_user_id uuid NOT NULL,
    applicant_assignment_id uuid NOT NULL,
    approver_position_id uuid NOT NULL,
    leave_type_id uuid NOT NULL,
    status_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    reason text NOT NULL,
    attachment_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
    submitted_at timestamptz NOT NULL,
    decided_by uuid,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT leave_requests_pkey PRIMARY KEY (id)
);

CREATE TABLE attendance (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    business_date date NOT NULL,
    work_mode_id uuid NOT NULL,
    leave_request_id uuid,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT attendance_pkey PRIMARY KEY (id)
);

CREATE TABLE content_types (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT content_types_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE content_categories (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(80) NOT NULL,
    name varchar(200) NOT NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT content_categories_pkey PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE TABLE content_items (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    content_type_id uuid NOT NULL,
    category_id uuid,
    created_by uuid NOT NULL,
    title varchar(250) NOT NULL,
    subtitle text,
    body text,
    media_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
    published_at timestamptz,
    is_featured boolean NOT NULL DEFAULT FALSE,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT content_items_pkey PRIMARY KEY (id)
);

CREATE TABLE content_target_rules (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    content_item_id uuid NOT NULL,
    user_id uuid,
    organization_unit_id uuid,
    position_id uuid,
    role_id uuid,
    lead_id uuid,
    product_id uuid,
    segment_id uuid,
    lead_type_id uuid,
    status_class_id uuid,
    include_descendants boolean NOT NULL DEFAULT FALSE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT content_target_rules_pkey PRIMARY KEY (id)
);

CREATE TABLE content_deliveries (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    content_item_id uuid NOT NULL,
    user_id uuid NOT NULL,
    is_read boolean NOT NULL DEFAULT FALSE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT content_deliveries_pkey PRIMARY KEY (id)
);

CREATE TABLE targets (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name varchar(200) NOT NULL,
    target_value numeric(20,2) NOT NULL,
    description text,
    is_active boolean NOT NULL DEFAULT TRUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT targets_pkey PRIMARY KEY (id)
);

CREATE TABLE user_targets (
    user_id uuid NOT NULL,
    target_id uuid NOT NULL,
    CONSTRAINT user_targets_pkey PRIMARY KEY (user_id, target_id)
);

ALTER TABLE organization_units ADD CONSTRAINT fk_organization_units_parent_unit_id FOREIGN KEY (parent_unit_id) REFERENCES organization_units (id) ON DELETE RESTRICT;
ALTER TABLE positions ADD CONSTRAINT fk_positions_organization_unit_id FOREIGN KEY (organization_unit_id) REFERENCES organization_units (id) ON DELETE RESTRICT;
ALTER TABLE positions ADD CONSTRAINT fk_positions_reports_to_position_id FOREIGN KEY (reports_to_position_id) REFERENCES positions (id) ON DELETE RESTRICT;
ALTER TABLE user_assignments ADD CONSTRAINT fk_user_assignments_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE user_assignments ADD CONSTRAINT fk_user_assignments_position_id FOREIGN KEY (position_id) REFERENCES positions (id) ON DELETE RESTRICT;
ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_role_id FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT;
ALTER TABLE user_monitoring_scopes ADD CONSTRAINT fk_user_monitoring_scopes_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE user_monitoring_scopes ADD CONSTRAINT fk_user_monitoring_scopes_organization_unit_id FOREIGN KEY (organization_unit_id) REFERENCES organization_units (id) ON DELETE RESTRICT;
ALTER TABLE logins ADD CONSTRAINT fk_logins_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE customers ADD CONSTRAINT fk_customers_customer_category_id FOREIGN KEY (customer_category_id) REFERENCES customer_categories (id) ON DELETE RESTRICT;
ALTER TABLE customer_segments ADD CONSTRAINT fk_customer_segments_customer_id FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT;
ALTER TABLE customer_segments ADD CONSTRAINT fk_customer_segments_segment_id FOREIGN KEY (segment_id) REFERENCES segments (id) ON DELETE RESTRICT;
ALTER TABLE statuses ADD CONSTRAINT fk_statuses_status_class_id FOREIGN KEY (status_class_id) REFERENCES status_classes (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_customer_id FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_segment_id FOREIGN KEY (segment_id) REFERENCES segments (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_product_id FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_organization_unit_id FOREIGN KEY (organization_unit_id) REFERENCES organization_units (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_lead_type_id FOREIGN KEY (lead_type_id) REFERENCES lead_types (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_source_id FOREIGN KEY (source_id) REFERENCES lead_sources (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_assigned_to_user_id FOREIGN KEY (assigned_to_user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE leads ADD CONSTRAINT fk_leads_current_status_id FOREIGN KEY (current_status_id) REFERENCES statuses (id) ON DELETE RESTRICT;
ALTER TABLE activities ADD CONSTRAINT fk_activities_activity_type_id FOREIGN KEY (activity_type_id) REFERENCES activity_types (id) ON DELETE RESTRICT;
ALTER TABLE activities ADD CONSTRAINT fk_activities_performed_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE lead_activities ADD CONSTRAINT fk_lead_activities_lead_id FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE RESTRICT;
ALTER TABLE lead_activities ADD CONSTRAINT fk_lead_activities_activity_id FOREIGN KEY (activity_id) REFERENCES activities (id) ON DELETE RESTRICT;
ALTER TABLE lead_activities ADD CONSTRAINT fk_lead_activities_status_id FOREIGN KEY (status_id) REFERENCES statuses (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_lead_id FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_event_type_id FOREIGN KEY (event_type_id) REFERENCES lead_event_types (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_actor_user_id FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_previous_status_id FOREIGN KEY (previous_status_id) REFERENCES statuses (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_new_status_id FOREIGN KEY (new_status_id) REFERENCES statuses (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_previous_owner_id FOREIGN KEY (previous_owner_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE lead_events ADD CONSTRAINT fk_lead_events_new_owner_id FOREIGN KEY (new_owner_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE lead_comments ADD CONSTRAINT fk_lead_comments_lead_id FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE RESTRICT;
ALTER TABLE lead_comments ADD CONSTRAINT fk_lead_comments_author_user_id FOREIGN KEY (author_user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_applicant_user_id FOREIGN KEY (applicant_user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_applicant_assignment_id FOREIGN KEY (applicant_assignment_id) REFERENCES user_assignments (id) ON DELETE RESTRICT;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_approver_position_id FOREIGN KEY (approver_position_id) REFERENCES positions (id) ON DELETE RESTRICT;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_leave_type_id FOREIGN KEY (leave_type_id) REFERENCES leave_types (id) ON DELETE RESTRICT;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_status_id FOREIGN KEY (status_id) REFERENCES leave_statuses (id) ON DELETE RESTRICT;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_decided_by FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE attendance ADD CONSTRAINT fk_attendance_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE attendance ADD CONSTRAINT fk_attendance_work_mode_id FOREIGN KEY (work_mode_id) REFERENCES work_modes (id) ON DELETE RESTRICT;
ALTER TABLE attendance ADD CONSTRAINT fk_attendance_leave_request_id FOREIGN KEY (leave_request_id) REFERENCES leave_requests (id) ON DELETE RESTRICT;
ALTER TABLE content_items ADD CONSTRAINT fk_content_items_content_type_id FOREIGN KEY (content_type_id) REFERENCES content_types (id) ON DELETE RESTRICT;
ALTER TABLE content_items ADD CONSTRAINT fk_content_items_category_id FOREIGN KEY (category_id) REFERENCES content_categories (id) ON DELETE RESTRICT;
ALTER TABLE content_items ADD CONSTRAINT fk_content_items_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_content_item_id FOREIGN KEY (content_item_id) REFERENCES content_items (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_organization_unit_id FOREIGN KEY (organization_unit_id) REFERENCES organization_units (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_position_id FOREIGN KEY (position_id) REFERENCES positions (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_role_id FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_lead_id FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_product_id FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_segment_id FOREIGN KEY (segment_id) REFERENCES segments (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_lead_type_id FOREIGN KEY (lead_type_id) REFERENCES lead_types (id) ON DELETE RESTRICT;
ALTER TABLE content_target_rules ADD CONSTRAINT fk_content_target_rules_status_class_id FOREIGN KEY (status_class_id) REFERENCES status_classes (id) ON DELETE RESTRICT;
ALTER TABLE content_deliveries ADD CONSTRAINT fk_content_deliveries_content_item_id FOREIGN KEY (content_item_id) REFERENCES content_items (id) ON DELETE RESTRICT;
ALTER TABLE content_deliveries ADD CONSTRAINT fk_content_deliveries_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE user_targets ADD CONSTRAINT fk_user_targets_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
ALTER TABLE user_targets ADD CONSTRAINT fk_user_targets_target_id FOREIGN KEY (target_id) REFERENCES targets (id) ON DELETE RESTRICT;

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
