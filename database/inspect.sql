-- Read-only convenience queries for local inspection.
SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name;
SELECT c.code AS status_class,s.code,s.name FROM statuses s JOIN status_classes c ON c.id=s.status_class_id ORDER BY c.code,s.code;
SELECT t.id,t.name,t.target_value,t.description,t.is_active,count(ut.user_id) AS assigned_users
FROM targets t LEFT JOIN user_targets ut ON ut.target_id=t.id GROUP BY t.id ORDER BY t.name;
