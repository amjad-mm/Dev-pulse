CREATE TABLE IF NOT EXISTS public.issue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.issue_reports
  ALTER COLUMN job_id DROP NOT NULL,
  ALTER COLUMN reason DROP NOT NULL,
  ALTER COLUMN issue_type DROP NOT NULL,
  ALTER COLUMN source_view DROP NOT NULL,
  ALTER COLUMN session_hash DROP NOT NULL;

ALTER TABLE public.issue_reports
  ADD COLUMN IF NOT EXISTS ticket_code text NOT NULL DEFAULT ('DP-' || upper(substr(gen_random_uuid()::text, 1, 6))),
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reporter_name text,
  ADD COLUMN IF NOT EXISTS reporter_email text,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'bug',
  ADD COLUMN IF NOT EXISTS module text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS subject text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS entity_type text,
  ADD COLUMN IF NOT EXISTS entity_id text,
  ADD COLUMN IF NOT EXISTS entity_label text,
  ADD COLUMN IF NOT EXISTS source_route text,
  ADD COLUMN IF NOT EXISTS diagnostics jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS admin_reply text,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_issue_reports_user_created ON public.issue_reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_issue_reports_status_created ON public.issue_reports (status, created_at DESC);

ALTER TABLE public.issue_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "issue_reports_insert_policy" ON public.issue_reports;
CREATE POLICY "issue_reports_insert_policy" ON public.issue_reports
  FOR INSERT
  WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "issue_reports_select_own_or_admin" ON public.issue_reports;
CREATE POLICY "issue_reports_select_own_or_admin" ON public.issue_reports
  FOR SELECT
  USING (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "issue_reports_update_admin_only" ON public.issue_reports;
CREATE POLICY "issue_reports_update_admin_only" ON public.issue_reports
  FOR UPDATE
  USING (private.is_super_admin())
  WITH CHECK (private.is_super_admin());

DROP POLICY IF EXISTS "issue_reports_delete_admin_only" ON public.issue_reports;
CREATE POLICY "issue_reports_delete_admin_only" ON public.issue_reports
  FOR DELETE
  USING (private.is_super_admin());
