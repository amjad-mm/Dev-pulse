-- 1. Add hr_phone and make apply_url, hr_email & hr_phone nullable (separate statements)
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS hr_phone text;
ALTER TABLE public.jobs ALTER COLUMN apply_url DROP NOT NULL;
ALTER TABLE public.jobs ALTER COLUMN hr_email DROP NOT NULL;
ALTER TABLE public.jobs ALTER COLUMN hr_phone DROP NOT NULL;

-- 2. Replace invalid string literals ("nan", "null", "none", "undefined", "") with NULL
UPDATE public.jobs
SET
  apply_url = CASE
    WHEN lower(trim(COALESCE(apply_url, ''))) IN ('nan', 'null', 'none', 'undefined', '') THEN NULL
    ELSE trim(apply_url)
  END,
  hr_email = CASE
    WHEN lower(trim(COALESCE(hr_email, ''))) IN ('nan', 'null', 'none', 'undefined', '') THEN NULL
    ELSE trim(hr_email)
  END,
  hr_phone = CASE
    WHEN lower(trim(COALESCE(hr_phone, ''))) IN ('nan', 'null', 'none', 'undefined', '') THEN NULL
    ELSE trim(hr_phone)
  END;

-- 3. Archive existing non-IT rows without touching genuine IT/engineering roles
UPDATE public.jobs
SET status = 'archived'
WHERE status = 'active'
  AND title ~* '\m(business development|bdm|bde|legal|llb|company secretary|counsel|sales|telecaller|bpo|accountant|chartered accountant|hr executive|hr manager|human resource|recruiter|talent acquisition|office admin|receptionist|procurement|purchase manager|content writer|digital marketing|seo executive|customer support|voice process|graphic designer)\M'
  AND title !~* '(\m(software|developer|engineer|devops|sre|sdet|qa|tester|data|ml|ai|machine learning|fullstack|full stack|frontend|backend|react|python|java|dotnet|flutter|android|ios|cloud|cyber|security|architect|embedded|firmware|ui/ux|product designer)\M|\.net\M)';
