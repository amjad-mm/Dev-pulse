-- 0019_global_user_profiles.sql
-- Secure aggregate statistics for public profiles and supporting indexes.
--
-- `challenge_submissions` intentionally keeps its own-row SELECT RLS policy.
-- Public profile statistics therefore go through an aggregate-only RPC that
-- never returns submission rows, source code, or private profile fields.

CREATE OR REPLACE FUNCTION public.get_public_profile_stats(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_challenges_solved integer := 0;
  v_owned_projects integer := 0;
  v_total_projects integer := 0;
  v_joined_projects integer := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'A valid user id is required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_user_id
      AND p.is_banned = false
  ) THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  SELECT COUNT(DISTINCT cs.challenge_id)::integer
  INTO v_challenges_solved
  FROM public.challenge_submissions cs
  WHERE cs.user_id = p_user_id
    AND cs.status = 'passed';

  SELECT COUNT(*)::integer
  INTO v_owned_projects
  FROM public.project_teams pt
  WHERE pt.owner_id = p_user_id;

  WITH owned_projects AS (
    SELECT pt.id AS project_id
    FROM public.project_teams pt
    WHERE pt.owner_id = p_user_id
  ),
  joined_projects AS (
    SELECT DISTINCT pm.project_id
    FROM public.project_members pm
    JOIN public.project_teams pt ON pt.id = pm.project_id
    WHERE pm.user_id = p_user_id
      AND pm.status = 'accepted'
  )
  SELECT COUNT(*)::integer
  INTO v_total_projects
  FROM (
    SELECT project_id FROM owned_projects
    UNION
    SELECT project_id FROM joined_projects
  ) distinct_projects;

  v_joined_projects := GREATEST(0, v_total_projects - v_owned_projects);

  RETURN jsonb_build_object(
    'challenges_solved', v_challenges_solved,
    'owned_projects', v_owned_projects,
    'joined_projects', v_joined_projects,
    'total_projects', v_total_projects
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_profile_stats(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_profile_stats(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_profile_stats(uuid) TO authenticated;

COMMENT ON FUNCTION public.get_public_profile_stats(uuid) IS
  'Returns aggregate-only public profile statistics (passed challenges and distinct team projects) for an authenticated viewer.';

CREATE INDEX IF NOT EXISTS idx_project_teams_owner_created
  ON public.project_teams (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_project_members_user_status
  ON public.project_members (user_id, status);

CREATE INDEX IF NOT EXISTS idx_challenge_submissions_user_status
  ON public.challenge_submissions (user_id, status);
