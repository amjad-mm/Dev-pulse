-- ============================================================================
-- 0009_arena_full_support.sql
-- Unblocks Majid's full Arena module (English Typing Sprint, Retries,
-- SQL Blitz, Server-Verified Logical Reasoning, Live Battle rooms, IST XP)
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;

-- 1. Typing Sprint: support Monkeytype-style English text modes
ALTER TABLE public.typing_sprint_scores
  ALTER COLUMN language SET DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'time_60',
  ADD COLUMN IF NOT EXISTS duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds BETWEEN 5 AND 600),
  ADD COLUMN IF NOT EXISTS word_count integer CHECK (word_count IS NULL OR word_count BETWEEN 1 AND 500);

-- 2. Challenge Submissions: allow user retries (UPSERT / UPDATE) safely under RLS
ALTER TABLE public.challenge_submissions
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP POLICY IF EXISTS "subs_update" ON public.challenge_submissions;
CREATE POLICY "subs_update" ON public.challenge_submissions
  FOR UPDATE
  USING (auth.uid() = user_id OR private.is_super_admin())
  WITH CHECK (auth.uid() = user_id OR private.is_super_admin());

-- 3. Challenges: allow 'SQL Blitz', MCQ options, and structured metadata
ALTER TABLE public.challenges DROP CONSTRAINT IF EXISTS challenges_category_check;
ALTER TABLE public.challenges
  ADD CONSTRAINT challenges_category_check
  CHECK (category IN ('Coding Challenges', 'SQL Challenges', 'SQL Blitz', 'Debugging', 'Logical Reasoning'));

ALTER TABLE public.challenges
  ADD COLUMN IF NOT EXISTS options jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 4. Server-only hidden answers for Logical Reasoning (never readable by clients)
CREATE TABLE IF NOT EXISTS private.challenge_answers (
  challenge_id uuid PRIMARY KEY REFERENCES public.challenges(id) ON DELETE CASCADE,
  correct_answer text NOT NULL,
  explanation text NOT NULL DEFAULT ''
);

-- 5. Live Battle rooms, invitations & history
CREATE TABLE IF NOT EXISTS public.arena_battles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenger_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opponent_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'active', 'completed', 'declined', 'cancelled')),
  duration_mins integer NOT NULL DEFAULT 15 CHECK (duration_mins BETWEEN 5 AND 60),
  started_at timestamptz,
  ends_at timestamptz,
  challenger_code text NOT NULL DEFAULT '',
  opponent_code text NOT NULL DEFAULT '',
  challenger_submitted_at timestamptz,
  opponent_submitted_at timestamptz,
  winner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.arena_battles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "battles_select" ON public.arena_battles;
CREATE POLICY "battles_select" ON public.arena_battles
  FOR SELECT USING (
    auth.uid() = challenger_id
    OR auth.uid() = opponent_id
    OR (opponent_id IS NULL AND status = 'pending')
    OR private.is_super_admin()
  );

DROP POLICY IF EXISTS "battles_insert" ON public.arena_battles;
CREATE POLICY "battles_insert" ON public.arena_battles
  FOR INSERT WITH CHECK (auth.uid() = challenger_id);

DROP POLICY IF EXISTS "battles_update" ON public.arena_battles;
CREATE POLICY "battles_update" ON public.arena_battles
  FOR UPDATE USING (
    auth.uid() = challenger_id
    OR auth.uid() = opponent_id
    OR (opponent_id IS NULL AND status = 'pending')
    OR private.is_super_admin()
  );

CREATE INDEX IF NOT EXISTS idx_arena_battles_status ON public.arena_battles(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_arena_battles_users ON public.arena_battles(challenger_id, opponent_id);

-- 6. Upgrade award_activity_xp: IST (Asia/Kolkata) daily streak + full Arena action rewards
CREATE OR REPLACE FUNCTION public.award_activity_xp(p_action_type text, p_reference_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ DECLARE v_uid uuid := auth.uid(); v_points integer; v_inserted integer; v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; v_last date; BEGIN IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;    v_points := CASE p_action_type WHEN 'question_asked' THEN 10 WHEN 'answer_posted' THEN 15 WHEN 'answer_accepted' THEN 25 WHEN 'challenge_solved' THEN 50 WHEN 'sql_blitz_solved' THEN 40 WHEN 'debugging_solved' THEN 50 WHEN 'reasoning_solved' THEN 35 WHEN 'typing_sprint_completed' THEN 20 WHEN 'battle_won' THEN 75 WHEN 'battle_completed' THEN 25 WHEN 'community_post_created' THEN 10 WHEN 'daily_checkin' THEN 5 ELSE 0 END;    IF v_points <= 0 THEN RETURN 0; END IF;    INSERT INTO public.activity_logs (user_id, action_type, points, reference_id) VALUES (v_uid, p_action_type, v_points, p_reference_id) ON CONFLICT (user_id, action_type, reference_id) DO NOTHING;    GET DIAGNOSTICS v_inserted = ROW_COUNT;    IF v_inserted > 0 THEN SELECT last_active_date INTO v_last FROM public.profiles WHERE id = v_uid; UPDATE public.profiles SET total_xp = total_xp + v_points, current_streak = CASE WHEN v_last = v_today THEN GREATEST(current_streak, 1) WHEN v_last = v_today - 1 THEN current_streak + 1 ELSE 1 END, last_active_date = v_today WHERE id = v_uid; RETURN v_points; END IF;    RETURN 0; END; $$;

GRANT EXECUTE ON FUNCTION public.award_activity_xp(text, text) TO authenticated;

-- 7. Server-authoritative Logical Reasoning checker RPC (keeps answers private)
CREATE OR REPLACE FUNCTION public.verify_reasoning_answer(p_challenge_id uuid, p_answer text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$ DECLARE v_uid uuid := auth.uid(); v_correct text; v_explanation text; v_is_match boolean; v_xp integer := 0; BEGIN IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;    SELECT correct_answer, explanation INTO v_correct, v_explanation FROM private.challenge_answers WHERE challenge_id = p_challenge_id;    IF v_correct IS NULL THEN RETURN jsonb_build_object('correct', false, 'explanation', 'No server answer configured for this challenge.', 'xp_awarded', 0); END IF;    v_is_match := lower(trim(COALESCE(p_answer, ''))) = lower(trim(v_correct));    INSERT INTO public.challenge_submissions (challenge_id, user_id, code, status, xp_awarded, attempts, updated_at) VALUES (p_challenge_id, v_uid, COALESCE(p_answer, ''), CASE WHEN v_is_match THEN 'passed' ELSE 'failed' END, 0, 1, now()) ON CONFLICT (challenge_id, user_id) DO UPDATE SET code = EXCLUDED.code, status = CASE WHEN public.challenge_submissions.status = 'passed' THEN 'passed' ELSE EXCLUDED.status END, attempts = public.challenge_submissions.attempts + 1, updated_at = now();    IF v_is_match THEN v_xp := public.award_activity_xp('reasoning_solved', p_challenge_id::text); IF v_xp > 0 THEN UPDATE public.challenge_submissions SET xp_awarded = GREATEST(xp_awarded, v_xp) WHERE challenge_id = p_challenge_id AND user_id = v_uid; END IF; END IF;    RETURN jsonb_build_object( 'correct', v_is_match, 'explanation', CASE WHEN v_is_match THEN v_explanation ELSE 'Not quite right — review the logic and try again.' END, 'xp_awarded', v_xp ); END; $$;

GRANT EXECUTE ON FUNCTION public.verify_reasoning_answer(uuid, text) TO authenticated;

-- 8. Seed 1 real MCQ Logical Reasoning challenge + hidden server answer (if missing)
DO $$ DECLARE v_cid uuid; BEGIN IF NOT EXISTS ( SELECT 1 FROM public.challenges WHERE category = 'Logical Reasoning' AND jsonb_array_length(options) > 0 ) THEN INSERT INTO public.challenges (title, category, difficulty, duration_mins, xp_reward, prompt, starter_code, options, is_daily) VALUES ( 'Time Complexity of Nested Halving Loop', 'Logical Reasoning', 'Easy', 10, 35, 'An outer loop runs n times, and an inner loop starts at j = n and halves j each iteration (j = Math.floor(j / 2)) while j > 0. What is the tight worst-case time complexity?', '', '["O(n)", "O(n log n)", "O(n^2)", "O(log n)"]'::jsonb, false ) RETURNING id INTO v_cid;      INSERT INTO private.challenge_answers (challenge_id, correct_answer, explanation) VALUES ( v_cid, 'O(n log n)', 'The outer loop executes n times, and for each iteration the inner loop halves j from n down to 0 in O(log n) steps, giving O(n log n) total work.' ) ON CONFLICT (challenge_id) DO NOTHING; END IF; END $$;
