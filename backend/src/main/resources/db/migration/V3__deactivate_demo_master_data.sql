-- Soft-deactivate Demo * master entries so active dropdowns stay clean while preserving historical records.
UPDATE leave_types
SET is_active = FALSE
WHERE is_active = TRUE
  AND (UPPER(code) LIKE 'DEMO-%' OR UPPER(name) LIKE 'DEMO %');

UPDATE statuses
SET is_active = FALSE
WHERE is_active = TRUE
  AND (UPPER(code) LIKE 'DEMO-%' OR UPPER(name) LIKE 'DEMO %');

UPDATE activity_types
SET is_active = FALSE
WHERE is_active = TRUE
  AND (UPPER(code) LIKE 'DEMO-%' OR UPPER(name) LIKE 'DEMO %');

UPDATE lead_types
SET is_active = FALSE
WHERE is_active = TRUE
  AND (UPPER(code) LIKE 'DEMO-%' OR UPPER(name) LIKE 'DEMO %');

UPDATE products
SET is_active = FALSE
WHERE is_active = TRUE
  AND (UPPER(code) LIKE 'DEMO-%' OR UPPER(name) LIKE 'DEMO %');

UPDATE segments
SET is_active = FALSE
WHERE is_active = TRUE
  AND (UPPER(code) LIKE 'DEMO-%' OR UPPER(name) LIKE 'DEMO %');
