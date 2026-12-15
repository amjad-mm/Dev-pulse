-- 1. CRITICAL SECURITY FIX: Move saved resumes out of world-readable public.profiles
--    into a strictly own-row-only table protected by RLS.
CREATE TABLE IF NOT EXISTS public.user_resumes (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  resume_text text NOT NULL DEFAULT '',
  resume_filename text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_resumes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_resumes_own_select" ON public.user_resumes;
CREATE POLICY "user_resumes_own_select" ON public.user_resumes
  FOR SELECT USING (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "user_resumes_own_insert" ON public.user_resumes;
CREATE POLICY "user_resumes_own_insert" ON public.user_resumes
  FOR INSERT WITH CHECK (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "user_resumes_own_update" ON public.user_resumes;
CREATE POLICY "user_resumes_own_update" ON public.user_resumes
  FOR UPDATE
  USING (auth.uid() = user_id OR private.is_super_admin())
  WITH CHECK (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "user_resumes_own_delete" ON public.user_resumes;
CREATE POLICY "user_resumes_own_delete" ON public.user_resumes
  FOR DELETE USING (auth.uid() = user_id OR private.is_super_admin());

-- Remove resume PII columns from world-readable public.profiles
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS resume_text,
  DROP COLUMN IF EXISTS resume_filename,
  DROP COLUMN IF EXISTS resume_updated_at;

-- 2. Ensure RLS is explicitly enabled on Career Hub tables
ALTER TABLE IF EXISTS public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.issue_reports ENABLE ROW LEVEL SECURITY;

-- 3. Clean Wipe of ALL Testing / Dummy Career Hub Data (Prepares for Fresh 100+ Pan-India Scrape)
DO $$ BEGIN IF to_regclass('public.user_job_applications') IS NOT NULL THEN EXECUTE 'DELETE FROM public.user_job_applications'; END IF; IF to_regclass('public.user_job_bookmarks') IS NOT NULL THEN EXECUTE 'DELETE FROM public.user_job_bookmarks'; END IF; IF to_regclass('public.issue_reports') IS NOT NULL THEN EXECUTE 'DELETE FROM public.issue_reports'; END IF; IF to_regclass('public.jobs') IS NOT NULL THEN EXECUTE 'DELETE FROM public.jobs'; END IF; IF to_regclass('public.companies') IS NOT NULL THEN EXECUTE 'DELETE FROM public.companies'; END IF; IF to_regclass('public.scrape_runs') IS NOT NULL THEN EXECUTE 'DELETE FROM public.scrape_runs'; END IF; END $$;
