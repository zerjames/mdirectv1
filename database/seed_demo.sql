\set ON_ERROR_STOP on
\getenv demo_password MDIRECT_DEMO_PASSWORD
BEGIN;
SELECT pg_advisory_xact_lock(7363602);
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE FUNCTION pg_temp.demo_id(tab text,key text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE result uuid; BEGIN EXECUTE format('SELECT id FROM %I WHERE code=$1',tab) INTO result USING key; RETURN result; END $$;
CREATE FUNCTION pg_temp.demo_user(key text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM users WHERE sales_account=key $$;
CREATE FUNCTION pg_temp.demo_customer(key text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM customers WHERE reference_no=key $$;
CREATE FUNCTION pg_temp.demo_root() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM organization_units WHERE is_active AND parent_unit_id IS NULL $$;
CREATE TEMP TABLE demo_context(day date) ON COMMIT DROP;
INSERT INTO demo_context SELECT COALESCE((SELECT (occurred_at AT TIME ZONE 'Asia/Jakarta')::date FROM activities WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),CURRENT_DATE);

INSERT INTO organization_units(code,name,address,region)
 SELECT 'DEMO-HQ','Demo Kantor Pusat','Alamat kantor demo','Wilayah Pusat'
 WHERE NOT EXISTS(SELECT 1 FROM organization_units WHERE is_active AND parent_unit_id IS NULL)
 ON CONFLICT(code) DO NOTHING;
INSERT INTO organization_units(parent_unit_id,code,name,address,region) VALUES
 (pg_temp.demo_root(),'DEMO-BR-A','Demo Cabang A','Alamat cabang demo A','Wilayah A'),
 (pg_temp.demo_root(),'DEMO-BR-B','Demo Cabang B','Alamat cabang demo B','Wilayah B') ON CONFLICT(code) DO NOTHING;
INSERT INTO positions(organization_unit_id,code,name) VALUES(pg_temp.demo_root(),'DEMO-HQ-HEAD','Demo Kepala Pusat') ON CONFLICT(code) DO NOTHING;
INSERT INTO positions(organization_unit_id,reports_to_position_id,code,name) VALUES
 (pg_temp.demo_root(),pg_temp.demo_id('positions','DEMO-HQ-HEAD'),'DEMO-HQ-MONITOR','Demo Pemantau Pusat'),
 (pg_temp.demo_id('organization_units','DEMO-BR-A'),pg_temp.demo_id('positions','DEMO-HQ-HEAD'),'DEMO-HEAD-A','Demo Kepala Cabang A'),
 (pg_temp.demo_id('organization_units','DEMO-BR-B'),pg_temp.demo_id('positions','DEMO-HQ-HEAD'),'DEMO-HEAD-B','Demo Kepala Cabang B') ON CONFLICT(code) DO NOTHING;
INSERT INTO positions(organization_unit_id,reports_to_position_id,code,name) VALUES
 (pg_temp.demo_id('organization_units','DEMO-BR-A'),pg_temp.demo_id('positions','DEMO-HEAD-A'),'DEMO-SALES-A','Demo Sales Cabang A'),
 (pg_temp.demo_id('organization_units','DEMO-BR-B'),pg_temp.demo_id('positions','DEMO-HEAD-B'),'DEMO-SALES-B','Demo Sales Cabang B'),
 (pg_temp.demo_id('organization_units','DEMO-BR-B'),pg_temp.demo_id('positions','DEMO-HEAD-B'),'DEMO-SALES-EXTRA','Demo Penempatan Tambahan') ON CONFLICT(code) DO NOTHING;
INSERT INTO roles(code,name) VALUES('DEMO-SALES','Demo Sales'),('DEMO-SUPERVISOR','Demo Supervisor'),('DEMO-HQ','Demo Monitoring Pusat') ON CONFLICT(code) DO NOTHING;
INSERT INTO users(username,sales_account,full_name,password_hash)
 SELECT x.username,x.code,x.name,crypt(:'demo_password',gen_salt('bf',12))
 FROM (VALUES('demo.hq1','DEMO-HQ-1','Demo Pusat Satu'),('demo.hq2','DEMO-HQ-2','Demo Pusat Dua'),
 ('demo.head1','DEMO-HEAD-1','Demo Kepala Cabang A'),('demo.head2','DEMO-HEAD-2','Demo Kepala Cabang B'),
 ('demo.sales1','DEMO-SALES-1','Demo Sales Satu'),('demo.sales2','DEMO-SALES-2','Demo Sales Dua')) AS x(username,code,name)
 ON CONFLICT(sales_account) DO NOTHING;
INSERT INTO user_assignments(user_id,position_id,is_primary,valid_from)
 SELECT pg_temp.demo_user(x.user_code),pg_temp.demo_id('positions',x.position_code),x.main,c.day-INTERVAL '30 days'
 FROM (VALUES('DEMO-HQ-1','DEMO-HQ-HEAD',true),('DEMO-HQ-2','DEMO-HQ-MONITOR',true),('DEMO-HEAD-1','DEMO-HEAD-A',true),('DEMO-HEAD-2','DEMO-HEAD-B',true),('DEMO-SALES-1','DEMO-SALES-A',true),('DEMO-SALES-2','DEMO-SALES-B',true),('DEMO-SALES-1','DEMO-SALES-EXTRA',false)) AS x(user_code,position_code,main)
 CROSS JOIN demo_context c WHERE NOT EXISTS(SELECT 1 FROM user_assignments a WHERE a.user_id=pg_temp.demo_user(x.user_code) AND a.position_id=pg_temp.demo_id('positions',x.position_code));
INSERT INTO user_roles(user_id,role_id)
 SELECT pg_temp.demo_user(x.user_code),pg_temp.demo_id('roles',x.role_code)
 FROM (VALUES('DEMO-HQ-1','DEMO-HQ'),('DEMO-HQ-2','DEMO-HQ'),('DEMO-HEAD-1','DEMO-SUPERVISOR'),('DEMO-HEAD-2','DEMO-SUPERVISOR'),('DEMO-SALES-1','DEMO-SALES'),('DEMO-SALES-2','DEMO-SALES')) AS x(user_code,role_code) ON CONFLICT DO NOTHING;
INSERT INTO user_monitoring_scopes(user_id,organization_unit_id) VALUES(pg_temp.demo_user('DEMO-HQ-1'),pg_temp.demo_root()),(pg_temp.demo_user('DEMO-HQ-2'),pg_temp.demo_root()) ON CONFLICT DO NOTHING;

INSERT INTO customer_categories(code,name) VALUES('DEMO-INDIVIDUAL','Demo Individu'),('DEMO-PRIORITY','Demo Prioritas') ON CONFLICT(code) DO NOTHING;
INSERT INTO segments(code,name) VALUES('DEMO-PAYROLL','Demo Payroll'),('DEMO-EDUCATION','Demo Pendidikan'),('DEMO-COMMUNITY','Demo Komunitas') ON CONFLICT(code) DO NOTHING;
INSERT INTO products(code,name) VALUES('DEMO-FUNDING','Demo Funding'),('DEMO-CONSUMER','Demo Consumer'),('DEMO-WEALTH','Demo Wealth') ON CONFLICT(code) DO NOTHING;
INSERT INTO lead_types(code,name) VALUES('DEMO-OWN','Demo Own Lead'),('DEMO-CAMPAIGN','Demo Campaign') ON CONFLICT(code) DO NOTHING;
INSERT INTO lead_sources(code,name) VALUES('DEMO-OWN','Demo Own'),('DEMO-HQ','Demo Kantor Pusat') ON CONFLICT(code) DO NOTHING;
INSERT INTO activity_types(code,name) VALUES('DEMO-CALL','Demo Call'),('DEMO-VISIT','Demo Visit') ON CONFLICT(code) DO NOTHING;
INSERT INTO lead_event_types(code,name) VALUES('DEMO-CREATED','Demo Lead Dibuat') ON CONFLICT(code) DO NOTHING;
INSERT INTO statuses(code,name,status_class_id) VALUES
 ('DEMO-INTERESTED','Demo Tertarik',pg_temp.demo_id('status_classes','PENDING')),
 ('DEMO-NOT-INTERESTED','Demo Tidak Tertarik',pg_temp.demo_id('status_classes','CLOSED')),
 ('DEMO-SOLD','Demo Produk Terjual',pg_temp.demo_id('status_classes','CLOSED')) ON CONFLICT(code) DO NOTHING;
INSERT INTO customers(reference_no,name,customer_category_id)
 SELECT 'DEMO-REF-'||letter,'Nasabah Demo '||letter,pg_temp.demo_id('customer_categories','DEMO-INDIVIDUAL') FROM unnest(ARRAY['A','B','C','D','E','F']) AS letter ON CONFLICT(reference_no) DO NOTHING;
INSERT INTO customer_segments(customer_id,segment_id)
 SELECT pg_temp.demo_customer('DEMO-REF-'||x.letter),pg_temp.demo_id('segments',x.segment)
 FROM (VALUES('A','DEMO-PAYROLL'),('A','DEMO-EDUCATION'),('B','DEMO-COMMUNITY'),('C','DEMO-PAYROLL'),('D','DEMO-EDUCATION'),('E','DEMO-COMMUNITY'),('F','DEMO-PAYROLL')) AS x(letter,segment) ON CONFLICT DO NOTHING;
INSERT INTO leads(id,customer_id,segment_id,product_id,organization_unit_id,lead_type_id,source_id,created_by,assigned_to_user_id,current_status_id,amount,currency_code,expired_date,due_date,closed_at,created_at)
 SELECT ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'||x.n)::uuid,pg_temp.demo_customer('DEMO-REF-'||x.customer),pg_temp.demo_id('segments',x.segment),pg_temp.demo_id('products',x.product),pg_temp.demo_id('organization_units',x.unit),pg_temp.demo_id('lead_types',CASE WHEN x.n='4' THEN 'DEMO-CAMPAIGN' ELSE 'DEMO-OWN' END),pg_temp.demo_id('lead_sources',CASE WHEN x.n='4' THEN 'DEMO-HQ' ELSE 'DEMO-OWN' END),CASE WHEN x.n='4' THEN NULL ELSE pg_temp.demo_user(x.owner) END,pg_temp.demo_user(x.owner),pg_temp.demo_id('statuses',x.status),x.amount,'IDR',c.day+30,c.day+3,CASE WHEN x.n='3' THEN c.day+INTERVAL '10 hours' WHEN x.n='6' THEN c.day+INTERVAL '11 hours' ELSE NULL END,c.day+INTERVAL '1 hour'
 FROM (VALUES
 ('1','A','DEMO-PAYROLL','DEMO-FUNDING','DEMO-BR-A','DEMO-SALES-1','NO_ANSWER',10000000),
 ('2','A','DEMO-EDUCATION','DEMO-CONSUMER','DEMO-BR-A','DEMO-SALES-1','DEMO-INTERESTED',15000000),
 ('3','B','DEMO-COMMUNITY','DEMO-WEALTH','DEMO-BR-A','DEMO-SALES-1','DEMO-NOT-INTERESTED',5000000),
 ('4','C','DEMO-PAYROLL','DEMO-FUNDING','DEMO-BR-B','DEMO-SALES-2','NO_ANSWER',20000000),
 ('5','D','DEMO-EDUCATION','DEMO-CONSUMER','DEMO-BR-B','DEMO-SALES-2','DEMO-INTERESTED',12000000),
 ('6','E','DEMO-COMMUNITY','DEMO-WEALTH','DEMO-BR-B','DEMO-SALES-2','DEMO-SOLD',9000000),
 ('7','F','DEMO-PAYROLL','DEMO-FUNDING','DEMO-BR-A','DEMO-SALES-1','OPEN',8000000),
 ('8','F','DEMO-PAYROLL','DEMO-CONSUMER','DEMO-BR-B','DEMO-SALES-2','OPEN',7000000)) AS x(n,customer,segment,product,unit,owner,status,amount) CROSS JOIN demo_context c ON CONFLICT(id) DO NOTHING;
INSERT INTO activities(id,activity_type_id,performed_by,occurred_at,description,latitude,longitude,location_address)
 SELECT ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb'||x.n)::uuid,pg_temp.demo_id('activity_types',x.kind),pg_temp.demo_user(x.actor),c.day+x.hour*INTERVAL '1 hour','Aktivitas sintetis untuk mencoba database',CASE WHEN x.n='1' THEN -6.9 ELSE NULL END,CASE WHEN x.n='1' THEN 107.6 ELSE NULL END,CASE WHEN x.n='1' THEN 'Lokasi kunjungan demo' ELSE NULL END
 FROM (VALUES('1','DEMO-VISIT','DEMO-SALES-1',9),('2','DEMO-CALL','DEMO-SALES-1',10),('3','DEMO-CALL','DEMO-SALES-2',9),('4','DEMO-VISIT','DEMO-SALES-2',10),('5','DEMO-CALL','DEMO-SALES-2',11)) AS x(n,kind,actor,hour) CROSS JOIN demo_context c ON CONFLICT(id) DO NOTHING;
INSERT INTO lead_activities(lead_id,activity_id,status_id,next_action_date,remarks)
 SELECT ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'||x.lead)::uuid,('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb'||x.activity)::uuid,pg_temp.demo_id('statuses',x.status),CASE WHEN x.status IN('NO_ANSWER','DEMO-INTERESTED') THEN c.day+1 ELSE NULL END,'Hasil demo per lead'
 FROM (VALUES('1','1','NO_ANSWER'),('2','1','DEMO-INTERESTED'),('3','2','DEMO-NOT-INTERESTED'),('4','3','NO_ANSWER'),('5','4','DEMO-INTERESTED'),('6','5','DEMO-SOLD')) AS x(lead,activity,status) CROSS JOIN demo_context c ON CONFLICT DO NOTHING;
INSERT INTO lead_events(id,lead_id,event_type_id,actor_user_id,new_status_id,occurred_at,remarks)
 SELECT ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee'||x.n)::uuid,('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'||x.n)::uuid,pg_temp.demo_id('lead_event_types','DEMO-CREATED'),l.created_by,pg_temp.demo_id('statuses','OPEN'),l.created_at,'Pembuatan lead demo'
 FROM unnest(ARRAY['1','2','3','4','5','6','7','8']) AS x(n) JOIN leads l ON l.id=('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'||x.n)::uuid ON CONFLICT(id) DO NOTHING;
INSERT INTO lead_comments(lead_id,author_user_id,body)
 SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',pg_temp.demo_user('DEMO-HEAD-1'),'Komentar coaching sintetis'
 WHERE NOT EXISTS(SELECT 1 FROM lead_comments WHERE lead_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2' AND body='Komentar coaching sintetis');
INSERT INTO targets(id,name,target_value,description) VALUES
 ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1','Demo Target Aktivitas',20,'Contoh definisi; pencapaian ditangani service'),
 ('dddddddd-dddd-4ddd-8ddd-ddddddddddd2','Demo Target Nominal',500000000,'Contoh angka target; interpretasi ditangani service') ON CONFLICT(id) DO NOTHING;
INSERT INTO user_targets(user_id,target_id)
 SELECT pg_temp.demo_user(x.u),t.id FROM (VALUES('DEMO-SALES-1'),('DEMO-SALES-2')) x(u) CROSS JOIN targets t WHERE t.id IN('dddddddd-dddd-4ddd-8ddd-ddddddddddd1','dddddddd-dddd-4ddd-8ddd-ddddddddddd2') ON CONFLICT DO NOTHING;

INSERT INTO leave_types(code,name) VALUES('DEMO-PERMIT','Demo Izin'),('DEMO-ANNUAL','Demo Cuti Tahunan') ON CONFLICT(code) DO NOTHING;
INSERT INTO leave_requests(id,applicant_user_id,applicant_assignment_id,approver_position_id,leave_type_id,status_id,start_date,end_date,reason,submitted_at,decided_by,decided_at)
 SELECT ('ffffffff-ffff-4fff-8fff-fffffffffff'||x.n)::uuid,pg_temp.demo_user(x.actor),a.id,pg_temp.demo_id('positions',x.approver_position),pg_temp.demo_id('leave_types',x.kind),pg_temp.demo_id('leave_statuses',x.status),c.day+x.day_offset,c.day+x.day_offset,'Permohonan sintetis',c.day-INTERVAL '1 day',CASE WHEN x.status='APPROVED' THEN pg_temp.demo_user('DEMO-HEAD-2') ELSE NULL END,CASE WHEN x.status='APPROVED' THEN c.day::timestamptz ELSE NULL END
 FROM (VALUES('1','DEMO-SALES-2','DEMO-HEAD-B','DEMO-PERMIT','APPROVED',0),('2','DEMO-SALES-1','DEMO-HEAD-A','DEMO-ANNUAL','PENDING',1)) AS x(n,actor,approver_position,kind,status,day_offset)
 JOIN user_assignments a ON a.user_id=pg_temp.demo_user(x.actor) AND a.is_primary AND a.valid_until IS NULL CROSS JOIN demo_context c ON CONFLICT(id) DO NOTHING;
INSERT INTO attendance(user_id,work_mode_id,leave_request_id,business_date)
 SELECT pg_temp.demo_user(x.actor),pg_temp.demo_id('work_modes',x.mode),CASE WHEN x.mode='CUTI' THEN 'ffffffff-ffff-4fff-8fff-fffffffffff1'::uuid ELSE NULL END,c.day
 FROM (VALUES('DEMO-HQ-1','WFH'),('DEMO-HQ-2','WFO'),('DEMO-HEAD-1','WFO'),('DEMO-HEAD-2','WFO'),('DEMO-SALES-1','WFH'),('DEMO-SALES-2','CUTI')) AS x(actor,mode) CROSS JOIN demo_context c ON CONFLICT(user_id,business_date) DO NOTHING;

INSERT INTO content_categories(code,name) VALUES('DEMO-GENERAL','Demo Umum'),('DEMO-PRODUCT','Demo Produk') ON CONFLICT(code) DO NOTHING;
INSERT INTO content_items(id,content_type_id,category_id,created_by,title,body,published_at,is_featured)
 SELECT ('cccccccc-cccc-4ccc-8ccc-ccccccccccc'||x.n)::uuid,pg_temp.demo_id('content_types',x.kind),pg_temp.demo_id('content_categories',x.category),pg_temp.demo_user('DEMO-HQ-1'),x.title,'Konten sintetis untuk mencoba distribusi dan flag baca.',c.day,x.n='1'
 FROM (VALUES('1','NEWS','DEMO-GENERAL','Demo Berita Cabang A'),('2','LEARNING','DEMO-PRODUCT','Demo Materi Funding'),('3','FLYER','DEMO-PRODUCT','Demo Flyer Personal')) AS x(n,kind,category,title) CROSS JOIN demo_context c ON CONFLICT(id) DO NOTHING;
INSERT INTO content_target_rules(content_item_id,organization_unit_id,role_id)
 SELECT 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',pg_temp.demo_id('organization_units','DEMO-BR-A'),pg_temp.demo_id('roles','DEMO-SALES')
 WHERE NOT EXISTS(SELECT 1 FROM content_target_rules WHERE content_item_id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1');
INSERT INTO content_target_rules(content_item_id,product_id)
 SELECT 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',pg_temp.demo_id('products','DEMO-FUNDING')
 WHERE NOT EXISTS(SELECT 1 FROM content_target_rules WHERE content_item_id='cccccccc-cccc-4ccc-8ccc-ccccccccccc2');
INSERT INTO content_target_rules(content_item_id,user_id)
 SELECT 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',pg_temp.demo_user('DEMO-SALES-1')
 WHERE NOT EXISTS(SELECT 1 FROM content_target_rules WHERE content_item_id='cccccccc-cccc-4ccc-8ccc-ccccccccccc3');
WITH RECURSIVE unit_scope(ancestor,id) AS (
 SELECT id,id FROM organization_units WHERE is_active
 UNION SELECT s.ancestor,u.id FROM unit_scope s JOIN organization_units u ON u.parent_unit_id=s.id WHERE u.is_active
), recipients AS (
 SELECT DISTINCT r.content_item_id,u.id AS user_id
 FROM content_target_rules r JOIN content_items c ON c.id=r.content_item_id CROSS JOIN users u
 WHERE c.id IN('cccccccc-cccc-4ccc-8ccc-ccccccccccc1','cccccccc-cccc-4ccc-8ccc-ccccccccccc2','cccccccc-cccc-4ccc-8ccc-ccccccccccc3') AND u.is_active AND c.is_active AND c.published_at<=now()
 AND (r.user_id IS NULL OR r.user_id=u.id)
 AND (r.role_id IS NULL OR EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=u.id AND ur.role_id=r.role_id AND ro.is_active))
 AND ((r.organization_unit_id IS NULL AND r.position_id IS NULL) OR EXISTS(SELECT 1 FROM user_assignments a JOIN positions p ON p.id=a.position_id WHERE a.user_id=u.id AND p.is_active AND a.valid_from<=now() AND (a.valid_until IS NULL OR a.valid_until>now()) AND (r.position_id IS NULL OR p.id=r.position_id) AND (r.organization_unit_id IS NULL OR p.organization_unit_id=r.organization_unit_id OR (r.include_descendants AND EXISTS(SELECT 1 FROM unit_scope s WHERE s.ancestor=r.organization_unit_id AND s.id=p.organization_unit_id)))))
 AND (num_nonnulls(r.lead_id,r.product_id,r.segment_id,r.lead_type_id,r.status_class_id)=0 OR EXISTS(SELECT 1 FROM leads l JOIN statuses s ON s.id=l.current_status_id WHERE l.assigned_to_user_id=u.id AND (r.lead_id IS NULL OR l.id=r.lead_id) AND (r.product_id IS NULL OR l.product_id=r.product_id) AND (r.segment_id IS NULL OR l.segment_id=r.segment_id) AND (r.lead_type_id IS NULL OR l.lead_type_id=r.lead_type_id) AND (r.status_class_id IS NULL OR s.status_class_id=r.status_class_id)))
)
INSERT INTO content_deliveries(content_item_id,user_id,is_read)
 SELECT content_item_id,user_id,content_item_id='cccccccc-cccc-4ccc-8ccc-ccccccccccc2'::uuid AND user_id=pg_temp.demo_user('DEMO-SALES-1') FROM recipients ON CONFLICT(content_item_id,user_id) DO NOTHING;
SET CONSTRAINTS ALL IMMEDIATE;
COMMIT;
\echo 'Demo seed complete; no credentials printed.'
