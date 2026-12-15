-- 1. Ensure safe optional profile fields exist for Settings -> Account & Profile
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS role text,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS github_url text,
  ADD COLUMN IF NOT EXISTS linkedin_url text,
  ADD COLUMN IF NOT EXISTS portfolio_url text,
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}'::text[];

-- 2. Dedicated private per-user settings table (RLS own-row only — never world-readable)
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_settings_own_select" ON public.user_settings;
CREATE POLICY "user_settings_own_select" ON public.user_settings
  FOR SELECT USING (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "user_settings_own_insert" ON public.user_settings;
CREATE POLICY "user_settings_own_insert" ON public.user_settings
  FOR INSERT WITH CHECK (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "user_settings_own_update" ON public.user_settings;
CREATE POLICY "user_settings_own_update" ON public.user_settings
  FOR UPDATE
  USING (auth.uid() = user_id OR private.is_super_admin())
  WITH CHECK (auth.uid() = user_id OR private.is_super_admin());

DROP POLICY IF EXISTS "user_settings_own_delete" ON public.user_settings;
CREATE POLICY "user_settings_own_delete" ON public.user_settings
  FOR DELETE USING (auth.uid() = user_id OR private.is_super_admin());

-- 3. Safe Account Deletion Requests table (lets Danger Zone submit real requests without client service_role)
CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deletion_req_own_insert" ON public.account_deletion_requests;
CREATE POLICY "deletion_req_own_insert" ON public.account_deletion_requests
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "deletion_req_own_select" ON public.account_deletion_requests;
CREATE POLICY "deletion_req_own_select" ON public.account_deletion_requests
  FOR SELECT USING (auth.uid() = user_id OR private.is_super_admin());
