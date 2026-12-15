-- 1. Admin-only AI model usage telemetry (never readable by regular/anon users)
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  success boolean NOT NULL DEFAULT true,
  latency_ms integer,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created ON private.ai_usage_logs(created_at DESC);

-- 2. Super Admin RPC: Read private AI model telemetry
CREATE OR REPLACE FUNCTION public.admin_get_ai_usage_logs(p_limit integer DEFAULT 50)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$ BEGIN IF NOT private.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF; RETURN COALESCE( ( SELECT jsonb_agg(row_to_json(t)) FROM ( SELECT id, action, provider, model, success, latency_ms, error_code, created_at FROM private.ai_usage_logs ORDER BY created_at DESC LIMIT LEAST(GREATEST(p_limit, 1), 200) ) t ), '[]'::jsonb ); END; $$;
GRANT EXECUTE ON FUNCTION public.admin_get_ai_usage_logs(integer) TO authenticated;

-- 3. Super Admin RPC: Preview or 1-click Purge dummy / archived / dead Career Hub data
CREATE OR REPLACE FUNCTION public.admin_purge_career_junk(p_dry_run boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$ DECLARE v_archived_jobs integer := 0; v_dead_jobs integer := 0; v_orphan_companies integer := 0; v_resolved_issues integer := 0; BEGIN IF NOT private.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;    SELECT COUNT(*) INTO v_archived_jobs FROM public.jobs WHERE status = 'archived';    SELECT COUNT(*) INTO v_dead_jobs FROM public.jobs WHERE status = 'active' AND NULLIF(trim(COALESCE(apply_url, '')), '') IS NULL AND NULLIF(trim(COALESCE(hr_email, '')), '') IS NULL AND NULLIF(trim(COALESCE(hr_phone, '')), '') IS NULL;    SELECT COUNT(*) INTO v_resolved_issues FROM public.issue_reports WHERE status IN ('resolved', 'dismissed');    IF NOT p_dry_run THEN DELETE FROM public.jobs WHERE status = 'archived' OR ( NULLIF(trim(COALESCE(apply_url, '')), '') IS NULL AND NULLIF(trim(COALESCE(hr_email, '')), '') IS NULL AND NULLIF(trim(COALESCE(hr_phone, '')), '') IS NULL );      DELETE FROM public.issue_reports WHERE status IN ('resolved', 'dismissed');      DELETE FROM public.companies c WHERE NOT EXISTS (SELECT 1 FROM public.jobs j WHERE j.company_id = c.id); GET DIAGNOSTICS v_orphan_companies = ROW_COUNT;      INSERT INTO public.admin_audit_logs (admin_id, action, target_type, metadata) VALUES ( auth.uid(), 'purge_career_junk', 'career_hub', jsonb_build_object( 'archived_jobs_deleted', v_archived_jobs, 'dead_jobs_deleted', v_dead_jobs, 'orphan_companies_deleted', v_orphan_companies, 'resolved_issues_deleted', v_resolved_issues ) ); ELSE SELECT COUNT(*) INTO v_orphan_companies FROM public.companies c WHERE NOT EXISTS (SELECT 1 FROM public.jobs j WHERE j.company_id = c.id AND j.status = 'active'); END IF;    RETURN jsonb_build_object( 'dry_run', p_dry_run, 'archived_jobs', v_archived_jobs, 'dead_jobs', v_dead_jobs, 'orphan_companies', v_orphan_companies, 'resolved_issues', v_resolved_issues ); END; $$;
GRANT EXECUTE ON FUNCTION public.admin_purge_career_junk(boolean) TO authenticated;
