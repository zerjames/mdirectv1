\set ON_ERROR_STOP on
BEGIN;
\i /opt/mdirect/schema.sql
\i /opt/mdirect/constraints.sql
\i /opt/mdirect/seed.sql
COMMIT;
