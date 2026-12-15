import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Code2,
  Database,
  Flame,
  MessageSquareText,
  Monitor,
  Server,
} from 'lucide-react';
import { QUESTION_CATEGORIES } from '../config/learningHubTaxonomy';
import type { LearningQuestion } from '../types';
import {
  getCategoryCounts,
  getLearningHubStats,
  getPopularThisWeek,
} from '../utils/discovery';
import { formatAnswerCount, getVoteActionLabel } from '../utils/format';
import { FOCUS_RING } from '../utils/focus';
import { getQuestionLocation } from '../utils/links';
import { RailSkeleton } from './Skeletons';

interface RightRailProps {
  loading: boolean;
  questions: LearningQuestion[];
  activeCategory: string;
  onToggleCategory: (categoryId: string) => void;
  onResetCategory: () => void;
  onViewPopular: () => void;
}

function getCategoryIcon(categoryId: string) {
  switch (categoryId) {
    case 'frontend':
      return Monitor;
    case 'backend':
      return Server;
    case 'database':
      return Database;
    case 'ai':
    default:
      return Code2;
  }
}

export function RightRail({
  loading,
  questions,
  activeCategory,
  onToggleCategory,
  onResetCategory,
  onViewPopular,
}: RightRailProps) {
  const stats = useMemo(() => getLearningHubStats(questions), [questions]);
  const popularQuestions = useMemo(
    () => getPopularThisWeek(questions),
    [questions],
  );
  const countById = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of getCategoryCounts(questions)) {
      map.set(entry.id, entry.count);
    }
    return map;
  }, [questions]);

  if (loading) {
    return (
      <aside aria-label="Learning Hub sidebar" className="min-w-0">
        <RailSkeleton />
      </aside>
    );
  }

  const solvedPercentage =
    stats.totalQuestions > 0
      ? Math.round((stats.solvedQuestions / stats.totalQuestions) * 100)
      : 0;

  return (
    <aside
      aria-label="Learning Hub sidebar"
      className="min-w-0 xl:sticky xl:top-2 xl:self-start"
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
        {/* Panel 1: Learning Hub Stats (Dark charcoal-to-violet gradient) */}
        <section
          aria-labelledby="lh-stats-heading"
          className="lh-stats-card relative overflow-hidden rounded-[18px] p-5 text-white shadow-[0_14px_30px_-16px_rgba(36,24,78,0.55)] md:col-span-2 xl:col-span-1"
        >
          {/* Decorative ascending sparkline */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 96"
            fill="none"
            className="pointer-events-none absolute -bottom-1 right-0 h-24 w-40 opacity-80"
          >
            <defs>
              <linearGradient
                id="lh-stat-line"
                x1="12"
                y1="78"
                x2="168"
                y2="18"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.15" />
                <stop offset="55%" stopColor="#8b5cf6" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <path
              d="M14 80C44 74 62 48 92 52C122 56 138 30 166 16"
              stroke="url(#lh-stat-line)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx="166" cy="16" r="4" fill="#c4b5fd" fillOpacity="0.95" />
            <circle cx="166" cy="16" r="8" fill="#8b5cf6" fillOpacity="0.3" />
          </svg>

          <div className="relative">
            <div className="flex items-center gap-2">
              <BarChart3
                className="h-4 w-4 text-[#c4b5fd]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <h2
                id="lh-stats-heading"
                className="font-display text-[14px] font-semibold tracking-[-0.01em] text-white/95"
              >
                Learning Hub Stats
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div>
                <p className="font-display text-[23px] font-bold leading-none tabular-nums text-white">
                  {stats.totalQuestions}
                </p>
                <p className="mt-1.5 text-[11.5px] font-medium text-white/70">
                  Questions
                </p>
              </div>
              <div>
                <p className="font-display text-[23px] font-bold leading-none tabular-nums text-white">
                  {stats.totalAnswers}
                </p>
                <p className="mt-1.5 text-[11.5px] font-medium text-white/70">
                  Answers
                </p>
              </div>
              <div>
                <p className="font-display text-[23px] font-bold leading-none tabular-nums text-white">
                  {solvedPercentage}%
                </p>
                <p className="mt-1.5 text-[11.5px] font-medium text-white/70">
                  Solved
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Panel 2: Question Categories */}
        <section
          aria-labelledby="lh-categories-heading"
          className="rounded-[18px] border border-[#e6e7f1] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(17,18,22,0.05)]"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h2
              id="lh-categories-heading"
              className="font-display text-[14.5px] font-bold tracking-[-0.01em] text-[#18191d]"
            >
              Question Categories
            </h2>
            <button
              type="button"
              onClick={onResetCategory}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold transition-colors ${FOCUS_RING} ${
                activeCategory !== 'all'
                  ? 'text-[#5b21b6] hover:bg-[#f4f1ff]'
                  : 'text-[#5b21b6] hover:bg-[#f4f1ff]'
              }`}
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-col gap-1">
            {QUESTION_CATEGORIES.map((category) => {
              const active = activeCategory === category.id;
              const Icon = getCategoryIcon(category.id);
              const count = countById.get(category.id) ?? 0;

              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleCategory(category.id)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left text-[13px] transition-all duration-150 ${FOCUS_RING} ${
                    active
                      ? 'border-[#d8cffb] bg-[#f4f1ff] font-semibold text-[#4b2697]'
                      : 'border-transparent text-[#242630] hover:bg-[#f6f6fb] hover:text-[#111216]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        active
                          ? 'bg-[#e5dfff] text-[#4b2697]'
                          : 'bg-[#f4f5fa] text-[#4c5061]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="truncate">{category.label}</span>
                  </span>

                  <span
                    className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-[11.5px] font-semibold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#5b21b6] text-white'
                        : 'bg-[#f1f2f8] text-[#3a3d4d]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Panel 3: Popular This Week */}
        <section
          aria-labelledby="lh-popular-week-heading"
          className="rounded-[18px] border border-[#e6e7f1] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(17,18,22,0.05)]"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h2
              id="lh-popular-week-heading"
              className="flex items-center gap-1.5 font-display text-[14.5px] font-bold tracking-[-0.01em] text-[#18191d]"
            >
              <Flame
                className="h-4 w-4 text-[#f97316]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span>Popular This Week</span>
            </h2>
            <button
              type="button"
              onClick={onViewPopular}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-[#5b21b6] transition-colors hover:bg-[#f4f1ff] ${FOCUS_RING}`}
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {popularQuestions.length > 0 ? (
            <ol className="mt-2.5 flex flex-col gap-1">
              {popularQuestions.map((question) => (
                <li key={question.id}>
                  <Link
                    to={getQuestionLocation(question.id)}
                    aria-label={`${getVoteActionLabel(
                      question.upvotes,
                      question.upvotedByMe,
                      question.title,
                    )}; ${formatAnswerCount(question.answers.length)}. Open question`}
                    className={`group flex items-start gap-2.5 rounded-xl px-1.5 py-2 transition-colors hover:bg-[#f7f6fd] ${FOCUS_RING}`}
                  >
                    {/* Compact vote column matching screenshot */}
                    <span
                      aria-hidden="true"
                      className="flex w-7 shrink-0 flex-col items-center justify-center pt-0.5 text-[#6e717d]"
                    >
                      <ArrowUp className="h-3 w-3" strokeWidth={2.2} />
                      <span className="text-[11.5px] font-bold leading-tight tabular-nums text-[#18191d]">
                        {question.upvotes}
                      </span>
                      <ArrowDown className="h-3 w-3 opacity-55" strokeWidth={2.2} />
                    </span>

                    {/* Soft lavender icon badge */}
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#efeafd] text-[#6d28d9] transition-colors group-hover:bg-[#e5dfff]"
                    >
                      <MessageSquareText className="h-4 w-4" strokeWidth={2} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block line-clamp-2 text-[12.5px] font-semibold leading-[1.35] text-[#18191d] group-hover:text-[#4b2697]">
                        {question.title}
                      </span>
                      <span className="mt-1 block text-[11.5px] tabular-nums text-[#6e717d]">
                        {formatAnswerCount(question.answers.length)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 rounded-xl bg-[#f7f7fb] px-3 py-3 text-[12px] leading-relaxed text-[#6e717d]">
              No questions posted in the last 7 days yet. Ask a question to start
              this week&apos;s highlights.
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}
