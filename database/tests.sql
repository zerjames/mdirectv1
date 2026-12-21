\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE fixture_ids(name text PRIMARY KEY,id uuid NOT NULL DEFAULT gen_random_uuid());
INSERT INTO fixture_ids(name) SELECT unnest(ARRAY['HQ','BR1','BR2','REG','CH1','CH2','SA1','SA2','A','B','C','D','E','CAT','S1','S2','P1','P2','TYPE','SOURCE','CUSTOMER','L1','L2','ACTTYPE','ACT1','CONTENT','ROLE','TARGET','ASSIGNC']);
CREATE FUNCTION pg_temp.fid(label text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM fixture_ids WHERE name=label $$;
CREATE FUNCTION pg_temp.check_true(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAILED: %',label; END IF; RAISE NOTICE 'PASS: %',label; END $$;
CREATE FUNCTION pg_temp.reject(statement text,expected text,label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE caught boolean:=false;
BEGIN
 BEGIN EXECUTE statement;
 EXCEPTION WHEN OTHERS THEN
   IF SQLSTATE<>expected THEN RAISE EXCEPTION 'FAILED %: expected %, got %: %',label,expected,SQLSTATE,SQLERRM; END IF;
   caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'FAILED %: invalid statement was accepted',label; END IF;
 RAISE NOTICE 'PASS: rejected %',label;
END $$;

INSERT INTO organization_units(id,parent_unit_id,code,name)
 VALUES(pg_temp.fid('HQ'),(SELECT id FROM organization_units WHERE is_active AND parent_unit_id IS NULL LIMIT 1),'TEST-HQ','Synthetic Headquarters');
INSERT INTO organization_units(id,parent_unit_id,code,name) VALUES
 (pg_temp.fid('BR1'),pg_temp.fid('HQ'),'TEST-BR1','Synthetic Branch 1'),
 (pg_temp.fid('BR2'),pg_temp.fid('HQ'),'TEST-BR2','Synthetic Branch 2');
INSERT INTO positions(id,organization_unit_id,code,name) VALUES(pg_temp.fid('REG'),pg_temp.fid('HQ'),'TEST-REG','Regional Head');
INSERT INTO positions(id,organization_unit_id,reports_to_position_id,code,name) VALUES
 (pg_temp.fid('CH1'),pg_temp.fid('BR1'),pg_temp.fid('REG'),'TEST-CH1','Branch Head'),
 (pg_temp.fid('CH2'),pg_temp.fid('BR2'),pg_temp.fid('REG'),'TEST-CH2','Branch Head'),
 (pg_temp.fid('SA1'),pg_temp.fid('BR1'),pg_temp.fid('CH1'),'TEST-SA1','Sales'),
 (pg_temp.fid('SA2'),pg_temp.fid('BR2'),pg_temp.fid('CH2'),'TEST-SA2','Sales');
INSERT INTO users(id,username,sales_account,full_name,password_hash)
 SELECT id,'test-'||lower(name),'TEST-'||name,'Synthetic '||name,'test-only-not-a-login-hash' FROM fixture_ids WHERE name IN ('A','B','C','D','E');
INSERT INTO user_assignments(user_id,position_id,is_primary,valid_from) VALUES
 (pg_temp.fid('A'),pg_temp.fid('REG'),true,'2026-01-01'),
 (pg_temp.fid('B'),pg_temp.fid('CH1'),true,'2026-01-01'),
 (pg_temp.fid('D'),pg_temp.fid('CH2'),true,'2026-01-01'),
 (pg_temp.fid('C'),pg_temp.fid('SA2'),false,'2026-01-01');
INSERT INTO user_assignments(id,user_id,position_id,is_primary,valid_from) VALUES(pg_temp.fid('ASSIGNC'),pg_temp.fid('C'),pg_temp.fid('SA1'),true,'2026-01-01');
INSERT INTO user_monitoring_scopes(user_id,organization_unit_id) VALUES(pg_temp.fid('A'),pg_temp.fid('HQ')),(pg_temp.fid('E'),pg_temp.fid('HQ'));
INSERT INTO customer_categories(id,code,name) VALUES(pg_temp.fid('CAT'),'TEST-CAT','Synthetic category');
INSERT INTO segments(id,code,name) VALUES(pg_temp.fid('S1'),'TEST-S1','Segment 1'),(pg_temp.fid('S2'),'TEST-S2','Segment 2');
INSERT INTO products(id,code,name) VALUES(pg_temp.fid('P1'),'TEST-P1','Product 1'),(pg_temp.fid('P2'),'TEST-P2','Product 2');
INSERT INTO lead_types(id,code,name) VALUES(pg_temp.fid('TYPE'),'TEST-OWN','Own Lead');
INSERT INTO lead_sources(id,code,name) VALUES(pg_temp.fid('SOURCE'),'TEST-OWN','Own');
INSERT INTO customers(id,reference_no,name,customer_category_id) VALUES(pg_temp.fid('CUSTOMER'),'000000001','Synthetic Customer',pg_temp.fid('CAT'));
INSERT INTO customer_segments VALUES(pg_temp.fid('CUSTOMER'),pg_temp.fid('S1')),(pg_temp.fid('CUSTOMER'),pg_temp.fid('S2'));
INSERT INTO leads(id,customer_id,segment_id,product_id,organization_unit_id,lead_type_id,source_id,created_by,assigned_to_user_id,current_status_id,amount,currency_code)
 SELECT pg_temp.fid(x.lead),pg_temp.fid('CUSTOMER'),pg_temp.fid(x.segment),pg_temp.fid(x.product),pg_temp.fid('BR1'),pg_temp.fid('TYPE'),pg_temp.fid('SOURCE'),pg_temp.fid('C'),pg_temp.fid('C'),(SELECT id FROM statuses WHERE code='OPEN'),100,'IDR'
 FROM (VALUES('L1','S1','P1'),('L2','S2','P2')) AS x(lead,segment,product);
UPDATE leads SET created_at='2026-12-21 00:00+07' WHERE id IN(pg_temp.fid('L1'),pg_temp.fid('L2'));
INSERT INTO activity_types(id,code,name) VALUES(pg_temp.fid('ACTTYPE'),'TEST-VISIT','Visit');
INSERT INTO activities(id,activity_type_id,performed_by,occurred_at,photo_keys,latitude,longitude,location_address)
 VALUES(pg_temp.fid('ACT1'),pg_temp.fid('ACTTYPE'),pg_temp.fid('C'),'2026-12-21 10:00+07',ARRAY['activities/test/photo-1.jpg'],-6.9,107.6,'Synthetic visit address');
INSERT INTO lead_activities(lead_id,activity_id,status_id,remarks)
 VALUES(pg_temp.fid('L1'),pg_temp.fid('ACT1'),(SELECT id FROM statuses WHERE code='CLOSED'),'Closed result'),
       (pg_temp.fid('L2'),pg_temp.fid('ACT1'),(SELECT id FROM statuses WHERE code='PENDING'),'Pending result');
UPDATE leads l SET current_status_id=la.status_id FROM lead_activities la WHERE la.lead_id=l.id AND la.activity_id=pg_temp.fid('ACT1');
INSERT INTO lead_event_types(code,name) VALUES('TEST-CREATED','Created');
INSERT INTO lead_events(lead_id,event_type_id,actor_user_id,new_status_id,occurred_at)
 SELECT id,(SELECT id FROM lead_event_types WHERE code='TEST-CREATED'),pg_temp.fid('C'),(SELECT id FROM statuses WHERE code='OPEN'),created_at FROM leads WHERE id IN(pg_temp.fid('L1'),pg_temp.fid('L2'));
INSERT INTO content_items(id,content_type_id,created_by,title,media_keys) VALUES(pg_temp.fid('CONTENT'),(SELECT id FROM content_types WHERE code='NEWS'),pg_temp.fid('A'),'Synthetic content',ARRAY['content/test/document.pdf']);
INSERT INTO targets(id,name,target_value,description) VALUES(pg_temp.fid('TARGET'),'Synthetic target',100,'Meaning and achievement handled by service');
INSERT INTO user_targets VALUES(pg_temp.fid('C'),pg_temp.fid('TARGET')),(pg_temp.fid('D'),pg_temp.fid('TARGET'));
SET CONSTRAINTS ALL IMMEDIATE;

SELECT pg_temp.check_true((SELECT count(*)=2 FROM leads WHERE customer_id=pg_temp.fid('CUSTOMER')),'one customer multiple leads');
SELECT pg_temp.check_true((SELECT count(*)=2 FROM customer_segments WHERE customer_id=pg_temp.fid('CUSTOMER')),'multi-segment customer');
SELECT pg_temp.check_true((SELECT count(DISTINCT activity_id)=1 AND count(*)=2 AND count(DISTINCT status_id)=2 FROM lead_activities WHERE activity_id=pg_temp.fid('ACT1')),'shared occurrence with different outcomes');
SELECT pg_temp.check_true((SELECT count(*)=2 FROM user_targets WHERE target_id=pg_temp.fid('TARGET')),'one target assigned to multiple users');
INSERT INTO targets(name,target_value,description) VALUES('Synthetic second target',250,'Second independent target');
INSERT INTO user_targets(user_id,target_id) SELECT pg_temp.fid('C'),id FROM targets WHERE name='Synthetic second target';
SELECT pg_temp.check_true((SELECT count(*)=2 FROM user_targets WHERE user_id=pg_temp.fid('C')),'multiple targets for one user');
UPDATE users SET updated_at='2020-01-01' WHERE id=pg_temp.fid('E');
UPDATE users SET full_name='Synthetic E updated' WHERE id=pg_temp.fid('E');
SELECT pg_temp.check_true((SELECT updated_at=CURRENT_TIMESTAMP FROM users WHERE id=pg_temp.fid('E')),'updated_at maintained by database trigger');
SELECT pg_temp.check_true((SELECT amount=100 AND currency_code='IDR' FROM leads WHERE id=pg_temp.fid('L1')),'amount with currency code');
SELECT pg_temp.check_true((SELECT count(*)=2 FROM user_assignments WHERE user_id=pg_temp.fid('C') AND valid_until IS NULL),'concurrent positions');
SELECT pg_temp.check_true((SELECT count(*)=2 FROM user_monitoring_scopes WHERE organization_unit_id=pg_temp.fid('HQ')),'multiple headquarters monitors');
SELECT pg_temp.check_true(NOT EXISTS(SELECT 1 FROM user_assignments a JOIN positions p ON p.id=a.position_id WHERE a.user_id=pg_temp.fid('C') AND p.organization_unit_id=pg_temp.fid('BR1') AND p.id=pg_temp.fid('SA2')),'unit and position match same assignment');
SELECT pg_temp.check_true(NOT EXISTS(SELECT 1 FROM leads l WHERE l.assigned_to_user_id=pg_temp.fid('C') AND l.product_id=pg_temp.fid('P1') AND l.segment_id=pg_temp.fid('S2')),'product and segment match same lead');
INSERT INTO content_target_rules(content_item_id,product_id,segment_id) VALUES(pg_temp.fid('CONTENT'),pg_temp.fid('P1'),pg_temp.fid('S1'));
INSERT INTO content_target_rules(content_item_id,user_id) VALUES(pg_temp.fid('CONTENT'),pg_temp.fid('C'));
INSERT INTO content_deliveries(content_item_id,user_id)
 SELECT r.content_item_id,u.id FROM content_target_rules r CROSS JOIN users u
 WHERE r.content_item_id=pg_temp.fid('CONTENT') AND u.is_active
   AND (r.user_id IS NULL OR r.user_id=u.id)
   AND ((r.product_id IS NULL AND r.segment_id IS NULL) OR EXISTS(SELECT 1 FROM leads l WHERE l.assigned_to_user_id=u.id AND (r.product_id IS NULL OR l.product_id=r.product_id) AND (r.segment_id IS NULL OR l.segment_id=r.segment_id)))
 ON CONFLICT(content_item_id,user_id) DO NOTHING;
SELECT pg_temp.check_true((SELECT count(*)=1 AND NOT bool_or(is_read) FROM content_deliveries WHERE content_item_id=pg_temp.fid('CONTENT')),'OR targeting deduplicates and defaults unread');
UPDATE content_deliveries SET is_read=true WHERE content_item_id=pg_temp.fid('CONTENT') AND user_id=pg_temp.fid('C');
INSERT INTO content_deliveries(content_item_id,user_id) VALUES(pg_temp.fid('CONTENT'),pg_temp.fid('C')) ON CONFLICT(content_item_id,user_id) DO NOTHING;
SELECT pg_temp.check_true((SELECT is_read FROM content_deliveries WHERE content_item_id=pg_temp.fid('CONTENT') AND user_id=pg_temp.fid('C')),'redistribution preserves read flag');

SELECT pg_temp.reject($q$INSERT INTO customers(reference_no,name,customer_category_id) VALUES('000000001','Duplicate',pg_temp.fid('CAT'))$q$,'23505','duplicate reference number');
SELECT pg_temp.reject($q$INSERT INTO users(username,sales_account,full_name,password_hash) VALUES('other-test','TEST-A','Duplicate','test-only')$q$,'23505','duplicate sales code');
SELECT pg_temp.reject($q$UPDATE leads SET segment_id=(SELECT id FROM segments WHERE code='TEST-S2'),customer_id=gen_random_uuid() WHERE id=pg_temp.fid('L1')$q$,'23503','unknown customer FK');
INSERT INTO segments(code,name) VALUES('TEST-S3','Not a customer membership');
SELECT pg_temp.reject($q$UPDATE leads SET segment_id=(SELECT id FROM segments WHERE code='TEST-S3') WHERE id=pg_temp.fid('L1')$q$,'23503','segment is not customer membership');
SELECT pg_temp.reject($q$INSERT INTO user_targets VALUES(pg_temp.fid('C'),pg_temp.fid('TARGET'))$q$,'23505','duplicate target assignment');
SELECT pg_temp.reject($q$INSERT INTO user_assignments(user_id,position_id,valid_from) VALUES(pg_temp.fid('E'),pg_temp.fid('CH1'),'2026-06-01')$q$,'23P01','overlapping position occupants');
SELECT pg_temp.reject($q$UPDATE user_assignments SET is_primary=true WHERE user_id=pg_temp.fid('C') AND position_id=pg_temp.fid('SA2')$q$,'23P01','two primary assignments');
SELECT pg_temp.reject($q$UPDATE organization_units SET parent_unit_id=pg_temp.fid('BR1') WHERE id=pg_temp.fid('HQ')$q$,'23514','organization cycle');
SELECT pg_temp.reject($q$UPDATE positions SET reports_to_position_id=pg_temp.fid('SA1') WHERE id=pg_temp.fid('REG')$q$,'23514','position cycle');
SELECT pg_temp.reject($q$UPDATE activities SET latitude=100 WHERE id=pg_temp.fid('ACT1')$q$,'23514','latitude outside range');
SELECT pg_temp.reject($q$UPDATE activities SET longitude=NULL WHERE id=pg_temp.fid('ACT1')$q$,'23514','incomplete coordinate pair');
SELECT pg_temp.reject($q$UPDATE activities SET photo_keys=ARRAY['https://invalid.example/photo'] WHERE id=pg_temp.fid('ACT1')$q$,'23514','URL instead of object key');
SELECT pg_temp.reject($q$INSERT INTO activities(activity_type_id,performed_by,occurred_at) VALUES(pg_temp.fid('ACTTYPE'),pg_temp.fid('C'),now())$q$,'23514','orphan activity');
SELECT pg_temp.reject($q$INSERT INTO content_target_rules(content_item_id) VALUES(pg_temp.fid('CONTENT'))$q$,'23514','empty audience rule');

INSERT INTO leave_types(code,name) VALUES('TEST-PERMIT','Permit');
INSERT INTO leave_requests(applicant_user_id,applicant_assignment_id,approver_position_id,leave_type_id,status_id,start_date,end_date,reason,submitted_at,attachment_keys)
 VALUES(pg_temp.fid('C'),pg_temp.fid('ASSIGNC'),pg_temp.fid('CH1'),(SELECT id FROM leave_types WHERE code='TEST-PERMIT'),(SELECT id FROM leave_statuses WHERE code='PENDING'),'2026-06-01','2026-06-01','Synthetic permit','2026-05-01',ARRAY['leave/test/attachment.pdf']);
SELECT pg_temp.reject($q$UPDATE leave_requests SET approver_position_id=pg_temp.fid('REG') WHERE applicant_user_id=pg_temp.fid('C')$q$,'23514','approval assigned above direct supervisor');
SELECT pg_temp.reject($q$UPDATE leave_requests SET status_id=(SELECT id FROM leave_statuses WHERE code='APPROVED') WHERE applicant_user_id=pg_temp.fid('C')$q$,'23514','approval without decision');

UPDATE user_assignments SET valid_until=now() WHERE user_id IN(pg_temp.fid('A'),pg_temp.fid('B')) AND valid_until IS NULL;
INSERT INTO user_assignments(user_id,position_id,is_primary,valid_from) VALUES(pg_temp.fid('B'),pg_temp.fid('REG'),true,now()),(pg_temp.fid('E'),pg_temp.fid('CH1'),true,now());
SELECT pg_temp.check_true((SELECT boss.user_id=pg_temp.fid('E') FROM user_assignments staff JOIN positions p ON p.id=staff.position_id JOIN user_assignments boss ON boss.position_id=p.reports_to_position_id WHERE staff.id=pg_temp.fid('ASSIGNC') AND boss.valid_from<=now() AND (boss.valid_until IS NULL OR boss.valid_until>now())),'promotion changes supervisor through seat occupant');
SELECT pg_temp.check_true((SELECT organization_unit_id=pg_temp.fid('BR1') AND assigned_to_user_id=pg_temp.fid('C') FROM leads WHERE id=pg_temp.fid('L1')),'placement change does not move leads');
SELECT pg_temp.check_true(('2026-12-20 17:00+00'::timestamptz AT TIME ZONE 'Asia/Jakarta')::date='2026-12-21'::date AND ('2026-12-21 17:00+00'::timestamptz AT TIME ZONE 'Asia/Jakarta')::date='2026-12-22'::date,'Jakarta day boundaries');
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
\echo 'PASS: all synthetic database fixtures rolled back'
