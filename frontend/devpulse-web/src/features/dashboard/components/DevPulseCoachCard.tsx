import { useCallback, useEffect, useState } from 'react';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import {
  getActiveEngineLabel,
  runResumeAnalysis,
  useActiveAiEngine,
} from '@/shared/lib/ai-engine';
import { InlinePulseDots } from '@/shared/ui/LoadingState';

export interface DevPulseCoachCardProps {
  userId: string;
  displayName: string;
  xp: number;
  streak: number;
  solvedCount: number;
  targetRole?: string;
  skills?: string[];
}

interface CachedCoachPlan {
  timestamp: number;
  summary: string;
  steps: string[];
  engineLabel: string;
}

const CACHE_TTL_MS = 86_400_000; // 24 hours

function getCacheKey(userId: string): string {
  return `dp_coach_plan_v1_${userId || 'anon'}`;
}

function readCachedPlan(userId: string): CachedCoachPlan | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedCoachPlan>;
    if (
      typeof parsed.timestamp !== 'number' ||
      Date.now() - parsed.timestamp >= CACHE_TTL_MS ||
      !Array.isArray(parsed.steps) ||
      parsed.steps.length === 0
    ) {
      return null;
    }
    const steps = parsed.steps
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 4);
    if (steps.length === 0) return null;
    return {
      timestamp: parsed.timestamp,
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      steps,
      engineLabel:
        typeof parsed.engineLabel === 'string' && parsed.engineLabel.trim()
          ? parsed.engineLabel
          : getActiveEngineLabel(),
    };
  } catch {
    return null;
  }
}

function writeCachedPlan(userId: string, plan: CachedCoachPlan): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCacheKey(userId), JSON.stringify(plan));
  } catch {
    // Ignore storage quota errors.
  }
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) {
    const msg = err.message.trim();
    if (msg.startsWith('{') || msg.startsWith('[')) {
      return 'DevPulse Coach could not generate a plan right now. Please try again.';
    }
    return msg;
  }
  return 'DevPulse Coach could not generate a plan right now. Please try again.';
}

export function DevPulseCoachCard({
  userId,
  displayName,
  xp,
  streak,
  solvedCount,
  targetRole,
  skills,
}: DevPulseCoachCardProps) {
  const activeEngine = useActiveAiEngine();
  const [plan, setPlan] = useState<CachedCoachPlan | null>(() =>
    readCachedPlan(userId),
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlan(readCachedPlan(userId));
    setError(null);
  }, [userId]);

  const handleGenerate = useCallback(async () => {
    if (generating) return;
    setGenerating(true);
    setError(null);

    const normalizedSkills = (skills ?? [])
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const roleLabel = targetRole?.trim() || 'Software Engineer';
    const skillsLine =
      normalizedSkills.length > 0
        ? normalizedSkills.join(', ')
        : 'TypeScript, React, problem solving, git, debugging';

    // Build a grounded developer snapshot >= 180 chars so the AI engine
    // returns tailored engineering recommendations without brevity clamping.
    const profileSnapshot = [
      `Developer: ${displayName || 'Developer'}.`,
      `Target role: ${roleLabel}.`,
      `Current DevPulse metrics: ${xp} total XP, ${streak}-day active streak, ${solvedCount} Arena coding challenges solved.`,
      `Core technical skills and focus areas: ${skillsLine}.`,
      `Goal: Create a focused 7-day engineering growth sprint with concrete daily practice, debugging, and project-building steps.`,
    ].join(' ');

    try {
      const result = await runResumeAnalysis(profileSnapshot, {
        id: `coach-plan-${userId || 'anon'}`,
        title: `${roleLabel} — 7-Day Growth Plan`,
        company: 'DevPulse Coach',
        location: 'Remote',
        skills: normalizedSkills.length > 0 ? normalizedSkills : ['TypeScript', 'React', 'Testing'],
        requirements: [
          `Maintain or grow ${streak}-day coding streak`,
          `Build on ${solvedCount} solved Arena challenges (${xp} XP)`,
          `Ship measurable progress in ${skillsLine}`,
        ],
        summary: 'Generate 4 concrete 7-day action steps tailored to the developer metrics and skills.',
      });

      const steps = result.recommendations
        .map((step) => step.trim())
        .filter(Boolean)
        .slice(0, 4);

      if (steps.length === 0) {
        throw new Error('No action steps were returned. Please try again.');
      }

      const nextPlan: CachedCoachPlan = {
        timestamp: Date.now(),
        summary: result.summary.trim(),
        steps,
        engineLabel: getActiveEngineLabel(),
      };
      writeCachedPlan(userId, nextPlan);
      setPlan(nextPlan);
    } catch (err: unknown) {
      setError(formatErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  }, [displayName, generating, skills, solvedCount, streak, targetRole, userId, xp]);

  const hasPlan = Boolean(plan && plan.steps.length > 0);

  return (
    <section
      aria-label="DevPulse Coach"
      className="dp-card p-5 sm:p-6 flex flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-headline-md text-[var(--dp-text)]">
            DevPulse Coach
          </h2>
          <p className="font-body-sm text-[var(--dp-text-secondary)]">
            7-day sprint tailored to your XP &amp; streak
          </p>
        </div>
        <span className="dp-inset inline-flex shrink-0 items-center rounded-full px-2.5 py-1 font-label-sm text-[var(--dp-text-secondary)]">
          {activeEngine.label}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 font-body-sm text-red-400"
        >
          {error}
        </div>
      )}

      {generating && (
        <div className="dp-inset flex items-center gap-2.5 rounded-xl px-3.5 py-3 font-body-sm text-[var(--dp-text-secondary)]">
          <InlinePulseDots label="Generating 7-day plan" />
          <span>Building your 7-day plan…</span>
        </div>
      )}

      {!generating && hasPlan && plan && (
        <div className="flex flex-col gap-2.5">
          {plan.summary && (
            <p className="font-body-sm text-[var(--dp-text-secondary)]">
              {plan.summary}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {plan.steps.map((step, index) => (
              <li
                key={index}
                className="dp-inset flex items-start gap-2.5 rounded-xl px-3.5 py-2.5"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--dp-accent)]"
                />
                <span className="font-body-sm text-[var(--dp-text)]">
                  {step}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!generating && !hasPlan && !error && (
        <p className="dp-inset rounded-xl px-3.5 py-3 font-body-sm text-[var(--dp-text-secondary)]">
          Get 3–4 concrete next steps based on your {xp.toLocaleString()} XP,{' '}
          {streak}-day streak, and {solvedCount} solved{' '}
          {solvedCount === 1 ? 'challenge' : 'challenges'}. Cached for 24 hours.
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <HoverNeonAIButton
          size="sm"
          fullWidth
          disabled={generating}
          onClick={() => void handleGenerate()}
        >
          {generating ? (
            <span className="inline-flex items-center gap-2">
              <InlinePulseDots />
              <span>Generating…</span>
            </span>
          ) : hasPlan ? (
            'Refresh Plan'
          ) : (
            'Generate 7-Day Plan'
          )}
        </HoverNeonAIButton>
      </div>
    </section>
  );
}
