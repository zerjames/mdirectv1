-- Minimal agreed master data only. No real/synthetic login accounts or customers.
INSERT INTO status_classes(code,name) VALUES ('OPEN','Open'),('PENDING','Pending'),('CLOSED','Closed') ON CONFLICT(code) DO NOTHING;
INSERT INTO statuses(code,name,status_class_id) VALUES
 ('OPEN','Open',(SELECT id FROM status_classes WHERE code='OPEN')),
 ('NO_ANSWER','Ditelepon tidak diangkat',(SELECT id FROM status_classes WHERE code='OPEN')),
 ('PENDING','Menunggu tindak lanjut',(SELECT id FROM status_classes WHERE code='PENDING')),
 ('CLOSED','Ditutup',(SELECT id FROM status_classes WHERE code='CLOSED')) ON CONFLICT(code) DO NOTHING;
INSERT INTO work_modes(code,name) VALUES ('WFH','WFH'),('WFO','WFO'),('CUTI','Cuti') ON CONFLICT(code) DO NOTHING;
INSERT INTO leave_statuses(code,name) VALUES ('PENDING','Pending'),('APPROVED','Approved') ON CONFLICT(code) DO NOTHING;
INSERT INTO content_types(code,name) VALUES ('NEWS','News'),('LEARNING','Learning'),('FLYER','Flyer') ON CONFLICT(code) DO NOTHING;
