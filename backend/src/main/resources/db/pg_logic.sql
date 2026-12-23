-- ============================================================================
-- M|Direct DDNM — Database-Centric Architecture (PostgreSQL PL/pgSQL)
-- Mentor / DBA dapat mengubah master dropdown, rumus view, dan proses bisnis
-- langsung di PostgreSQL tanpa mengubah kode Java maupun React.
-- ============================================================================

-- 1. MASTER TABLES (Dynamic Dropdowns & System Parameters)
CREATE TABLE IF NOT EXISTS m_activities (
    activity_id     BIGSERIAL PRIMARY KEY,
    activity_name   VARCHAR(80) NOT NULL UNIQUE,
    requires_geotag BOOLEAN NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order      INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS m_activity_results (
    activity_result_id BIGSERIAL PRIMARY KEY,
    result_name        VARCHAR(120) NOT NULL UNIQUE,
    target_status      VARCHAR(20) NOT NULL DEFAULT 'Pending', -- Open | Pending | Closed
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order         INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS m_segments (
    segment_id   BIGSERIAL PRIMARY KEY,
    segment_name VARCHAR(80) NOT NULL UNIQUE,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order   INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS m_products (
    product_id   BIGSERIAL PRIMARY KEY,
    product_name VARCHAR(80) NOT NULL UNIQUE,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order   INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS m_system_settings (
    setting_key   VARCHAR(60) PRIMARY KEY,
    setting_value VARCHAR(120) NOT NULL,
    description   VARCHAR(255)
);

-- Seed Default System Settings (idempotent)
INSERT INTO m_system_settings (setting_key, setting_value, description) VALUES
('cutoff_time', '17:00', 'Batas jam tindak lanjut harian RM (WIB)'),
('default_own_lead_due_days', '7', 'Jumlah hari jatuh tempo default untuk Own Lead baru')
ON CONFLICT (setting_key) DO NOTHING;

-- Seed 15 Official M|Direct Activities (idempotent)
INSERT INTO m_activities (activity_name, requires_geotag, sort_order) VALUES
('Event', TRUE, 1),
('Training', TRUE, 2),
('Joint Visit', TRUE, 3),
('Follow Up Flow Rate', FALSE, 4),
('Follow Up TELE', FALSE, 5),
('Proses PKS', TRUE, 6),
('Service Walk in Customer', TRUE, 7),
('Engagement Developer', TRUE, 8),
('Service Call', FALSE, 9),
('Visit', TRUE, 10),
('Rencana', FALSE, 11),
('Akad Pembiayaan', TRUE, 12),
('Call', FALSE, 13),
('Document Pick Up', TRUE, 14),
('Making Proposal', FALSE, 15)
ON CONFLICT (activity_name) DO NOTHING;

-- Seed 37 Official M|Direct Activity Results (idempotent)
INSERT INTO m_activity_results (result_name, target_status, sort_order) VALUES
('Nasabah Sibuk', 'Open', 1),
('RENCANA', 'Open', 2),
('Telepon Sibuk', 'Open', 3),
('Telepon tidak diangkat', 'Open', 4),
('Akad Pembiayaan', 'Pending', 5),
('Buat Janji Visit', 'Pending', 6),
('KBIH/PIHK-Cek PKS Program aktif', 'Pending', 7),
('KBIH/PIHK-Kirim Surat Penawaran Prog. Taktikal', 'Pending', 8),
('Kebutuhan nasabah teridentifikasi', 'Pending', 9),
('Minta dihubungi lagi nanti', 'Pending', 10),
('Nasabah Harus di Visit', 'Pending', 11),
('Pikir-pikir dulu', 'Pending', 12),
('Proses Diskusi Internal', 'Pending', 13),
('Proses Pembiayaan', 'Pending', 14),
('Tanya keluarga dulu', 'Pending', 15),
('Akad PKS', 'Closed', 16),
('Booking Pembiayaan', 'Closed', 17),
('Closing Produk', 'Closed', 18),
('Closing Referal Product', 'Closed', 19),
('Closing tp menunggu approval', 'Closed', 20),
('Follow Up CIF Unclean Selesai', 'Closed', 21),
('KBIH/PIHK-Submit Form Keikutsertaan Prog.Taktikal', 'Closed', 22),
('Nasabah sudah punya produk', 'Closed', 23),
('Nasabah tidak eligible leads', 'Closed', 24),
('Nasabah tidak Tertarik', 'Closed', 25),
('Nomor Invalid/tulalit', 'Closed', 26),
('Out Of Coverage Area', 'Closed', 27),
('Pendaftaran PKS berhasil', 'Closed', 28),
('Presentasi Produk', 'Closed', 29),
('Sales Clinic Cabang', 'Closed', 30),
('Service Call/ Greetings Call', 'Closed', 31),
('Telepon Salah Sambung', 'Closed', 32),
('Tidak bisa dihubungi saat closing', 'Closed', 33),
('Tidak tertarik - Ingin Produk lain saja', 'Closed', 34),
('Tidak tertarik - Plafon Kecil', 'Closed', 35),
('Tidak tertarik - Sudah Porsi', 'Closed', 36),
('Tidak tertarik - Tenor Pendek', 'Closed', 37)
ON CONFLICT (result_name) DO NOTHING;

-- Seed 13 Official Segments (idempotent)
INSERT INTO m_segments (segment_name, sort_order) VALUES
('BPR/BPRS/LKS', 1),
('PENDIDIKAN', 2),
('PIHK/TRAVEL', 3),
('PAYROLL (PERUSAHAAN)', 4),
('KESEHATAN', 5),
('DEVELOPER', 6),
('PROPERTY AGENT', 7),
('SATKER', 8),
('LEMBAGA NEGARA', 9),
('BUMN', 10),
('ISLAMIC ECOSYSTEM', 11),
('LEADS HO', 12),
('OTHERS', 13)
ON CONFLICT (segment_name) DO NOTHING;

-- Seed 10 Official Products (idempotent)
INSERT INTO m_products (product_name, sort_order) VALUES
('FUNDING', 1),
('CONSUMER', 2),
('SME', 3),
('PORSI HAJI', 4),
('MUAMALAT PRIORITAS', 5),
('BANCASSURANCE', 6),
('WEALTH', 7),
('CMS', 8),
('E-CHANNEL', 9),
('OTHERS', 10)
ON CONFLICT (product_name) DO NOTHING;

-- ============================================================================
-- 2. DATABASE VIEWS (All Read, Priority Sorting, KPI & 17-Col Report Logic)
-- ============================================================================

CREATE OR REPLACE VIEW v_my_leads AS
SELECT
    l.lead_id,
    l.reference_no,
    l.client_name,
    l.customer_category,
    l.leads_type,
    l.source,
    l.segment,
    l.product,
    l.amount,
    l.status,
    l.due_date,
    l.remarks,
    l.owner_nik,
    l.actioned_today,
    l.last_visit_location,
    l.last_visit_lat,
    l.last_visit_lng,
    l.last_activity_summary,
    l.created_at,
    (LOWER(l.status) <> 'closed' AND NOT l.actioned_today AND l.due_date IS NOT NULL AND l.due_date < CURRENT_DATE) AS is_overdue
FROM leads l;

CREATE OR REPLACE VIEW v_follow_up_queue AS
SELECT
    v.*,
    CASE
        WHEN v.is_overdue THEN 0
        WHEN NOT v.actioned_today THEN 1
        ELSE 2
    END AS priority_rank
FROM v_my_leads v
WHERE LOWER(v.status) <> 'closed'
ORDER BY priority_rank ASC, v.due_date ASC NULLS LAST, v.lead_id DESC;

CREATE OR REPLACE VIEW v_monitoring_team AS
SELECT
    u.user_id,
    u.nik,
    u.name,
    u.position,
    u.mkt_codes,
    u.upline_nik,
    u.attendance_today,
    COUNT(l.lead_id) FILTER (WHERE LOWER(l.status) <> 'closed' AND l.actioned_today) AS actioned_count,
    COUNT(l.lead_id) FILTER (WHERE LOWER(l.status) <> 'closed') AS active_count,
    COUNT(l.lead_id) FILTER (WHERE LOWER(l.status) = 'closed') AS closed_count
FROM users u
LEFT JOIN leads l ON l.owner_nik = u.nik
GROUP BY u.user_id, u.nik, u.name, u.position, u.mkt_codes, u.upline_nik, u.attendance_today;

CREATE OR REPLACE VIEW v_leads_report_17col AS
SELECT
    CURRENT_DATE AS record_date,
    l.owner_nik AS sales_account,
    COALESCE(u.upline_nik, l.owner_nik) AS upline,
    l.reference_no,
    l.client_name,
    l.leads_type,
    COALESCE(NULLIF(SPLIT_PART(l.last_activity_summary, ' — ', 1), ''), 'System') AS activity,
    COALESCE(NULLIF(SPLIT_PART(l.last_activity_summary, ' — ', 2), ''), 'Leads Created') AS result,
    CAST(l.created_at AS DATE) AS created_date,
    l.due_date AS expired_date,
    CASE WHEN LOWER(l.status) = 'closed' THEN CURRENT_DATE ELSE NULL END AS close_date,
    l.product,
    l.segment,
    COALESCE(l.amount, 0) AS amount,
    l.status,
    GREATEST(0, (CURRENT_DATE - CAST(l.created_at AS DATE))) AS aging,
    COALESCE(l.remarks, '') AS remarks
FROM leads l
LEFT JOIN users u ON u.nik = l.owner_nik;

-- ============================================================================
-- 3. PL/pgSQL FUNCTIONS (All Write / Business Logic Runs Inside PostgreSQL)
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_create_own_lead(
    p_owner_nik         VARCHAR,
    p_reference_no      VARCHAR,
    p_client_name       VARCHAR,
    p_customer_category VARCHAR,
    p_segment           VARCHAR,
    p_product           VARCHAR,
    p_amount            NUMERIC,
    p_remarks           TEXT
) RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
    v_due_days INT;
    v_lead_id  BIGINT;
BEGIN
    IF LENGTH(TRIM(COALESCE(p_reference_no, ''))) < 9 OR TRIM(COALESCE(p_client_name, '')) = '' THEN
        RAISE EXCEPTION 'Reference No (min. 9 digit) dan Client Name wajib diisi.';
    END IF;

    SELECT COALESCE(NULLIF(setting_value, '')::INT, 7)
      INTO v_due_days
      FROM m_system_settings
     WHERE setting_key = 'default_own_lead_due_days';
    v_due_days := COALESCE(v_due_days, 7);

    INSERT INTO leads (
        owner_nik, leads_type, source, reference_no, client_name,
        customer_category, segment, product, amount, remarks,
        status, due_date, actioned_today, last_activity_summary, created_at
    ) VALUES (
        p_owner_nik, 'Own Lead', 'Own', TRIM(p_reference_no), UPPER(TRIM(p_client_name)),
        COALESCE(NULLIF(TRIM(p_customer_category), ''), 'Individu'),
        COALESCE(NULLIF(TRIM(p_segment), ''), 'LEADS HO'),
        COALESCE(NULLIF(TRIM(p_product), ''), 'FUNDING'),
        COALESCE(p_amount, 0),
        COALESCE(p_remarks, ''),
        'Open', CURRENT_DATE + v_due_days, FALSE, 'System — Leads Created', NOW()
    ) RETURNING lead_id INTO v_lead_id;

    INSERT INTO lead_activities (
        lead_id, actor_nik, activity_type, activity_result, status_after, remarks, created_at
    ) VALUES (
        v_lead_id, p_owner_nik, 'System', 'Leads Created', 'Open', 'Leads Created (Own)', NOW()
    );

    RETURN v_lead_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_submit_follow_up(
    p_lead_id          BIGINT,
    p_actor_nik        VARCHAR,
    p_activity_type    VARCHAR,
    p_activity_result  VARCHAR,
    p_next_action_date DATE,
    p_remarks          TEXT,
    p_visit_location   VARCHAR,
    p_visit_lat        DOUBLE PRECISION,
    p_visit_lng        DOUBLE PRECISION,
    p_visit_photo_path VARCHAR,
    p_visit_photo_name VARCHAR
) RETURNS TABLE (out_activity_id BIGINT, out_status VARCHAR)
LANGUAGE plpgsql
AS $$
DECLARE
    v_owner_nik     VARCHAR;
    v_target_status VARCHAR;
    v_next_date     DATE;
    v_act_id        BIGINT;
BEGIN
    SELECT owner_nik INTO v_owner_nik FROM leads WHERE lead_id = p_lead_id;
    IF v_owner_nik IS NULL THEN
        RAISE EXCEPTION 'Lead tidak ditemukan';
    END IF;
    IF v_owner_nik <> p_actor_nik THEN
        RAISE EXCEPTION 'Mode Supervisor bersifat Read-Only.';
    END IF;

    -- Status otomatis diambil langsung dari tabel master m_activity_results di database!
    SELECT target_status INTO v_target_status
      FROM m_activity_results
     WHERE LOWER(result_name) = LOWER(TRIM(p_activity_result))
     LIMIT 1;
    v_target_status := COALESCE(v_target_status, 'Pending');

    IF LOWER(v_target_status) = 'pending' THEN
        v_next_date := p_next_action_date;
    ELSE
        v_next_date := NULL;
    END IF;

    INSERT INTO lead_activities (
        lead_id, actor_nik, activity_type, activity_result, status_after,
        next_action_date, remarks, visit_photo_path, visit_photo_name,
        visit_location, visit_lat, visit_lng, created_at
    ) VALUES (
        p_lead_id, p_actor_nik, TRIM(p_activity_type), TRIM(p_activity_result), v_target_status,
        v_next_date, p_remarks, p_visit_photo_path, p_visit_photo_name,
        NULLIF(TRIM(COALESCE(p_visit_location, '')), ''), p_visit_lat, p_visit_lng, NOW()
    ) RETURNING lead_activity_id INTO v_act_id;

    UPDATE leads SET
        status = v_target_status,
        actioned_today = TRUE,
        due_date = COALESCE(v_next_date, due_date),
        last_visit_location = COALESCE(NULLIF(TRIM(COALESCE(p_visit_location, '')), ''), last_visit_location),
        last_visit_lat = COALESCE(p_visit_lat, last_visit_lat),
        last_visit_lng = COALESCE(p_visit_lng, last_visit_lng),
        last_activity_summary = TRIM(p_activity_type) || ' — ' || TRIM(p_activity_result)
    WHERE lead_id = p_lead_id;

    RETURN QUERY SELECT v_act_id, v_target_status;
END;
$$;

CREATE OR REPLACE FUNCTION fn_add_lead_comment(
    p_lead_id      BIGINT,
    p_author_nik   VARCHAR,
    p_comment_text TEXT
) RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
    v_name       VARCHAR;
    v_role       VARCHAR;
    v_comment_id BIGINT;
BEGIN
    IF TRIM(COALESCE(p_comment_text, '')) = '' THEN
        RAISE EXCEPTION 'Komentar tidak boleh kosong.';
    END IF;

    SELECT name, CASE WHEN role = 'SPV' THEN 'BM_SPV' ELSE 'RM' END
      INTO v_name, v_role
      FROM users
     WHERE nik = p_author_nik;

    IF v_name IS NULL THEN
        RAISE EXCEPTION 'User tidak ditemukan.';
    END IF;

    INSERT INTO lead_comments (lead_id, author_nik, author_name, author_role, comment_text, created_at)
    VALUES (p_lead_id, p_author_nik, v_name, v_role, TRIM(p_comment_text), NOW())
    RETURNING lead_comment_id INTO v_comment_id;

    RETURN v_comment_id;
END;
$$;

