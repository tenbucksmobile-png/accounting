-- ============================================================
-- 009 — Lock the database: no access with the public (anon) key
-- Run in Supabase SQL Editor ONLY AFTER the app is deployed with
-- SUPABASE_SERVICE_ROLE_KEY set — the app now reads and writes exclusively
-- server-side with the service role, which bypasses RLS.
-- Safe to re-run.
--
-- Before: every table had a "dev_all" policy (USING true), so anyone holding the
-- anon key — which was shipped in the app's JavaScript — could read and change
-- everything. After: RLS on every table, no policies, and no table privileges for
-- anon/authenticated. The anon key becomes useless against this database.
-- ============================================================

DO $$
DECLARE r record;
BEGIN
  -- 1. Drop every policy on every table in the public schema
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;

  -- 2. Enable RLS on every table (deny-all for anon/authenticated without policies)
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

-- 3. Belt and braces: remove table/sequence/function privileges from the public roles,
--    now and for tables created in future
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

-- 4. Check: every table should show rls_enabled = true and policies = 0
SELECT t.tablename,
       c.relrowsecurity AS rls_enabled,
       (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = t.tablename) AS policies
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename AND c.relnamespace = 'public'::regnamespace
WHERE t.schemaname = 'public'
ORDER BY t.tablename;
