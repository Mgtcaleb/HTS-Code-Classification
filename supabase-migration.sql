-- Supabase Migration: Admin Users + Analytics Tables
-- Run in Supabase SQL Editor: https://app.supabase.com/project/_/sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Admin Users Table (with hashed passwords)
CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Deny all client access to admin_users" ON admin_users
    FOR ALL
    USING (false)
    WITH CHECK (false);

-- 2. Analytics Tables
CREATE TABLE IF NOT EXISTS visits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ip VARCHAR(45),
    country VARCHAR(100),
    path TEXT,
    method VARCHAR(10),
    user_agent TEXT,
    referer TEXT,
    status_code INTEGER,
    duration_ms INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_country ON visits(country);
CREATE INDEX IF NOT EXISTS idx_visits_path ON visits(path);

CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ip VARCHAR(45),
    country VARCHAR(100),
    event VARCHAR(100),
    category VARCHAR(100),
    label TEXT,
    value INTEGER,
    path TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_event ON events(event);

CREATE TABLE IF NOT EXISTS feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rating INTEGER,
    message TEXT,
    email VARCHAR(255),
    page TEXT,
    ip VARCHAR(45),
    country VARCHAR(100),
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at DESC);

CREATE TABLE IF NOT EXISTS logins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255),
    ip VARCHAR(45),
    country VARCHAR(100),
    success BOOLEAN,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logins_created_at ON logins(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logins_email ON logins(email);

ALTER TABLE visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE logins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Server can insert visits" ON visits FOR INSERT WITH CHECK (true);
CREATE POLICY "Deny client reads on visits" ON visits FOR SELECT USING (false);

CREATE POLICY "Server can insert events" ON events FOR INSERT WITH CHECK (true);
CREATE POLICY "Deny client reads on events" ON events FOR SELECT USING (false);

CREATE POLICY "Server can insert feedback" ON feedback FOR INSERT WITH CHECK (true);
CREATE POLICY "Deny client reads on feedback" ON feedback FOR SELECT USING (false);

CREATE POLICY "Server can insert logins" ON logins FOR INSERT WITH CHECK (true);
CREATE POLICY "Deny client reads on logins" ON logins FOR SELECT USING (false);

-- 3. Default Admin User (email: admin@hts.classifier, password: admin123)
-- REPLACE THE HASH BELOW WITH YOUR OWN bcrypt HASH FOR PRODUCTION!
-- Generate: npm install bcrypt && node -e "console.log(require('bcrypt').hashSync('your_password', 12))"

INSERT INTO admin_users (email, password_hash, is_active) VALUES
    ('admin@hts.classifier', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.VfN7fM5qfH3L3K', true)
ON CONFLICT (email) DO NOTHING;

-- 4. SSL/TLS - Supabase enforces TLS 1.2+ automatically on all connections.
--    Ensure your SUPABASE_URL uses https://

-- VERIFICATION
-- SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
-- SELECT email, is_active, created_at FROM admin_users;
