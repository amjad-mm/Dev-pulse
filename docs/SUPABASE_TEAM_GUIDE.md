# DevPulse — Supabase Team Guide

Concise integration reference for frontend developers working on `frontend/devpulse-web/`.

---

## 1. Environment Setup (Public Client Keys Only)

Create `frontend/devpulse-web/.env.local` (never commit `.env.local` — it is gitignored):

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

Use the shared browser client helper instead of calling `createClient` directly:

```ts
import { getSupabaseBrowserClient } from '@/features/job-map/lib/supabase-client';

const supabase = getSupabaseBrowserClient();
```

---

## 2. Table Ownership by Teammate

| Teammate | Owned Tables / Views |
| --- | --- |
| **Amjad** | `profiles`, `community_posts`, `post_likes`, `post_comments`, `project_teams`, `project_members` |
| **Anshid** | `questions`, `answers`, `question_votes`, `answer_votes` |
| **Majid** | `challenges`, `challenge_submissions`, `typing_sprint_scores`, `activity_logs`, `leaderboard_view` |
| **Siyad** | `companies`, `jobs`, `issue_reports`, `user_job_bookmarks`, `user_job_applications`, `admin_audit_logs` |

---

## 3. Mandatory XP Rule (Anti-Cheat Ledger)

- **Always** award XP via the server-side RPC:

```ts
const { data: pointsAwarded, error } = await supabase.rpc('award_activity_xp', {
  p_action_type: 'challenge_solved', // see valid action types below
  p_reference_id: referenceId,       // unique ID for deduplication (e.g., challenge/question/post UUID)
});
```

- **Never** directly update `profiles.total_xp`, `profiles.current_streak`, or `profiles.last_active_date` from the client. Database triggers (`trg_protect_profile_columns`) overwrite direct client edits on sensitive profile columns.
- Valid `p_action_type` values in `public.award_activity_xp`:
  - `question_asked` (+10 XP)
  - `answer_posted` (+15 XP)
  - `answer_accepted` (+25 XP)
  - `challenge_solved` (+50 XP)
  - `typing_sprint_completed` (+20 XP)
  - `community_post_created` (+10 XP)
  - `daily_checkin` (+5 XP)
