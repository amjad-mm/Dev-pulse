import React from 'react';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type {
  ArenaCategory,
  ArenaSnapshot,
  CodingChallengeDefinition,
} from '../types/arena';
import { CHALLENGE_CATALOG } from '../data/fixtures/challenges';
import { TYPING_PASSAGES } from '../data/fixtures/typing-texts';
import { SmartImage } from '@/shared/components/SmartImage';
import {
  DifficultyBadge,
  FOCUS_RING,
  LocalPreviewNotice,
  Panel,
  Pill,
  PrimaryButton,
  ProgressBar,
  SectionHeading,
  type Tone,
} from './ui';
import { ArenaIntroBanner } from './ArenaIntroBanner';
import { ArenaModeCard, type ArenaModeCardModel } from './ArenaModeCard';
import {
  CodingPreview,
  LiveBattlePreview,
  LogicPreview,
  TypingPreview,
} from './ModePreviews';
import '../styles/arena-ui.css';
import {
  bestTypingAccuracy,
  bestTypingWpm,
  claimedTypingDays,
  solvedCount,
  topLeaderboardRows,
  viewerRank,
} from '../store/arena-selectors';
import { allCategoryProgress } from '../lib/arena-progress';
import { initialsForName } from '../lib/live-battle/simulation';

const DIFFICULTY_ORDER = ['Easy', 'Medium', 'Hard'] as const;

function difficultyRangeFor(category: ArenaCategory): string {
  const present = DIFFICULTY_ORDER.filter((difficulty) =>
    CHALLENGE_CATALOG.some(
      (challenge) => challenge.category === category && challenge.difficulty === difficulty,
    ),
  );
  if (present.length === 0) return '';
  if (present.length === 1) return present[0];
  return `${present[0]}–${present[present.length - 1]}`;
}

const MODE_DIFFICULTY_RANGE: Partial<Record<ArenaCategory, string>> = {
  coding: difficultyRangeFor('coding'),
  logic: difficultyRangeFor('logic'),
};

type ModeMeta = Pick<
  ArenaModeCardModel,
  | 'mode'
  | 'title'
  | 'description'
  | 'icon'
  | 'ctaLabel'
  | 'accent'
  | 'eyebrow'
  | 'category'
  | 'metaLabel'
>;

const MODE_META: ModeMeta[] = [
  {
    mode: 'typing',
    title: 'Typing Sprint',
    description: 'Timed and word-count sprints with a 20 XP daily reward.',
    icon: 'keyboard',
    ctaLabel: 'Enter Arena',
    accent: 'sky',
    eyebrow: 'Speed & accuracy',
    metaLabel: '9 sprint formats · Normal English',
  },
  {
    mode: 'coding',
    title: 'Coding Challenges',
    description: 'Work through guided coding prompts and static checks.',
    icon: 'code',
    ctaLabel: 'Enter Arena',
    accent: 'violet',
    eyebrow: 'Code challenges',
    category: 'coding',
  },
  {
    mode: 'logic',
    title: 'Logical Reasoning',
    description: 'Short reasoning puzzles with a written justification.',
    icon: 'psychology',
    ctaLabel: 'Enter Arena',
    accent: 'indigo',
    eyebrow: 'Reasoning puzzles',
    category: 'logic',
  },
  {
    mode: 'live',
    title: 'Live Battle',
    description:
      'Go head-to-head in a local 1v1 reasoning battle: answer trusted reasoning puzzles faster than your mock rival.',
    icon: 'compare_arrows',
    ctaLabel: 'Play Now',
    accent: 'amber',
    eyebrow: '1v1 competition',
    metaLabel: 'Local simulation · no XP',
  },
];

const ICON_TONE_CLASS: Record<Tone, string> = {
  mint: 'bg-mint text-on-mint',
  'soft-blue': 'bg-soft-blue text-on-soft-blue',
  pink: 'bg-pink text-on-pink',
  yellow: 'bg-yellow text-on-yellow',
  lavender: 'bg-lavender text-on-lavender',
  neutral: 'bg-light-surface-subtle text-secondary-text border border-border',
};

const ArenaIcon: React.FC<{ icon: string; tone: Tone }> = ({ icon, tone }) => (
  <span
    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full ${ICON_TONE_CLASS[tone]}`}
    aria-hidden="true"
  >
    <span className="material-symbols-outlined text-[18px]">{icon}</span>
  </span>
);

const ArenaStatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  helper: React.ReactNode;
  icon: string;
  tone: Tone;
  badge?: React.ReactNode;
}> = ({ label, value, helper, icon, tone, badge }) => (
  <Panel className="flex min-w-0 flex-col justify-between gap-2">
    <div className="flex items-start justify-between gap-2">
      <span className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">{label}</span>
      <ArenaIcon icon={icon} tone={tone} />
    </div>
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="font-stat-lg-mobile text-primary-text tabular-nums xl:font-stat-lg">
        {value}
      </span>
      {badge}
    </div>
    <span className="font-label-sm text-secondary-text">{helper}</span>
  </Panel>
);

const RANK_TONE = [
  'bg-yellow text-on-yellow',
  'bg-lavender text-on-lavender',
  'bg-mint text-on-mint',
];

export const DashboardMode: React.FC<{
  snapshot: ArenaSnapshot;
  onOpenMode: (mode: ArenaMode) => void;
  onOpenChallenge: (challengeId: string) => void;
}> = ({ snapshot, onOpenMode, onOpenChallenge }) => {
  const rank = viewerRank(snapshot);
  const solved = solvedCount(snapshot);
  const typingCount = claimedTypingDays(snapshot);
  const bestWpm = bestTypingWpm(snapshot);
  const bestAccuracy = bestTypingAccuracy(snapshot);
  const topThree = topLeaderboardRows(snapshot, 3);
  const unlocked = snapshot.achievements.filter((achievement) => achievement.unlocked);
  const featured = CHALLENGE_CATALOG.find((challenge) => challenge.category === 'coding');
  const logicChallenge = CHALLENGE_CATALOG.find(
    (challenge): challenge is CodingChallengeDefinition => challenge.category === 'logic',
  );
  const featuredSolved = featured
    ? snapshot.solvedChallengeIds.includes(featured.id)
    : false;
  const categoryProgress = allCategoryProgress(snapshot.solvedChallengeIds);
  const viewerInitials = initialsForName(snapshot.viewer.name);

  const renderPreview = (mode: ArenaMode): React.ReactNode => {
    switch (mode) {
      case 'typing':
        return (
          <TypingPreview
            bestWpm={bestWpm}
            bestAccuracy={bestAccuracy}
            passage={TYPING_PASSAGES[0] ?? ''}
          />
        );
      case 'coding':
        return featured ? (
          <CodingPreview
            language={featured.language}
            difficulty={featured.difficulty}
            testCaseCount={featured.testCases.length}
            code={featured.starterCode}
          />
        ) : null;
      case 'logic':
        return logicChallenge?.options ? (
          <LogicPreview
            difficulty={logicChallenge.difficulty}
            prompt={logicChallenge.promptDetails}
            options={logicChallenge.options}
            totalPuzzles={categoryProgress.logic.total}
          />
        ) : null;
      case 'live':
        return (
          <LiveBattlePreview
            viewerName={snapshot.viewer.name}
            viewerInitials={viewerInitials}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <ArenaIntroBanner />

      <section aria-labelledby="arena-snapshot-heading" className="flex min-w-0 flex-col gap-3">
        <SectionHeading
          id="arena-snapshot-heading"
          title="Your arena snapshot"
          description="A local-first view of your XP, rank, solved challenges, and typing practice."
          action={<Pill tone="lavender">Local preview</Pill>}
        />

        <LocalPreviewNotice />

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <ArenaStatCard
            label="Total XP"
            value={snapshot.totalXp.toLocaleString()}
            badge={
              <Pill tone="mint" className="tabular-nums">
                +{snapshot.earnedXp} earned
              </Pill>
            }
            helper={`Baseline ${snapshot.baselineXp.toLocaleString()} + receipts`}
            icon="bolt"
            tone="lavender"
          />
          <ArenaStatCard
            label="Cohort rank"
            value={`#${rank}`}
            helper="Local preview standing"
            icon="military_tech"
            tone="pink"
          />
          <ArenaStatCard
            label="Challenges solved"
            value={solved}
            helper={`${CHALLENGE_CATALOG.length} in the local catalog`}
            icon="task_alt"
            tone="mint"
          />
          <ArenaStatCard
            label="Typing reward today"
            value={snapshot.typingRewardToday ? 'Claimed' : 'Available'}
            helper={`${typingCount} IST day${typingCount === 1 ? '' : 's'} earned · best ${bestWpm} WPM`}
            icon="local_fire_department"
            tone="yellow"
          />
        </div>
      </section>

      <section
        id="arena-modes"
        aria-labelledby="arena-modes-heading"
        className="flex scroll-mt-24 flex-col gap-3"
      >
        <SectionHeading
          id="arena-modes-heading"
          title="Choose your arena"
          description="Four focused ways to practice: Typing Sprint, Coding Challenges, Logical Reasoning, and Live Battle, which runs entirely in this browser with mock opponents."
          action={<Pill tone="lavender">4 playable modes</Pill>}
        />
        <div className="arena-mode-grid">
          {MODE_META.map((card) => {
            const progress = card.category ? categoryProgress[card.category] : null;
            const detailLine =
              card.mode === 'typing'
                ? `${typingCount} IST day${typingCount === 1 ? '' : 's'} earned · best ${bestWpm} WPM`
                : card.mode === 'live'
                  ? 'Deterministic mock opponents · 3–5 questions · 60–180s'
                  : null;
            return (
              <ArenaModeCard
                key={card.mode}
                card={{
                  ...card,
                  preview: renderPreview(card.mode),
                  progress,
                  difficultyRange: card.category
                    ? MODE_DIFFICULTY_RANGE[card.category] ?? null
                    : null,
                  detailLine,
                }}
                onOpenMode={onOpenMode}
              />
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-2">
        <Panel className="flex min-w-0 flex-col gap-3">
          <SectionHeading
            title="Recommended challenge"
            description="A hand-picked coding warm-up. The same challenge is featured on every visit."
          />
          <div className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
            {featured && (
              <div className="flex min-w-0 flex-col gap-2.5 rounded-xl bg-dark-card p-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Pill tone={featuredSolved ? 'mint' : 'lavender'}>
                    {featuredSolved ? 'Solved' : 'Recommended'}
                  </Pill>
                  <span className="font-label-sm text-white/70 tabular-nums">
                    +{featured.xp} XP once
                  </span>
                </div>
                <h3 className="break-words font-title-md text-white">{featured.title}</h3>
                <p className="break-words font-body-sm text-white/75">{featured.description}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <DifficultyBadge difficulty={featured.difficulty} />
                  <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 font-label-sm text-white">
                    {featured.duration}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 font-code text-[10px] uppercase tracking-[0.08em] text-white/80">
                    {featured.language}
                  </span>
                </div>
                <PrimaryButton
                  tone="mint"
                  className="mt-auto w-full"
                  onClick={() => onOpenChallenge(featured.id)}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {featuredSolved ? 'visibility' : 'play_arrow'}
                  </span>
                  {featuredSolved ? 'Review challenge' : 'Start challenge'}
                </PrimaryButton>
              </div>
            )}
          </div>
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3">
          <SectionHeading
            title="Achievements"
            description={`${unlocked.length} of ${snapshot.achievements.length} unlocked in this local demo.`}
          />
          <ProgressBar
            value={unlocked.length}
            max={snapshot.achievements.length}
            label={`Achievements unlocked: ${unlocked.length} of ${snapshot.achievements.length}`}
            tone="mint"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {snapshot.achievements.map((achievement) => (
              <div
                key={achievement.id}
                className={`flex min-w-0 items-center gap-3 rounded-xl p-3 ${
                  achievement.unlocked
                    ? 'bg-mint/70 text-on-mint'
                    : 'border border-dashed border-border bg-light-surface-subtle text-secondary-text'
                }`}
              >
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    achievement.unlocked ? 'bg-white text-on-mint' : 'bg-white text-secondary-text'
                  }`}
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {achievement.unlocked ? achievement.icon : 'lock'}
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="break-words font-title-md">
                    {achievement.title}
                    <span className="sr-only">
                      {achievement.unlocked ? ' (unlocked)' : ' (locked)'}
                    </span>
                  </p>
                  <p className="break-words font-label-sm opacity-80">
                    {achievement.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3 xl:col-span-2">
          <SectionHeading
            title="Top 3 leaderboard"
            description="Local preview data, refreshed from your derived XP."
            action={
              <button
                type="button"
                onClick={() => onOpenMode('leaderboard')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-body-sm text-primary-text transition-colors hover:bg-light-surface-subtle ${FOCUS_RING}`}
              >
                See all
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            }
          />
          {topThree.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-3 font-body-sm text-secondary-text">
              No leaderboard entries yet. Solve a challenge to appear here.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
              {topThree.map((row, index) => (
                <div
                  key={row.name}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-light-surface-subtle px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${RANK_TONE[index]}`}
                    >
                      #{row.rank}
                    </span>
                    <SmartImage
                      src={row.avatar}
                      alt=""
                      className="h-8 w-8 shrink-0 rounded-full border border-white object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate font-body-sm font-medium" title={row.name}>
                          {row.name}
                        </p>
                        {row.isMe && (
                          <span className="shrink-0 rounded-full bg-white px-1.5 py-0.5 font-label-sm text-secondary-text">
                            You
                          </span>
                        )}
                      </div>
                      <p className="truncate font-label-sm text-secondary-text">{row.batch}</p>
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-label-sm tabular-nums">
                    {row.xp.toLocaleString()} XP
                  </span>
                </div>
              ))}
            </div>
          )}
          {snapshot.typingEvidence.length > 0 && (
            <p className="font-label-sm text-secondary-text">
              Typing reward days are retained without a cap: one small record per earned IST date.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
};
