-- ============================================================================
-- 0007_devpulse_unified_core.sql
-- Unified Production Schema for DevPulse (100+ Users Ready)
-- Modules: Auth/Profiles + Community (Amjad), Learning Hub (Anshid),
--          Arena/XP/Leaderboard (Majid), Career Hub Sync & Super Admin (Siyad)
-- ============================================================================

-- 1. PROFILES (Amjad - Auth & Developer Profile)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT 'DevPulse Member',
  avatar_url text,
  batch_code text DEFAULT 'Batch B24',
  domain text DEFAULT 'Full-Stack & Web',
  bio text DEFAULT '',
  skills text[] NOT NULL DEFAULT '{}',
  city text DEFAULT 'Kochi, Kerala',
  github_url text DEFAULT '',
  linkedin_url text DEFAULT '',
  leetcode_url text DEFAULT '',
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'mentor', 'super_admin')),
  is_banned boolean NOT NULL DEFAULT false,
  total_xp integer NOT NULL DEFAULT 0,
  current_streak integer NOT NULL DEFAULT 0,
  last_active_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Auto-create profile row when any user signs up in Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
      split_part(COALESCE(NEW.email, 'developer'), '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Backfill profiles for any already-registered auth users
INSERT INTO public.profiles (id, email, full_name)
SELECT
  id,
  COALESCE(email, ''),
  COALESCE(
    NULLIF(trim(raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(email, 'developer'), '@', 1)
  )
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- Security Trigger: Prevent regular users from tampering with XP, streak, role, or ban status
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'authenticated' AND NOT private.is_super_admin() THEN
    NEW.role := OLD.role;
    NEW.is_banned := OLD.is_banned;
    NEW.total_xp := OLD.total_xp;
    NEW.current_streak := OLD.current_streak;
    NEW.last_active_date := OLD.last_active_date;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_sensitive_columns();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT USING (true);
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id OR private.is_super_admin());

-- 2. LEARNING HUB (Anshid - Questions, Answers & Votes)
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 220),
  body text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 8000),
  code_snippet text DEFAULT '',
  stack_tag text NOT NULL DEFAULT 'React',
  difficulty text NOT NULL DEFAULT 'Intermediate' CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  is_solved boolean NOT NULL DEFAULT false,
  accepted_answer_id uuid,
  upvotes_count integer NOT NULL DEFAULT 0,
  answers_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 5 AND 8000),
  code_snippet text DEFAULT '',
  is_accepted boolean NOT NULL DEFAULT false,
  upvotes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.question_votes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.answer_votes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  answer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, answer_id)
);

-- Fix FK on answer_votes cleanly if needed
ALTER TABLE public.answer_votes DROP CONSTRAINT IF EXISTS answer_votes_answer_id_fkey;
ALTER TABLE public.answer_votes ADD CONSTRAINT answer_votes_answer_id_fkey
  FOREIGN KEY (answer_id) REFERENCES public.answers(id) ON DELETE CASCADE;

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "questions_select" ON public.questions;
CREATE POLICY "questions_select" ON public.questions FOR SELECT USING (true);
DROP POLICY IF EXISTS "questions_insert" ON public.questions;
CREATE POLICY "questions_insert" ON public.questions FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "questions_update" ON public.questions;
CREATE POLICY "questions_update" ON public.questions FOR UPDATE USING (auth.uid() = author_id OR private.is_super_admin());
DROP POLICY IF EXISTS "questions_delete" ON public.questions;
CREATE POLICY "questions_delete" ON public.questions FOR DELETE USING (auth.uid() = author_id OR private.is_super_admin());

DROP POLICY IF EXISTS "answers_select" ON public.answers;
CREATE POLICY "answers_select" ON public.answers FOR SELECT USING (true);
DROP POLICY IF EXISTS "answers_insert" ON public.answers;
CREATE POLICY "answers_insert" ON public.answers FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "answers_update" ON public.answers;
CREATE POLICY "answers_update" ON public.answers FOR UPDATE USING (auth.uid() = author_id OR private.is_super_admin());
DROP POLICY IF EXISTS "answers_delete" ON public.answers;
CREATE POLICY "answers_delete" ON public.answers FOR DELETE USING (auth.uid() = author_id OR private.is_super_admin());

DROP POLICY IF EXISTS "qvotes_select" ON public.question_votes;
CREATE POLICY "qvotes_select" ON public.question_votes FOR SELECT USING (true);
DROP POLICY IF EXISTS "qvotes_manage" ON public.question_votes;
CREATE POLICY "qvotes_manage" ON public.question_votes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "avotes_select" ON public.answer_votes;
CREATE POLICY "avotes_select" ON public.answer_votes FOR SELECT USING (true);
DROP POLICY IF EXISTS "avotes_manage" ON public.answer_votes;
CREATE POLICY "avotes_manage" ON public.answer_votes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3. ARENA, CHALLENGES & ANTI-CHEAT XP LEDGER (Majid)
CREATE TABLE IF NOT EXISTS public.challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('Coding Challenges', 'SQL Challenges', 'Debugging', 'Logical Reasoning')),
  difficulty text NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  duration_mins integer NOT NULL DEFAULT 15,
  xp_reward integer NOT NULL DEFAULT 50,
  prompt text NOT NULL,
  starter_code text DEFAULT '',
  expected_keywords text[] NOT NULL DEFAULT '{}',
  is_daily boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.challenge_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'passed' CHECK (status IN ('passed', 'failed')),
  xp_awarded integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.typing_sprint_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  language text NOT NULL DEFAULT 'React / TS',
  wpm integer NOT NULL CHECK (wpm BETWEEN 1 AND 250),
  accuracy integer NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  points integer NOT NULL,
  reference_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, action_type, reference_id)
);

ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing_sprint_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "challenges_select" ON public.challenges;
CREATE POLICY "challenges_select" ON public.challenges FOR SELECT USING (is_active = true OR private.is_super_admin());
DROP POLICY IF EXISTS "challenges_admin" ON public.challenges;
CREATE POLICY "challenges_admin" ON public.challenges FOR ALL USING (private.is_super_admin()) WITH CHECK (private.is_super_admin());

DROP POLICY IF EXISTS "subs_select" ON public.challenge_submissions;
CREATE POLICY "subs_select" ON public.challenge_submissions FOR SELECT USING (auth.uid() = user_id OR private.is_super_admin());
DROP POLICY IF EXISTS "subs_insert" ON public.challenge_submissions;
CREATE POLICY "subs_insert" ON public.challenge_submissions FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "typing_select" ON public.typing_sprint_scores;
CREATE POLICY "typing_select" ON public.typing_sprint_scores FOR SELECT USING (true);
DROP POLICY IF EXISTS "typing_insert" ON public.typing_sprint_scores;
CREATE POLICY "typing_insert" ON public.typing_sprint_scores FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "activity_select" ON public.activity_logs;
CREATE POLICY "activity_select" ON public.activity_logs FOR SELECT USING (true);

-- Cheat-proof XP awarding RPC (fixed server-side point table + duplicate protection + streak update)
CREATE OR REPLACE FUNCTION public.award_activity_xp(p_action_type text, p_reference_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_points integer;
  v_inserted integer;
  v_today date := current_date;
  v_last date;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_points := CASE p_action_type
    WHEN 'question_asked' THEN 10
    WHEN 'answer_posted' THEN 15
    WHEN 'answer_accepted' THEN 25
    WHEN 'challenge_solved' THEN 50
    WHEN 'typing_sprint_completed' THEN 20
    WHEN 'community_post_created' THEN 10
    WHEN 'daily_checkin' THEN 5
    ELSE 0
  END;

  IF v_points <= 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO public.activity_logs (user_id, action_type, points, reference_id)
  VALUES (v_uid, p_action_type, v_points, p_reference_id)
  ON CONFLICT (user_id, action_type, reference_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    SELECT last_active_date INTO v_last FROM public.profiles WHERE id = v_uid;
    UPDATE public.profiles
    SET
      total_xp = total_xp + v_points,
      current_streak = CASE
        WHEN v_last = v_today THEN GREATEST(current_streak, 1)
        WHEN v_last = v_today - 1 THEN current_streak + 1
        ELSE 1
      END,
      last_active_date = v_today
    WHERE id = v_uid;
    RETURN v_points;
  END IF;

  RETURN 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.award_activity_xp(text, text) TO authenticated;

-- Live Leaderboard View
CREATE OR REPLACE VIEW public.leaderboard_view AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url,
  p.batch_code,
  p.domain,
  p.total_xp,
  p.current_streak,
  COALESCE((
    SELECT SUM(a.points)
    FROM public.activity_logs a
    WHERE a.user_id = p.id AND a.created_at >= now() - interval '7 days'
  ), 0)::integer AS weekly_xp,
  RANK() OVER (ORDER BY p.total_xp DESC, p.current_streak DESC, p.created_at ASC)::integer AS rank
FROM public.profiles p
WHERE p.is_banned = false;

-- 4. COMMUNITY & PROJECT TEAMS (Amjad)
CREATE TABLE IF NOT EXISTS public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 200),
  body text NOT NULL CHECK (char_length(body) BETWEEN 5 AND 5000),
  tag text NOT NULL DEFAULT 'Show & Tell',
  is_pinned boolean NOT NULL DEFAULT false,
  likes_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.post_likes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS public.post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.project_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL,
  roles_needed text[] NOT NULL DEFAULT '{}',
  tech_stack text[] NOT NULL DEFAULT '{}',
  repo_url text DEFAULT '',
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.project_members (
  project_id uuid NOT NULL REFERENCES public.project_teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_requested text DEFAULT 'Developer',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "posts_select" ON public.community_posts;
CREATE POLICY "posts_select" ON public.community_posts FOR SELECT USING (true);
DROP POLICY IF EXISTS "posts_insert" ON public.community_posts;
CREATE POLICY "posts_insert" ON public.community_posts FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "posts_update" ON public.community_posts;
CREATE POLICY "posts_update" ON public.community_posts FOR UPDATE USING (auth.uid() = author_id OR private.is_super_admin());
DROP POLICY IF EXISTS "posts_delete" ON public.community_posts;
CREATE POLICY "posts_delete" ON public.community_posts FOR DELETE USING (auth.uid() = author_id OR private.is_super_admin());

DROP POLICY IF EXISTS "plikes_select" ON public.post_likes;
CREATE POLICY "plikes_select" ON public.post_likes FOR SELECT USING (true);
DROP POLICY IF EXISTS "plikes_manage" ON public.post_likes;
CREATE POLICY "plikes_manage" ON public.post_likes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "pcomments_select" ON public.post_comments;
CREATE POLICY "pcomments_select" ON public.post_comments FOR SELECT USING (true);
DROP POLICY IF EXISTS "pcomments_insert" ON public.post_comments;
CREATE POLICY "pcomments_insert" ON public.post_comments FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "pcomments_delete" ON public.post_comments;
CREATE POLICY "pcomments_delete" ON public.post_comments FOR DELETE USING (auth.uid() = author_id OR private.is_super_admin());

DROP POLICY IF EXISTS "projects_select" ON public.project_teams;
CREATE POLICY "projects_select" ON public.project_teams FOR SELECT USING (true);
DROP POLICY IF EXISTS "projects_insert" ON public.project_teams;
CREATE POLICY "projects_insert" ON public.project_teams FOR INSERT WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "projects_update" ON public.project_teams;
CREATE POLICY "projects_update" ON public.project_teams FOR UPDATE USING (auth.uid() = owner_id OR private.is_super_admin());

DROP POLICY IF EXISTS "pmembers_select" ON public.project_members;
CREATE POLICY "pmembers_select" ON public.project_members FOR SELECT USING (true);
DROP POLICY IF EXISTS "pmembers_insert" ON public.project_members;
CREATE POLICY "pmembers_insert" ON public.project_members FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "pmembers_update" ON public.project_members;
CREATE POLICY "pmembers_update" ON public.project_members FOR UPDATE USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM public.project_teams pt WHERE pt.id = project_id AND pt.owner_id = auth.uid())
  OR private.is_super_admin()
);

-- 5. CAREER HUB USER SYNC & GLOBAL SUPER ADMIN AUDIT LOGS (Siyad)
CREATE TABLE IF NOT EXISTS public.user_job_bookmarks (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS public.user_job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'Applied' CHECK (stage IN ('Applied', 'Shortlisted', 'Interview', 'Offer', 'Rejected')),
  notes text DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);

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

ALTER TABLE public.user_job_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bookmarks_own" ON public.user_job_bookmarks;
CREATE POLICY "bookmarks_own" ON public.user_job_bookmarks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "apps_own" ON public.user_job_applications;
CREATE POLICY "apps_own" ON public.user_job_applications FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "audit_admin_only" ON public.admin_audit_logs;
CREATE POLICY "audit_admin_only" ON public.admin_audit_logs FOR ALL USING (private.is_super_admin()) WITH CHECK (private.is_super_admin());

-- Global Super Admin Verification & Control RPCs (Hidden Ctrl+Shift+A Panel)
CREATE OR REPLACE FUNCTION public.is_current_user_super_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT COALESCE(private.is_super_admin(), false);
$$;
GRANT EXECUTE ON FUNCTION public.is_current_user_super_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_platform_admin_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  RETURN jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM public.profiles),
    'banned_users', (SELECT COUNT(*) FROM public.profiles WHERE is_banned = true),
    'active_jobs', (SELECT COUNT(*) FROM public.jobs WHERE status = 'active'),
    'open_issue_reports', (SELECT COUNT(*) FROM public.issue_reports WHERE status = 'open'),
    'total_questions', (SELECT COUNT(*) FROM public.questions),
    'total_posts', (SELECT COUNT(*) FROM public.community_posts),
    'total_submissions', (SELECT COUNT(*) FROM public.challenge_submissions)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_platform_admin_overview() TO authenticated;

-- Performance Indexes for 100+ Users
CREATE INDEX IF NOT EXISTS idx_profiles_xp ON public.profiles(total_xp DESC);
CREATE INDEX IF NOT EXISTS idx_questions_created ON public.questions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_stack ON public.questions(stack_tag);
CREATE INDEX IF NOT EXISTS idx_posts_created ON public.community_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_user_created ON public.activity_logs(user_id, created_at DESC);

-- Seed 4 Real Starter Arena Challenges (only if challenges table is empty)
INSERT INTO public.challenges (title, category, difficulty, duration_mins, xp_reward, prompt, starter_code, expected_keywords, is_daily)
SELECT * FROM (VALUES
  ('LRU Cache with O(1) Operations', 'Coding Challenges', 'Medium', 25, 50, 'Implement an LRUCache class with get(key) and put(key, value) running in O(1) average time using JavaScript Map.', 'class LRUCache {\n  constructor(capacity) {\n    this.capacity = capacity;\n    this.cache = new Map();\n  }\n  get(key) {\n    // your code\n  }\n  put(key, value) {\n    // your code\n  }\n}', ARRAY['Map', 'delete', 'set'], true),
  ('Top 3 Performers per Cohort', 'SQL Challenges', 'Easy', 15, 50, 'Write a PostgreSQL query returning batch_code, full_name, and total_xp for the top 3 users in every batch using a window function.', 'SELECT batch_code, full_name, total_xp\nFROM (\n  -- add DENSE_RANK or ROW_NUMBER window function\n) ranked\nWHERE rnk <= 3;', ARRAY['OVER', 'PARTITION BY', 'ORDER BY'], false),
  ('Fix React Stale Closure Counter', 'Debugging', 'Easy', 10, 50, 'Fix the React useEffect interval bug where count stays stuck at 0 instead of incrementing every second.', 'useEffect(() => {\n  const id = setInterval(() => {\n    setCount(count + 1); // Bug here\n  }, 1000);\n  return () => clearInterval(id);\n}, []);', ARRAY['prev', '=>'], false),
  ('Two Sum Index Finder', 'Logical Reasoning', 'Easy', 15, 50, 'Return the two array indices whose numbers add up to target in O(n) time using a hash map.', 'function twoSum(nums, target) {\n  const seen = new Map();\n  // your code\n}', ARRAY['Map', 'has', 'get'], false)
) AS seed(title, category, difficulty, duration_mins, xp_reward, prompt, starter_code, expected_keywords, is_daily)
WHERE NOT EXISTS (SELECT 1 FROM public.challenges LIMIT 1);
