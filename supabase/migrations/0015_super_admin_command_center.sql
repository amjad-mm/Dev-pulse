-- 0. Private Super Admin gate primitives.
-- These are also (re)declared idempotently in 0016, but they must exist before
-- any policy or RPC in this migration references private.is_super_admin().
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.admin_emails (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.admin_emails ae
    WHERE lower(ae.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  ) OR EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'super_admin'
  );
$$;

GRANT EXECUTE ON FUNCTION private.is_super_admin() TO authenticated;

-- 1. Single-row live Platform Controls (Global Banner + Module Kill Switches)
CREATE TABLE IF NOT EXISTS public.platform_controls (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  banner_enabled boolean NOT NULL DEFAULT false,
  banner_message text NOT NULL DEFAULT '',
  banner_style text NOT NULL DEFAULT 'info' CHECK (banner_style IN ('info', 'success', 'warning')),
  maintenance_mode boolean NOT NULL DEFAULT false,
  maintenance_message text NOT NULL DEFAULT 'DevPulse is undergoing quick maintenance. Please check back shortly.',
  enable_career_hub boolean NOT NULL DEFAULT true,
  enable_prep_kit_ai boolean NOT NULL DEFAULT true,
  enable_support_submissions boolean NOT NULL DEFAULT true,
  strict_ai_rate_limit boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

INSERT INTO public.platform_controls (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_controls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_controls_public_read" ON public.platform_controls;
CREATE POLICY "platform_controls_public_read" ON public.platform_controls
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "platform_controls_admin_write" ON public.platform_controls;
CREATE POLICY "platform_controls_admin_write" ON public.platform_controls
  FOR ALL
  USING (private.is_super_admin())
  WITH CHECK (private.is_super_admin());

GRANT SELECT ON public.platform_controls TO anon, authenticated;
GRANT INSERT, UPDATE ON public.platform_controls TO authenticated;
GRANT ALL ON public.platform_controls TO service_role;

-- 2. Super Admin Audit Log (100% real recorded admin actions)
-- public.admin_audit_logs was first created in 0007 with the live column
-- names admin_id / admin_email / metadata. Keep this block aligned so a fresh
-- database and an existing database expose exactly the same shape.
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_email text,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Keep fresh installs and already-migrated projects on the exact same shape.
-- The actor_* / details columns are the resilient audit contract used by the
-- Super Admin client, while admin_id / metadata remain for older RPCs.
ALTER TABLE public.admin_audit_logs
  ADD COLUMN IF NOT EXISTS actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS actor_email text,
  ADD COLUMN IF NOT EXISTS target_type text NOT NULL DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS target_id text,
  ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.admin_audit_logs
  ADD COLUMN IF NOT EXISTS admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS admin_email text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.admin_audit_logs
  ALTER COLUMN target_type SET DEFAULT 'system';

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs (created_at DESC);

GRANT SELECT, INSERT ON public.admin_audit_logs TO authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_audit_logs_admin_only" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_admin_only" ON public.admin_audit_logs
  FOR ALL
  USING (private.is_super_admin())
  WITH CHECK (private.is_super_admin());

-- 3. RPC: Verify current caller is a real Super Admin
CREATE OR REPLACE FUNCTION public.admin_verify_access()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_email text;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  END IF;

  v_is_admin := private.is_super_admin();
  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'not_super_admin');
  END IF;

  SELECT email, full_name INTO v_email, v_name
  FROM public.profiles
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'allowed', true,
    'user_id', v_uid,
    'email', COALESCE(v_email, ''),
    'full_name', COALESCE(v_name, 'Super Admin')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_verify_access() TO authenticated;

-- 4. RPC: Live Overview Telemetry & Real Database Size
CREATE OR REPLACE FUNCTION public.admin_get_overview_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_users_total bigint := 0;
  v_users_7d bigint := 0;
  v_jobs_active bigint := 0;
  v_jobs_archived bigint := 0;
  v_tickets_open bigint := 0;
  v_tickets_in_review bigint := 0;
  v_tickets_resolved bigint := 0;
  v_deletion_pending bigint := 0;
  v_resumes_count bigint := 0;
  v_db_bytes bigint := 0;
  v_last_scrape jsonb := NULL;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  SELECT count(*), count(*) FILTER (WHERE created_at >= now() - interval '7 days')
    INTO v_users_total, v_users_7d FROM public.profiles;

  IF to_regclass('public.jobs') IS NOT NULL THEN
    SELECT
      count(*) FILTER (WHERE COALESCE(status, 'active') = 'active'),
      count(*) FILTER (WHERE COALESCE(status, 'active') <> 'active')
    INTO v_jobs_active, v_jobs_archived FROM public.jobs;
  END IF;

  IF to_regclass('public.issue_reports') IS NOT NULL THEN
    SELECT
      count(*) FILTER (WHERE status = 'open'),
      count(*) FILTER (WHERE status = 'in_review'),
      count(*) FILTER (WHERE status = 'resolved')
    INTO v_tickets_open, v_tickets_in_review, v_tickets_resolved FROM public.issue_reports;
  END IF;

  IF to_regclass('public.account_deletion_requests') IS NOT NULL THEN
    SELECT count(*) FILTER (WHERE status = 'pending')
      INTO v_deletion_pending FROM public.account_deletion_requests;
  END IF;

  IF to_regclass('public.user_resumes') IS NOT NULL THEN
    SELECT count(*) INTO v_resumes_count FROM public.user_resumes;
  END IF;

  IF to_regclass('public.scrape_runs') IS NOT NULL THEN
    SELECT to_jsonb(sr) INTO v_last_scrape
    FROM (SELECT * FROM public.scrape_runs ORDER BY started_at DESC LIMIT 1) sr;
  END IF;

  v_db_bytes := pg_database_size(current_database());

  RETURN jsonb_build_object(
    'users_total', v_users_total,
    'users_7d', v_users_7d,
    'jobs_active', v_jobs_active,
    'jobs_archived', v_jobs_archived,
    'tickets_open', v_tickets_open,
    'tickets_in_review', v_tickets_in_review,
    'tickets_resolved', v_tickets_resolved,
    'deletion_pending', v_deletion_pending,
    'resumes_count', v_resumes_count,
    'db_bytes', v_db_bytes,
    'db_limit_bytes', 524288000,
    'last_scrape', v_last_scrape
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_overview_stats() TO authenticated;

-- 5. RPC: Real Per-Table Storage Breakdown (Free-Tier 500 MB Monitor)
CREATE OR REPLACE FUNCTION public.admin_get_storage_breakdown()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_tables text[] := ARRAY[
    'public.jobs', 'public.companies', 'public.profiles', 'public.user_resumes',
    'public.user_settings', 'public.issue_reports', 'public.user_job_bookmarks',
    'public.user_job_applications', 'public.account_deletion_requests',
    'public.scrape_runs', 'public.admin_audit_logs', 'public.admin_access_logs',
    'public.admin_ip_locks', 'public.platform_controls', 'private.ai_usage_logs'
  ];
  v_tbl text;
  v_reg regclass;
  v_rows bigint;
  v_bytes bigint;
  v_items jsonb := '[]'::jsonb;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  FOREACH v_tbl IN ARRAY v_tables LOOP
    v_reg := to_regclass(v_tbl);
    IF v_reg IS NOT NULL THEN
      EXECUTE format('SELECT count(*) FROM %s', v_tbl) INTO v_rows;
      v_bytes := pg_total_relation_size(v_reg);
      v_items := v_items || jsonb_build_object(
        'table_name', v_tbl,
        'row_count', v_rows,
        'bytes', v_bytes
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'db_limit_bytes', 524288000,
    'tables', v_items
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_storage_breakdown() TO authenticated;

-- 6. RPC: Safe 1-Click Storage Cleanup + Audit Log
CREATE OR REPLACE FUNCTION public.admin_prune_storage(p_action text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_deleted bigint := 0;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  IF p_action = 'prune_archived_jobs' AND to_regclass('public.jobs') IS NOT NULL THEN
    DELETE FROM public.jobs
    WHERE COALESCE(status, 'active') <> 'active'
      AND updated_at < now() - interval '30 days';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_action = 'clear_resolved_tickets' AND to_regclass('public.issue_reports') IS NOT NULL THEN
    DELETE FROM public.issue_reports
    WHERE status = 'resolved'
      AND updated_at < now() - interval '60 days';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_action = 'purge_all_archived_jobs' AND to_regclass('public.jobs') IS NOT NULL THEN
    DELETE FROM public.jobs WHERE COALESCE(status, 'active') <> 'active';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_action = 'trim_audit_logs' THEN
    DELETE FROM public.admin_audit_logs WHERE created_at < now() - interval '30 days';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
  ELSE
    RAISE EXCEPTION 'Unknown cleanup action: %', p_action;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, metadata)
  VALUES (auth.uid(), p_action, 'storage_cleanup', jsonb_build_object('deleted_rows', v_deleted));

  RETURN jsonb_build_object('ok', true, 'action', p_action, 'deleted_rows', v_deleted);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_prune_storage(text) TO authenticated;

-- 7. RPC: Resolve a pending account deletion request (approve / dismiss).
-- public.account_deletion_requests only has own-row insert/select policies, so
-- a direct client UPDATE would silently affect zero rows. This SECURITY
-- DEFINER RPC performs the audited resolution for a verified Super Admin.
CREATE OR REPLACE FUNCTION public.admin_resolve_deletion_request(
  p_request_id uuid,
  p_action text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_user_id uuid;
  v_status text;
  v_actor_email text;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  IF p_action NOT IN ('approved', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid deletion resolution: %', p_action;
  END IF;

  UPDATE public.account_deletion_requests
  SET status = p_action
  WHERE id = p_request_id
    AND status = 'pending'
  RETURNING user_id, status INTO v_user_id, v_status;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Deletion request not found or already resolved.';
  END IF;

  SELECT email INTO v_actor_email FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.admin_audit_logs (
    admin_id, admin_email, action, target_type, target_id, metadata
  )
  VALUES (
    auth.uid(),
    v_actor_email,
    'deletion_request_' || p_action,
    'account_deletion_request',
    p_request_id::text,
    jsonb_build_object('user_id', v_user_id, 'status', v_status)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'request_id', p_request_id,
    'status', v_status
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_resolve_deletion_request(uuid, text) TO authenticated;
