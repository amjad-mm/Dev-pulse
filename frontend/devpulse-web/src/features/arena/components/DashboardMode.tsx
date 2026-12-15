import React from 'react';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type { ArenaCategory, ArenaSnapshot } from '../types/arena';
import { CHALLENGE_CATALOG } from '../data/fixtures/challenges';
import { IMAGES } from '@/shared/data/seedData';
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
  SecondaryButton,
  type Tone,
} from './ui';
import {
  bestTypingWpm,
  claimedTypingDays,
  solvedCount,
  topLeaderboardRows,
  viewerRank,
} from '../store/arena-selectors';
import { allCategoryProgress } from '../lib/arena-progress';

const MODE_CARDS: Array<{
  mode: ArenaMode;
  title: string;
  description: string;
  icon: string;
  tone: Tone;
  meta: string;
  category?: ArenaCategory;
  image?: string;
}> = [
  {
    mode: 'typing',
    title: 'Normal English Typing Sprint',
    description: 'Timed and word-count sprints with a 20 XP daily reward.',
    icon: 'keyboard',
    tone: 'pink',
    meta: '9 sprint formats',
    image: IMAGES.cardTyping,
  },
  {
    mode: 'coding',
    title: 'Coding Challenges',
    description: 'Work through guided coding prompts and static checks.',
    icon: 'code',
    tone: 'lavender',
    meta: 'Guided coding prompts',
    category: 'coding',
    image: IMAGES.cardCoding,
  },
  {
    mode: 'debugging',
    title: 'Debugging Arena',
    description: 'Find root causes and explain the fix in your own words.',
    icon: 'bug_report',
    tone: 'yellow',
    meta: 'Root-cause drills',
    category: 'debugging',
    image: IMAGES.cardReact,
  },
  {
    mode: 'sql',
    title: 'SQL Blitz',
    description: 'Query a real in-browser Postgres sandbox, safely isolated.',
    icon: 'database',
    tone: 'mint',
    meta: 'Worker sandbox',
    category: 'sql',
    image: IMAGES.cardSql,
  },
  {
    mode: 'logic',
    title: 'Logical Reasoning',
    description: 'Short reasoning puzzles with a written justification.',
    icon: 'psychology',
    tone: 'soft-blue',
    meta: 'Explain the why',
    category: 'logic',
    image: IMAGES.cardSystem,
  },
  {
    mode: 'leaderboard',
    title: 'Leaderboard',
    description: 'See where your derived XP sits in the local cohort preview.',
    icon: 'leaderboard',
    tone: 'mint',
    meta: 'Local preview',
  },
  {
    mode: 'live',
    title: 'Live Battle',
    description: 'Real-time head-to-head duels. On the roadmap, not playable yet.',
    icon: 'swords',
    tone: 'neutral',
    meta: 'Roadmap',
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

const HERO_TONE_CLASS: Record<Tone, string> = {
  mint: 'bg-mint/50',
  'soft-blue': 'bg-soft-blue/50',
  pink: 'bg-pink/40',
  yellow: 'bg-yellow/50',
  lavender: 'bg-lavender/50',
  neutral: 'bg-light-surface-subtle',
};

const ManageIcon: React.FC<{ icon: string; tone: Tone; size?: 'sm' | 'lg' }> = ({
  icon,
  tone,
  size = 'sm',
}) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center ${
      size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-8 w-8 rounded-full'
    } ${ICON_TONE_CLASS[tone]}`}
    aria-hidden="true"
  >
    <span
      className={`material-symbols-outlined ${size === 'lg' ? 'text-[28px]' : 'text-[18px]'}`}
    >
      {icon}
    </span>
  </span>
);

export const DashboardMode: React.FC<{
  snapshot: ArenaSnapshot;
  onOpenMode: (mode: ArenaMode) => void;
  onOpenChallenge: (challengeId: string) => void;
}> = ({ snapshot, onOpenMode, onOpenChallenge }) => {
  const rank = viewerRank(snapshot);
  const solved = solvedCount(snapshot);
  const typingCount = claimedTypingDays(snapshot);
  const bestWpm = bestTypingWpm(snapshot);
  const topThree = topLeaderboardRows(snapshot, 3);
  const unlocked = snapshot.achievements.filter((achievement) => achievement.unlocked);
  const featured = CHALLENGE_CATALOG.find((challenge) => challenge.category === 'coding');
  const sqlChallenge = CHALLENGE_CATALOG.find((challenge) => challenge.category === 'sql');
  const featuredSolved = featured
    ? snapshot.solvedChallengeIds.includes(featured.id)
    : false;
  const categoryProgress = allCategoryProgress(snapshot.solvedChallengeIds);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-headline-lg text-primary-text">Arena overview</h1>
          <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
            Eight modes: the Dashboard overview, six playable modes, and Live Battle as a
            labelled roadmap card.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="lavender">Demo build</Pill>
          <Pill tone="mint">Local-first</Pill>
        </div>
      </div>

      <LocalPreviewNotice />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Panel className="flex min-w-0 flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <span className="font-body-sm text-secondary-text">Total XP</span>
            <ManageIcon icon="bolt" tone="lavender" />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-stat-lg-mobile text-primary-text tabular-nums xl:font-stat-lg">
              {snapshot.totalXp.toLocaleString()}
            </span>
            <Pill tone="mint" className="tabular-nums">
              +{snapshot.earnedXp} earned
            </Pill>
          </div>
          <span className="font-label-sm text-secondary-text">
            Baseline {snapshot.baselineXp.toLocaleString()} + receipts
          </span>
        </Panel>

        <Panel className="flex min-w-0 flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <span className="font-body-sm text-secondary-text">Cohort rank</span>
            <ManageIcon icon="military_tech" tone="pink" />
          </div>
          <span className="font-stat-lg-mobile text-primary-text tabular-nums xl:font-stat-lg">
            #{rank}
          </span>
          <span className="font-label-sm text-secondary-text">Local preview standing</span>
        </Panel>

        <Panel className="flex min-w-0 flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <span className="font-body-sm text-secondary-text">Challenges solved</span>
            <ManageIcon icon="task_alt" tone="mint" />
          </div>
          <span className="font-stat-lg-mobile text-primary-text tabular-nums xl:font-stat-lg">
            {solved}
          </span>
          <span className="font-label-sm text-secondary-text">
            {CHALLENGE_CATALOG.length} in the local catalog
          </span>
        </Panel>

        <Panel className="flex min-w-0 flex-col justify-between gap-2 bg-yellow/70">
          <div className="flex items-start justify-between gap-2">
            <span className="font-body-sm text-on-yellow">Typing reward today</span>
            <ManageIcon icon="local_fire_department" tone="yellow" />
          </div>
          <span className="font-stat-lg-mobile text-on-yellow xl:font-stat-lg">
            {snapshot.typingRewardToday ? 'Claimed' : 'Available'}
          </span>
          <span className="font-label-sm text-on-yellow/80">
            {typingCount} IST day{typingCount === 1 ? '' : 's'} earned • best {bestWpm} WPM
          </span>
        </Panel>
      </div>

      <section aria-labelledby="arena-modes-heading" className="flex flex-col gap-3">
        <SectionHeading
          id="arena-modes-heading"
          title="Arena modes"
          description="Every mode stays visible. Dashboard is the overview; Live Battle is the only non-playable card."
          action={<Pill tone="lavender">6 playable + 1 roadmap</Pill>}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {MODE_CARDS.map((card) => {
            const isRoadmap = card.mode === 'live';
            const progress = card.category ? categoryProgress[card.category] : null;
            return (
              <article
                key={card.mode}
                className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border shadow-xs ${
                  isRoadmap ? 'bg-light-surface-subtle' : 'bg-light-surface transition-shadow duration-200 hover:shadow-md'
                }`}
              >
                {card.image ? (
                  <SmartImage
                    src={card.image}
                    alt=""
                    className="h-24 w-full object-cover"
                    fallbackIcon={card.icon}
                  />
                ) : (
                  <div
                    className={`flex h-24 w-full items-center justify-center ${
                      isRoadmap ? 'border-b border-dashed border-border' : ''
                    } ${HERO_TONE_CLASS[card.tone]}`}
                  >
                    <ManageIcon icon={card.icon} tone={card.tone} size="lg" />
                  </div>
                )}
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Pill tone={card.tone}>{card.meta}</Pill>
                      {isRoadmap && <Pill tone="neutral">Not playable</Pill>}
                    </div>
                    <h3 className="break-words font-title-md text-primary-text">{card.title}</h3>
                    <p className="break-words font-body-sm text-secondary-text">
                      {card.description}
                    </p>
                    {progress && (
                      <div className="mt-1 flex flex-col gap-1.5">
                        <span className="font-label-sm text-secondary-text tabular-nums">
                          {progress.solved} of {progress.total} solved
                        </span>
                        <ProgressBar
                          value={progress.solved}
                          max={progress.total}
                          tone={card.tone === 'neutral' ? 'dark' : card.tone}
                          label={`${card.title}: ${progress.solved} of ${progress.total} solved`}
                        />
                      </div>
                    )}
                    {card.mode === 'typing' && (
                      <p className="mt-1 font-label-sm text-secondary-text">
                        {typingCount} IST day{typingCount === 1 ? '' : 's'} earned • best{' '}
                        {bestWpm} WPM
                      </p>
                    )}
                    {card.mode === 'leaderboard' && (
                      <p className="mt-1 font-label-sm text-secondary-text">
                        You are ranked #{rank} in the local preview.
                      </p>
                    )}
                    {card.mode === 'live' && (
                      <p className="mt-1 font-label-sm text-secondary-text">
                        Roadmap only — no matchmaking or XP in this demo.
                      </p>
                    )}
                  </div>
                  <PrimaryButton
                    disabled={isRoadmap}
                    onClick={() => onOpenMode(card.mode)}
                    className="w-full"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {isRoadmap ? 'lock' : card.icon}
                    </span>
                    {isRoadmap ? 'Roadmap' : 'Open mode'}
                  </PrimaryButton>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel className="flex min-w-0 flex-col gap-3 xl:col-span-1">
          <SectionHeading
            title="Recommended challenge"
            description="A hand-picked coding warm-up. The same challenge is featured on every visit."
          />
          {featured && (
            <div className="flex min-w-0 flex-col gap-2.5 rounded-xl bg-dark-card p-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Pill tone={featuredSolved ? 'mint' : 'lavender'}>
                  {featuredSolved ? 'Solved' : 'Recommended'}
                </Pill>
                <span className="font-label-sm text-white/80 tabular-nums">
                  +{featured.xp} XP once
                </span>
              </div>
              <h3 className="break-words font-title-md text-white">{featured.title}</h3>
              <p className="break-words font-body-sm text-white/85">{featured.description}</p>
              <div className="flex flex-wrap items-center gap-2">
                <DifficultyBadge difficulty={featured.difficulty} />
                <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 font-label-sm text-white">
                  {featured.duration}
                </span>
              </div>
              <PrimaryButton
                tone="mint"
                className="mt-1 w-full"
                onClick={() => onOpenChallenge(featured.id)}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {featuredSolved ? 'visibility' : 'play_arrow'}
                </span>
                {featuredSolved ? 'Review challenge' : 'Start challenge'}
              </PrimaryButton>
            </div>
          )}
          {sqlChallenge && (
            <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-light-surface-subtle p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Pill tone="mint">SQL Blitz</Pill>
                <span className="font-label-sm text-secondary-text tabular-nums">
                  +{sqlChallenge.xp} XP once
                </span>
              </div>
              <h3 className="break-words font-title-md text-primary-text">{sqlChallenge.title}</h3>
              <p className="break-words font-body-sm text-secondary-text">
                {sqlChallenge.description}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <DifficultyBadge difficulty={sqlChallenge.difficulty} />
                <Pill tone="neutral">{sqlChallenge.duration}</Pill>
              </div>
              <SecondaryButton
                className="mt-1 w-full"
                onClick={() => onOpenChallenge(sqlChallenge.id)}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  database
                </span>
                Open SQL challenge
              </SecondaryButton>
            </div>
          )}
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3">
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
            <div className="flex flex-col gap-2">
              {topThree.map((row, index) => (
                <div
                  key={row.name}
                  className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border/40 px-3 py-2.5 ${
                    ['bg-yellow text-on-yellow', 'bg-pink text-on-pink', 'bg-mint text-on-mint'][
                      index
                    ]
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/80 text-[12px] tabular-nums">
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
                          <span className="shrink-0 rounded-full bg-white/70 px-1.5 py-0.5 font-label-sm">
                            You
                          </span>
                        )}
                      </div>
                      <p className="truncate font-label-sm opacity-80">{row.batch}</p>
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
          <div className="flex flex-col gap-2">
            {snapshot.achievements.map((achievement) => (
              <div
                key={achievement.id}
                className={`flex min-w-0 items-center gap-3 rounded-xl p-3 ${
                  achievement.unlocked
                    ? 'bg-mint text-on-mint'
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
      </div>
    </div>
  );
};
