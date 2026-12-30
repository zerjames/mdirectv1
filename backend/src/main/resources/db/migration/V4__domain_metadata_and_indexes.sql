-- V4: Database-Centric Phase 1 — Master Domain Metadata & Performance Indexes
-- Idempotent migration (safe on fresh DB and existing populated DB).
SET search_path = public;

-- ============================================================================
-- 1. Master Domain Metadata Columns
-- ============================================================================

-- 1a. statuses: outcome_type, outcome_label, is_selectable_result
ALTER TABLE statuses
    ADD COLUMN IF NOT EXISTS outcome_type VARCHAR(16) NOT NULL DEFAULT 'NEUTRAL',
    ADD COLUMN IF NOT EXISTS outcome_label VARCHAR(80),
    ADD COLUMN IF NOT EXISTS is_selectable_result BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE statuses
    DROP CONSTRAINT IF EXISTS statuses_outcome_type_check;

ALTER TABLE statuses
    ADD CONSTRAINT statuses_outcome_type_check
        CHECK (outcome_type IN ('WON', 'LOST', 'SYSTEM', 'NEUTRAL'));

-- Backfill statuses.is_selectable_result (system/base codes are not selectable activity results)
UPDATE statuses
SET is_selectable_result = CASE
    WHEN UPPER(code) IN ('OPEN', 'PENDING', 'CLOSED', 'CLOSED_BY_SYSTEM') THEN FALSE
    ELSE TRUE
END;

-- Backfill statuses.outcome_type & outcome_label aligned with business rules
UPDATE statuses s
SET outcome_type = CASE
        WHEN sc.code <> 'CLOSED' THEN 'NEUTRAL'
        WHEN UPPER(s.code) = 'CLOSED_BY_SYSTEM'
             OR (s.code || ' ' || s.name) ~* '(closed.?by.?system|auto.?close|system.?close|expired)'
            THEN 'SYSTEM'
        WHEN (s.code || ' ' || s.name) ~* '(tidak.?tertarik|not.?interested|tidak.?eligible|out.?of.?coverage|batal|cancel|tolak|reject|gagal|tidak.?bisa.?dihubungi|nomor.?invalid|tulalit|salah.?sambung|sudah.?punya.?produk|tidak.?lanjut|closed.?lost|(^|[^a-z])lost([^a-z]|$))'
            THEN 'LOST'
        WHEN (s.code || ' ' || s.name) ~* '(closing|booking.?pembiayaan|akad.?pks|akad.?pembiayaan|pendaftaran.?pks.?berhasil|submit.?form|kbih_submit_form|pencairan|disburse|berhasil.?closing|produk.?terjual|(^|[^a-z])sold([^a-z]|$)|(^|[^a-z])won([^a-z]|$))'
            THEN 'WON'
        ELSE 'NEUTRAL'
    END,
    outcome_label = CASE
        WHEN sc.code <> 'CLOSED' THEN NULL
        WHEN UPPER(s.code) = 'CLOSED_BY_SYSTEM'
             OR (s.code || ' ' || s.name) ~* '(closed.?by.?system|auto.?close|system.?close|expired)'
            THEN 'Closed By System'
        WHEN (s.code || ' ' || s.name) ~* '(tidak.?tertarik|not.?interested)'
            THEN 'Tidak Tertarik'
        WHEN (s.code || ' ' || s.name) ~* '(tidak.?eligible|out.?of.?coverage)'
            THEN 'Tidak Eligible'
        WHEN (s.code || ' ' || s.name) ~* '(batal|cancel|tolak|reject|gagal)'
            THEN 'Batal'
        WHEN (s.code || ' ' || s.name) ~* '(tidak.?bisa.?dihubungi|nomor.?invalid|tulalit|salah.?sambung|sudah.?punya.?produk|tidak.?lanjut|closed.?lost|(^|[^a-z])lost([^a-z]|$))'
            THEN 'Tidak Lanjut'
        WHEN (s.code || ' ' || s.name) ~* '(closing|booking.?pembiayaan|akad.?pks|akad.?pembiayaan|pendaftaran.?pks.?berhasil|submit.?form|kbih_submit_form|pencairan|disburse|berhasil.?closing|produk.?terjual|(^|[^a-z])sold([^a-z]|$)|(^|[^a-z])won([^a-z]|$))'
            THEN 'Berhasil Closing'
        ELSE 'Selesai Aktivitas'
    END
FROM status_classes sc
WHERE sc.id = s.status_class_id;

-- 1b. activity_types: requires_geotag, kpi_channel
ALTER TABLE activity_types
    ADD COLUMN IF NOT EXISTS requires_geotag BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS kpi_channel VARCHAR(16) NOT NULL DEFAULT 'OTHER';

ALTER TABLE activity_types
    DROP CONSTRAINT IF EXISTS activity_types_kpi_channel_check;

ALTER TABLE activity_types
    ADD CONSTRAINT activity_types_kpi_channel_check
        CHECK (kpi_channel IN ('CALL', 'VISIT', 'OTHER'));

-- Backfill activity_types.kpi_channel & requires_geotag aligned with ActivityPolicy
UPDATE activity_types
SET kpi_channel = CASE
        WHEN UPPER(code) IN ('CALL', 'DEMO-CALL', 'SERVICE_CALL', 'FOLLOW_UP_TELE', 'FOLLOW_UP_FLOW_RATE')
             OR (code || ' ' || name) ~* '(call|telepon|telpon|tele|phone|whatsapp)'
            THEN 'CALL'
        WHEN UPPER(code) IN (
                'VISIT', 'DEMO-VISIT', 'JOINT_VISIT', 'EVENT', 'TRAINING',
                'PROSES_PKS', 'SERVICE_WALK_IN', 'ENGAGEMENT_DEVELOPER',
                'AKAD_PEMBIAYAAN', 'DOCUMENT_PICK_UP'
             )
             OR (code || ' ' || name) ~* '(visit|kunjungan|tatap.?muka|face.?to.?face|event|training|akad|walk.?in|pks|developer|pick.?up|pickup)'
            THEN 'VISIT'
        ELSE 'OTHER'
    END;

UPDATE activity_types
SET requires_geotag = (kpi_channel = 'VISIT');

-- 1c. customer_categories: is_priority
ALTER TABLE customer_categories
    ADD COLUMN IF NOT EXISTS is_priority BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE customer_categories
SET is_priority = (UPPER(code) LIKE '%PRIORIT%' OR UPPER(name) LIKE '%PRIORIT%');

-- 1d. roles: is_branch_manager
ALTER TABLE roles
    ADD COLUMN IF NOT EXISTS is_branch_manager BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE roles
SET is_branch_manager = (
    UPPER(code) LIKE '%SUPERVISOR%'
    OR UPPER(code) LIKE '%SPV%'
    OR UPPER(code) LIKE '%HEAD%'
    OR UPPER(code) LIKE '%BM%'
    OR UPPER(name) LIKE '%KEPALA CABANG%'
    OR UPPER(name) LIKE '%BRANCH MANAGER%'
    OR UPPER(name) LIKE '%SUPERVISOR%'
);

-- ============================================================================
-- 2. Extensions & Performance Indexes (Scale: 1,000 - 1,500 concurrent users)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- leads composite & partial indexes
CREATE INDEX IF NOT EXISTS idx_leads_owner_created_id
    ON leads (assigned_to_user_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_leads_unit_created_id
    ON leads (organization_unit_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_leads_status_due_date
    ON leads (current_status_id, due_date);

CREATE INDEX IF NOT EXISTS idx_leads_closed_at
    ON leads (closed_at)
    WHERE closed_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_lead_type_created
    ON leads (lead_type_id, created_at DESC);

-- lead_activities composite indexes
CREATE INDEX IF NOT EXISTS idx_lead_activities_lead_status
    ON lead_activities (lead_id, status_id);

CREATE INDEX IF NOT EXISTS idx_lead_activities_activity_id
    ON lead_activities (activity_id);

-- activities composite & partial geotag indexes
CREATE INDEX IF NOT EXISTS idx_activities_occurred_by
    ON activities (occurred_at DESC, performed_by);

CREATE INDEX IF NOT EXISTS idx_activities_geo_occurred
    ON activities (occurred_at DESC)
    WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_activities_type_occurred
    ON activities (activity_type_id, occurred_at DESC);

-- customers trigram GIN & category indexes for fast ILIKE search
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm
    ON customers USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_customers_ref_trgm
    ON customers USING gin (reference_no gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_customers_category
    ON customers (customer_category_id);
