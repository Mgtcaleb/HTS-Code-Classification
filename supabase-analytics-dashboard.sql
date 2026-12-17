-- First-party analytics tables and aggregate dashboard for the admin console.
-- Run once in the Supabase SQL Editor after supabase-migration.sql.

CREATE TABLE IF NOT EXISTS public.visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip VARCHAR(45), country VARCHAR(100), path TEXT, method VARCHAR(10),
    user_agent TEXT, referer TEXT, status_code INTEGER, duration_ms INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip VARCHAR(45), country VARCHAR(100), event VARCHAR(100), category VARCHAR(100),
    label TEXT, value INTEGER, path TEXT, user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), rating INTEGER, message TEXT,
    email VARCHAR(255), page TEXT, ip VARCHAR(45), country VARCHAR(100),
    user_agent TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.logins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email VARCHAR(255), ip VARCHAR(45),
    country VARCHAR(100), success BOOLEAN, user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.visits
    ADD COLUMN IF NOT EXISTS visitor_id TEXT,
    ADD COLUMN IF NOT EXISTS session_id TEXT,
    ADD COLUMN IF NOT EXISTS page_title TEXT,
    ADD COLUMN IF NOT EXISTS device VARCHAR(40),
    ADD COLUMN IF NOT EXISTS browser VARCHAR(80);
ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS visitor_id TEXT,
    ADD COLUMN IF NOT EXISTS session_id TEXT,
    ADD COLUMN IF NOT EXISTS page_title TEXT,
    ADD COLUMN IF NOT EXISTS duration_ms INTEGER,
    ADD COLUMN IF NOT EXISTS status_code INTEGER,
    ADD COLUMN IF NOT EXISTS device VARCHAR(40),
    ADD COLUMN IF NOT EXISTS browser VARCHAR(80);
ALTER TABLE public.logins
    ADD COLUMN IF NOT EXISTS visitor_id TEXT,
    ADD COLUMN IF NOT EXISTS session_id TEXT;

-- Request classification and coarse browser/proxy location metadata.
-- Location fields are populated only when the hosting proxy provides them.
ALTER TABLE public.visits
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
ALTER TABLE public.events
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
ALTER TABLE public.feedback
    ADD COLUMN IF NOT EXISTS visitor_id TEXT,
    ADD COLUMN IF NOT EXISTS session_id TEXT,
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
ALTER TABLE public.logins
    ADD COLUMN IF NOT EXISTS device_id TEXT,
    ADD COLUMN IF NOT EXISTS device VARCHAR(40),
    ADD COLUMN IF NOT EXISTS browser VARCHAR(80),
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

CREATE INDEX IF NOT EXISTS idx_visits_created_at ON public.visits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_visitor_id ON public.visits(visitor_id);
CREATE INDEX IF NOT EXISTS idx_visits_session_id ON public.visits(session_id);
CREATE INDEX IF NOT EXISTS idx_visits_bot_created_at ON public.visits(is_bot, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_created_at ON public.events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_name_created_at ON public.events(event, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_session_id ON public.events(session_id);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON public.feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logins_created_at ON public.logins(created_at DESC);

ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.analytics_dashboard(days_back INTEGER DEFAULT 28)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $analytics$
WITH settings AS (
    SELECT greatest(1, least(coalesce(days_back, 28), 365))::integer AS days,
           now() - make_interval(days => greatest(1, least(coalesce(days_back, 28), 365))) AS since
),
v AS (
    SELECT visits.* FROM public.visits, settings WHERE visits.created_at >= settings.since
),
e AS (
    SELECT events.* FROM public.events, settings WHERE events.created_at >= settings.since
),
f AS (
    SELECT feedback.* FROM public.feedback, settings WHERE feedback.created_at >= settings.since
),
l AS (
    SELECT logins.* FROM public.logins, settings WHERE logins.created_at >= settings.since
),
session_rows AS (
    SELECT coalesce(nullif(session_id, ''), nullif(visitor_id, ''), id::text) AS session_key,
           count(*) AS page_views, min(created_at) AS started_at, max(created_at) AS ended_at
    FROM v WHERE is_bot IS NOT TRUE GROUP BY 1
),
day_list AS (
    SELECT generate_series(date_trunc('day', (SELECT since FROM settings)), date_trunc('day', now()), interval '1 day') AS day
),
visit_days AS (
    SELECT day_list.day,
           count(v.id)::integer AS page_views,
           (count(DISTINCT coalesce(nullif(v.visitor_id, ''), nullif(v.ip, ''), v.id::text))
               FILTER (WHERE v.is_bot IS NOT TRUE))::integer AS visitors
    FROM day_list LEFT JOIN v ON date_trunc('day', v.created_at) = day_list.day
    GROUP BY day_list.day
),
event_days AS (
    SELECT day_list.day,
           count(e.id) FILTER (WHERE e.category = 'classification')::integer AS classifications,
           count(e.id) FILTER (WHERE e.event = 'classification_success')::integer AS successful_classifications
    FROM day_list LEFT JOIN e ON date_trunc('day', e.created_at) = day_list.day
    GROUP BY day_list.day
)
SELECT jsonb_build_object(
    'periodDays', (SELECT days FROM settings),
    'summary', jsonb_build_object(
        'pageViews', (SELECT count(*) FROM v),
        'uniqueVisitors', (SELECT count(DISTINCT coalesce(nullif(visitor_id, ''), nullif(ip, ''), id::text)) FROM v WHERE is_bot IS NOT TRUE),
        'botVisits', (SELECT count(*) FROM v WHERE is_bot IS TRUE),
        'humanVisits', (SELECT count(*) FROM v WHERE is_bot IS NOT TRUE),
        'sessions', (SELECT count(*) FROM session_rows),
        'bounceRate', coalesce((SELECT round(100.0 * count(*) FILTER (WHERE page_views = 1) / nullif(count(*), 0), 1) FROM session_rows), 0),
        'avgSessionSeconds', coalesce((SELECT round(avg(extract(epoch FROM ended_at - started_at))::numeric, 1) FROM session_rows), 0),
        'events', (SELECT count(*) FROM e),
        'classifications', (SELECT count(*) FROM e WHERE category = 'classification'),
        'successfulClassifications', (SELECT count(*) FROM e WHERE event = 'classification_success'),
        'classificationNeedsDetail', (SELECT count(*) FROM e WHERE event = 'classification_needs_detail'),
        'classificationErrors', (SELECT count(*) FROM e WHERE event = 'classification_error'),
        'feedback', (SELECT count(*) FROM f),
        'adminLogins', (SELECT count(*) FROM l WHERE success IS TRUE),
        'failedAdminLogins', (SELECT count(*) FROM l WHERE success IS FALSE),
        'avgRating', coalesce((SELECT round(avg(rating)::numeric, 2) FROM f), 0)
    ),
    'series', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'date', to_char(visit_days.day, 'YYYY-MM-DD'),
        'pageViews', visit_days.page_views,
        'visitors', visit_days.visitors,
        'classifications', event_days.classifications,
        'successfulClassifications', event_days.successful_classifications
    ) ORDER BY visit_days.day), '[]'::jsonb)
       FROM visit_days JOIN event_days USING (day)),
    'topPages', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(path, '/') AS name, count(*)::integer AS value FROM v
        GROUP BY 1 ORDER BY value DESC LIMIT 8
    ) q), '[]'::jsonb),
    'topCountries', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(country, 'Unknown') AS name, count(DISTINCT coalesce(nullif(visitor_id, ''), nullif(ip, ''), id::text))::integer AS value
        FROM v WHERE is_bot IS NOT TRUE GROUP BY 1 ORDER BY value DESC LIMIT 8
    ) q), '[]'::jsonb),
    'topCities', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT concat_ws(', ', city, region, country) AS name, count(*)::integer AS value
        FROM v WHERE is_bot IS NOT TRUE AND nullif(city, '') IS NOT NULL
        GROUP BY 1 ORDER BY value DESC LIMIT 10
    ) q), '[]'::jsonb),
    'topSources', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(nullif(split_part(referer, '/', 3), ''), 'Direct / none') AS name,
               count(*)::integer AS value FROM v GROUP BY 1 ORDER BY value DESC LIMIT 8
    ) q), '[]'::jsonb),
    'topEvents', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(event, 'Unknown') AS name, count(*)::integer AS value
        FROM e GROUP BY 1 ORDER BY value DESC LIMIT 10
    ) q), '[]'::jsonb),
    'devices', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(device, 'Unknown') AS name, count(*)::integer AS value
        FROM v GROUP BY 1 ORDER BY value DESC LIMIT 6
    ) q), '[]'::jsonb),
    'browsers', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(browser, 'Unknown') AS name, count(*)::integer AS value
        FROM v GROUP BY 1 ORDER BY value DESC LIMIT 6
    ) q), '[]'::jsonb),
    'topBots', coalesce((SELECT jsonb_agg(row_to_json(q)) FROM (
        SELECT coalesce(bot_name, 'Unidentified bot') AS name, count(*)::integer AS value
        FROM v WHERE is_bot IS TRUE GROUP BY 1 ORDER BY value DESC LIMIT 10
    ) q), '[]'::jsonb)
);
$analytics$;

REVOKE ALL ON FUNCTION public.analytics_dashboard(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_dashboard(INTEGER) TO service_role;

-- Refresh the PostgREST schema cache after creating or adding analytics columns.
NOTIFY pgrst, 'reload schema';
