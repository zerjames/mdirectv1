ALTER TABLE organization_units
    ADD COLUMN IF NOT EXISTS work_start_time VARCHAR(5) NOT NULL DEFAULT '08:00',
    ADD COLUMN IF NOT EXISTS cutoff_time VARCHAR(5) NOT NULL DEFAULT '17:00',
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta';

ALTER TABLE organization_units
    DROP CONSTRAINT IF EXISTS organization_units_work_start_time_check,
    DROP CONSTRAINT IF EXISTS organization_units_cutoff_time_check,
    DROP CONSTRAINT IF EXISTS organization_units_timezone_check;

ALTER TABLE organization_units
    ADD CONSTRAINT organization_units_work_start_time_check
        CHECK (work_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    ADD CONSTRAINT organization_units_cutoff_time_check
        CHECK (cutoff_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    ADD CONSTRAINT organization_units_timezone_check
        CHECK (timezone IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'));
