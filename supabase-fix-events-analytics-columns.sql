-- Bring an existing public.events table up to date with the analytics insert
-- payload. Safe to run more than once in the Supabase SQL Editor.
ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS visitor_id TEXT,
    ADD COLUMN IF NOT EXISTS session_id TEXT,
    ADD COLUMN IF NOT EXISTS duration_ms INTEGER,
    ADD COLUMN IF NOT EXISTS status_code INTEGER,
    ADD COLUMN IF NOT EXISTS device VARCHAR(40),
    ADD COLUMN IF NOT EXISTS browser VARCHAR(80),
    ADD COLUMN IF NOT EXISTS device_id TEXT,
    ADD COLUMN IF NOT EXISTS is_bot BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS bot_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS browser_version VARCHAR(40),
    ADD COLUMN IF NOT EXISTS os VARCHAR(80),
    ADD COLUMN IF NOT EXISTS language VARCHAR(100),
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(100),
    ADD COLUMN IF NOT EXISTS city VARCHAR(120),
    ADD COLUMN IF NOT EXISTS region VARCHAR(120),
    ADD COLUMN IF NOT EXISTS postal_code VARCHAR(20),
    ADD COLUMN IF NOT EXISTS continent VARCHAR(40),
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS screen VARCHAR(40);

-- Make newly added columns visible to PostgREST immediately.
NOTIFY pgrst, 'reload schema';
