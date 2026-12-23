ALTER TABLE public.leads DROP CONSTRAINT fk_leads_source_id;
ALTER TABLE public.leads DROP COLUMN source_id;
DROP TABLE public.lead_sources;
