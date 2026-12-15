-- 1. Allow users to save their resume once on their DevPulse profile (shared with My Profile & Prep Kit)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS resume_text text,
  ADD COLUMN IF NOT EXISTS resume_filename text,
  ADD COLUMN IF NOT EXISTS resume_updated_at timestamptz;

-- 2. Archive non-coding SEO / AEO / GEO / UX Writer marketing roles
UPDATE public.jobs
SET status = 'archived'
WHERE status = 'active'
  AND title ~* '\m(ux writer|technical writer|content writer|seo|aeo|geo specialist|growth specialist|search optimization|llm seo)\M'
  AND title !~* '\m(software|developer|engineer|devops|sre|sdet|qa|data scientist|ml engineer|cybersecurity)\M';
