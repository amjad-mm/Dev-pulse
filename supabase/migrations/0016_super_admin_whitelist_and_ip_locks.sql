-- 1. Private Super Admin whitelist (source of truth for server-side access)
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.admin_emails (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.admin_emails
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Server-side role check used by every RLS policy. A caller is a Super Admin
-- when their verified JWT email is whitelisted, or their profile role is set.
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

-- Whitelist the 4 primary DevPulse Super Admins
INSERT INTO private.admin_emails (email)
VALUES
  ('mhdsiyad49@gmail.com'),
  ('talktomajid1@gmail.com'),
  ('amjadmm127@gmail.com'),
  ('anshidadi40@gmail.com')
ON CONFLICT DO NOTHING;

-- Sync display role on public.profiles for any of those 4 accounts that already exist
UPDATE public.profiles
SET role = 'super_admin'
WHERE lower(email) IN (
  'mhdsiyad49@gmail.com',
  'talktomajid1@gmail.com',
  'amjadmm127@gmail.com',
  'anshidadi40@gmail.com'
);

-- 2. RPC: Service-role whitelist check used by the admin-gate Edge Function
CREATE OR REPLACE FUNCTION public.internal_check_admin_email(p_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.admin_emails ae
    WHERE lower(ae.email) = lower(trim(COALESCE(p_email, '')))
  ) OR EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE lower(p.email) = lower(trim(COALESCE(p_email, '')))
      AND p.role = 'super_admin'
  );
$$;

REVOKE ALL ON FUNCTION public.internal_check_admin_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.internal_check_admin_email(text) FROM anon;
REVOKE ALL ON FUNCTION public.internal_check_admin_email(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.internal_check_admin_email(text) TO service_role;

-- 3. RPC: Exact live whitelist for the Super Admin security screen
CREATE OR REPLACE FUNCTION public.admin_list_whitelisted_emails()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object('email', ae.email, 'created_at', ae.created_at)
        ORDER BY ae.email
      )
      FROM private.admin_emails ae
    ),
    '[]'::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_whitelisted_emails() TO authenticated;

-- 4. Server-enforced IP Lockout Table (3 failed strikes -> blocked until approved)
CREATE TABLE IF NOT EXISTS public.admin_ip_locks (
  ip_address text PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'watching' CHECK (status IN ('watching', 'blocked', 'approved')),
  last_attempted_email text,
  last_user_agent text,
  blocked_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_ip_locks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_ip_locks_admin_only" ON public.admin_ip_locks;
CREATE POLICY "admin_ip_locks_admin_only" ON public.admin_ip_locks
  FOR ALL
  USING (private.is_super_admin())
  WITH CHECK (private.is_super_admin());

-- 5. Super Admin Access & Intrusion Log (records who entered + who tried)
CREATE TABLE IF NOT EXISTS public.admin_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address text NOT NULL,
  attempted_email text,
  outcome text NOT NULL CHECK (outcome IN ('success', 'failed_password', 'not_whitelisted', 'blocked_ip')),
  user_agent text,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_access_logs_created ON public.admin_access_logs (created_at DESC);

ALTER TABLE public.admin_access_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_access_logs_admin_only" ON public.admin_access_logs;
CREATE POLICY "admin_access_logs_admin_only" ON public.admin_access_logs
  FOR SELECT
  USING (private.is_super_admin());

-- 6. RPC: Super Admin Approve / Unblock or Re-Block an IP
CREATE OR REPLACE FUNCTION public.admin_manage_ip_lock(p_ip text, p_action text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_actor_email text;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  IF p_action = 'approve' THEN
    UPDATE public.admin_ip_locks
    SET status = 'approved',
        failed_attempts = 0,
        approved_by = auth.uid(),
        approved_at = now(),
        updated_at = now()
    WHERE ip_address = p_ip;
  ELSIF p_action = 'block' THEN
    UPDATE public.admin_ip_locks
    SET status = 'blocked',
        blocked_at = COALESCE(blocked_at, now()),
        updated_at = now()
    WHERE ip_address = p_ip;
  ELSE
    RAISE EXCEPTION 'Invalid action: %', p_action;
  END IF;

  SELECT email INTO v_actor_email FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, metadata)
  VALUES (
    auth.uid(),
    v_actor_email,
    'ip_' || p_action,
    'admin_ip_lock',
    p_ip,
    jsonb_build_object('ip', p_ip)
  );

  RETURN jsonb_build_object('ok', true, 'ip', p_ip, 'action', p_action);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_manage_ip_lock(text, text) TO authenticated;

-- 7. RPC: Safe Role Update (keeps public.profiles.role AND private.admin_emails in sync)
CREATE OR REPLACE FUNCTION public.admin_set_user_role(p_user_id uuid, p_new_role text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_target_email text;
  v_actor_email text;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin access required';
  END IF;

  IF p_user_id = auth.uid() AND p_new_role <> 'super_admin' THEN
    RAISE EXCEPTION 'You cannot demote your own Super Admin account.';
  END IF;

  IF p_new_role NOT IN ('student', 'super_admin') THEN
    RAISE EXCEPTION 'Invalid role: %', p_new_role;
  END IF;

  SELECT email INTO v_target_email FROM public.profiles WHERE id = p_user_id;
  IF v_target_email IS NULL THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  UPDATE public.profiles SET role = p_new_role WHERE id = p_user_id;

  IF p_new_role = 'super_admin' THEN
    INSERT INTO private.admin_emails (email) VALUES (lower(v_target_email)) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM private.admin_emails WHERE lower(email) = lower(v_target_email);
  END IF;

  SELECT email INTO v_actor_email FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, metadata)
  VALUES (
    auth.uid(),
    v_actor_email,
    'role_changed',
    'profile',
    p_user_id::text,
    jsonb_build_object('email', v_target_email, 'role', p_new_role)
  );

  RETURN jsonb_build_object('ok', true, 'user_id', p_user_id, 'role', p_new_role);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;

-- 8. Explicit table grants (RLS still restricts every write to Super Admins).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_ip_locks TO authenticated;
GRANT ALL ON public.admin_ip_locks TO service_role;

GRANT SELECT, INSERT ON public.admin_access_logs TO authenticated;
GRANT ALL ON public.admin_access_logs TO service_role;
