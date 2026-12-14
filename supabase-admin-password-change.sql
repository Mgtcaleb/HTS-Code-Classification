-- Run this in the Supabase SQL Editor before deploying the forced password-change flow.
ALTER TABLE public.admin_users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
