import { Fragment, useMemo, useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { InteractiveBentoCard } from '@/features/settings/components/InteractivePrimitives';
import {
  ACTIVITY_DAYS,
  formatDayTooltip,
  heatLevelForDay,
  type DayCell,
} from '../lib/activity';

export interface LearningActivityCardProps {
  weeks: DayCell[][];
  activityXp: number;
  activeDays: number;
  streakDays: number;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** Optional header action, e.g. "Full profile" on the dashboard. */
  actionLabel?: string;
  onAction?: () => void;
  index?: number;
}

interface HeatTooltip {
  day: DayCell;
  left: number;
  top: number;
  below: boolean;
}

interface MonthSegment {
  key: string;
  label: string;
  start: number;
  span: number;
}

const ROW_INDICES = [0, 1, 2, 3, 4, 5, 6] as const;
const VISIBLE_DAY_LABELS: Record<number, string> = {
  0: 'Mon',
  2: 'Wed',
  4: 'Fri',
};

export function LearningActivityCard({
  weeks,
  activityXp,
  activeDays,
  streakDays,
  loading = false,
  error = false,
  onRetry,
  actionLabel,
  onAction,
  index = 0,
}: LearningActivityCardProps) {
  const heatmapRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<HeatTooltip | null>(null);

  const monthSegments = useMemo<MonthSegment[]>(() => {
    const segments: MonthSegment[] = [];
    weeks.forEach((week, index) => {
      const first = week[0];
      if (!first) return;
      const key = `${first.date.getFullYear()}-${first.date.getMonth()}`;
      const last = segments[segments.length - 1];
      if (last && last.key === key) {
        last.span += 1;
      } else {
        segments.push({
          key,
          label: first.date.toLocaleDateString('en-US', { month: 'short' }),
          start: index,
          span: 1,
        });
      }
    });
    return segments;
  }, [weeks]);

  const showTooltip = (day: DayCell, target: HTMLElement) => {
    const parent = heatmapRef.current;
    if (!parent) return;
    const parentRect = parent.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const margin = 104;
    const rawLeft = rect.left - parentRect.left + rect.width / 2;
    const left = Math.max(
      margin,
      Math.min(Math.max(margin, parentRect.width - margin), rawLeft),
    );
    const below = rect.top - parentRect.top < 48;
    const top = below
      ? rect.bottom - parentRect.top + 8
      : rect.top - parentRect.top - 8;
    setTooltip({ day, left, top, below });
  };

  return (
    <InteractiveBentoCard index={index} className="dp-analytics-card p-5 sm:p-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-primary-text">
              Learning Activity
            </h2>
            <p className="mt-0.5 text-[12.5px] text-secondary-text">
              {loading
                ? 'Loading your last 12 weeks…'
                : error
                  ? 'Activity could not be loaded right now.'
                  : 'Your awarded XP and activity from the last 12 weeks'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="dp-streak-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {streakDays}-Day Streak
            </span>
            <span className="dp-violet-soft-pill inline-flex items-center rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums">
              {activityXp.toLocaleString()} XP · 12 Weeks
            </span>
            {actionLabel && onAction && (
              <button
                type="button"
                onClick={onAction}
                className="inline-flex h-8 items-center rounded-full border border-border bg-light-surface px-3 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
              >
                {actionLabel}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-light-surface-subtle px-3.5 py-2.5">
            <span className="text-[12px] text-secondary-text">
              We couldn&apos;t load your activity history.
            </span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 shrink-0 items-center rounded-lg border border-border bg-light-surface px-3 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div ref={heatmapRef} className="relative">
          {tooltip && (
            <div
              role="tooltip"
              className="dp-heat-tooltip"
              style={{
                left: `${tooltip.left}px`,
                top: `${tooltip.top}px`,
                transform: tooltip.below
                  ? 'translate(-50%, 0)'
                  : 'translate(-50%, -100%)',
              }}
            >
              {formatDayTooltip(tooltip.day)}
            </div>
          )}

          <div className="dp-heatmap-grid mb-1.5" aria-hidden="true">
            <span className="dp-heatmap-day" />
            {monthSegments.map((segment) => (
              <div
                key={segment.key}
                className="dp-heatmap-month"
                style={{
                  gridColumn: `${segment.start + 2} / span ${segment.span}`,
                  gridRow: 1,
                }}
              >
                <span>{segment.label}</span>
                <span className="dp-heatmap-month-rule" />
              </div>
            ))}
          </div>

          <div
            className="dp-heatmap-grid"
            role="group"
            aria-label={`Learning activity heatmap: 12 weeks by 7 days, ${activeDays} active days out of ${ACTIVITY_DAYS}`}
          >
            {ROW_INDICES.map((rowIndex) => {
              const label = VISIBLE_DAY_LABELS[rowIndex];
              return (
                <Fragment key={rowIndex}>
                  <span className="dp-heatmap-day" aria-hidden="true">
                    {label ?? ''}
                  </span>
                  {weeks.map((week) => {
                    const day = week[rowIndex];
                    if (!day) {
                      return (
                        <span
                          key={`${rowIndex}-${week[0]?.key ?? 'empty'}`}
                          aria-hidden="true"
                        />
                      );
                    }
                    const level = heatLevelForDay(day);
                    if (day.future) {
                      return (
                        <span
                          key={day.key}
                          aria-hidden="true"
                          className="dp-heat-cell"
                          data-level="0"
                          data-future="true"
                        />
                      );
                    }
                    const description = formatDayTooltip(day);
                    return (
                      <button
                        key={day.key}
                        type="button"
                        className="dp-heat-cell"
                        data-level={level}
                        aria-label={description}
                        onMouseEnter={(event) =>
                          showTooltip(day, event.currentTarget)
                        }
                        onFocus={(event) =>
                          showTooltip(day, event.currentTarget)
                        }
                        onMouseLeave={() =>
                          setTooltip((previous) =>
                            previous?.day.key === day.key ? null : previous,
                          )
                        }
                        onBlur={() =>
                          setTooltip((previous) =>
                            previous?.day.key === day.key ? null : previous,
                          )
                        }
                        onClick={(event) =>
                          showTooltip(day, event.currentTarget)
                        }
                      />
                    );
                  })}
                </Fragment>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] text-secondary-text">
              12 weeks ago
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[11.5px] text-secondary-text">Less</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  className="dp-heat-legend"
                  data-level={level}
                  aria-hidden="true"
                />
              ))}
              <span className="text-[11.5px] text-secondary-text">More</span>
            </div>
          </div>
        </div>
      </div>
    </InteractiveBentoCard>
  );
}
