-- 0018_learning_hub_supabase.sql
-- Idempotent Learning Hub completion: saved_questions, atomic accept_learning_answer RPC,
-- missing performance indexes, and lightweight Realtime for questions & answers.

-- 1. Ensure RLS is enabled on all Learning Hub tables
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_votes ENABLE ROW LEVEL SECURITY;

-- 2. Saved Questions table (private bookmarks per user)
CREATE TABLE IF NOT EXISTS public.saved_questions (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, question_id)
);

ALTER TABLE public.saved_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_questions_select_own ON public.saved_questions;
CREATE POLICY saved_questions_select_own
  ON public.saved_questions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS saved_questions_insert_own ON public.saved_questions;
CREATE POLICY saved_questions_insert_own
  ON public.saved_questions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS saved_questions_delete_own ON public.saved_questions;
CREATE POLICY saved_questions_delete_own
  ON public.saved_questions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 3. Atomic Server-Side Accepted Answer RPC
CREATE OR REPLACE FUNCTION public.accept_learning_answer(
  p_question_id uuid,
  p_answer_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_author_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: authentication required';
  END IF;

  SELECT author_id
  INTO v_author_id
  FROM public.questions
  WHERE id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  IF v_author_id <> v_uid AND NOT COALESCE(private.is_super_admin(), false) THEN
    RAISE EXCEPTION 'Forbidden: only the question author can accept or unaccept an answer';
  END IF;

  IF p_answer_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.answers
      WHERE id = p_answer_id
        AND question_id = p_question_id
    ) THEN
      RAISE EXCEPTION 'Answer does not belong to this question';
    END IF;
  END IF;

  UPDATE public.answers
  SET is_accepted = false
  WHERE question_id = p_question_id
    AND is_accepted = true;

  IF p_answer_id IS NOT NULL THEN
    UPDATE public.answers
    SET is_accepted = true
    WHERE id = p_answer_id
      AND question_id = p_question_id;

    UPDATE public.questions
    SET accepted_answer_id = p_answer_id,
        is_solved = true
    WHERE id = p_question_id;

    RETURN jsonb_build_object(
      'question_id', p_question_id,
      'accepted_answer_id', p_answer_id,
      'is_solved', true
    );
  ELSE
    UPDATE public.questions
    SET accepted_answer_id = NULL,
        is_solved = false
    WHERE id = p_question_id;

    RETURN jsonb_build_object(
      'question_id', p_question_id,
      'accepted_answer_id', NULL,
      'is_solved', false
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_learning_answer(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_learning_answer(uuid, uuid) TO authenticated;

-- 4. Performance Indexes (idx_questions_created already exists on created_at DESC)
CREATE INDEX IF NOT EXISTS idx_questions_author_id
  ON public.questions (author_id);

CREATE INDEX IF NOT EXISTS idx_answers_question_created_asc
  ON public.answers (question_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_saved_questions_user_created_desc
  ON public.saved_questions (user_id, created_at DESC);

-- 5. Lightweight Realtime (only public.questions and public.answers)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'questions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.questions;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'answers'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.answers;
  END IF;
END $$;
