-- Public IPv4 and approximate IP geolocation fields for admin analytics.
-- Run once in the Supabase SQL Editor after the analytics dashboard migration.

ALTER TABLE public.visits
    ADD COLUMN IF NOT EXISTS public_ipv4 VARCHAR(15),
    ADD COLUMN IF NOT EXISTS geo_accuracy_km NUMERIC(8, 2);

ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS public_ipv4 VARCHAR(15),
    ADD COLUMN IF NOT EXISTS geo_accuracy_km NUMERIC(8, 2);

ALTER TABLE public.feedback
    ADD COLUMN IF NOT EXISTS public_ipv4 VARCHAR(15);

ALTER TABLE public.logins
    ADD COLUMN IF NOT EXISTS public_ipv4 VARCHAR(15);

CREATE INDEX IF NOT EXISTS idx_visits_public_ipv4_created_at
    ON public.visits(public_ipv4, created_at DESC);

NOTIFY pgrst, 'reload schema';
