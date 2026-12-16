import React from 'react';
import { SmartImage } from '@/shared/components/SmartImage';
import type { ArenaLeaderboardRow } from '../types/arena';

/**
 * Static, mode-specific interface previews used inside the Arena dashboard
 * cards. These are decorative representations of each mode's real workspace,
 * so every preview is hidden from assistive technology. All values that could
 * be mistaken for live progress come from existing Arena data; illustrative
 * chrome (timers, cursors, window labels) is intentionally non-interactive.
 */

type PreviewDifficulty = 'Easy' | 'Medium' | 'Hard';

const KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const;

const HOME_KEYS = new Set(['a', 's', 'd', 'f', 'j', 'k', 'l']);

const TOKEN_PATTERN =
  /(\/\/[^\n]*|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`|\b[A-Za-z_$][\w$]*\b|\b\d+(?:\.\d+)?\b)/g;

const JS_KEYWORDS = new Set([
  'async',
  'await',
  'class',
  'const',
  'extends',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'let',
  'new',
  'of',
  'return',
  'type',
  'var',
  'while',
]);

function tokenKind(token: string): string | null {
  if (token.startsWith('//')) return 'comment';
  if (/^['"`]/.test(token)) return 'string';
  if (/^\d/.test(token)) return 'number';

  const lower = token.toLowerCase();
  if (lower === 'null' || lower === 'true' || lower === 'false' || lower === 'undefined') {
    return 'constant';
  }
  return JS_KEYWORDS.has(lower) ? 'keyword' : null;
}

function renderCode(line: string): React.ReactNode {
  const parts = line.split(TOKEN_PATTERN);
  return parts.map((part, index) => {
    if (!part) return null;
    const kind = tokenKind(part);
    if (!kind) return <React.Fragment key={index}>{part}</React.Fragment>;
    return (
      <span key={`${kind}-${index}`} className={`arena-code-token arena-code-token--${kind}`}>
        {part}
      </span>
    );
  });
}

const PreviewStage: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div aria-hidden="true" className={`arena-preview-stage ${className}`}>
    <div className="arena-preview-zoom">{children}</div>
  </div>
);

const PreviewWindow: React.FC<{
  title: string;
  icon: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dark?: boolean;
  className?: string;
}> = ({ title, icon, meta, children, footer, dark = false, className = '' }) => (
  <div
    className={`arena-window ${dark ? 'arena-window--dark' : ''} ${className}`}
  >
    <div className={`arena-window__bar ${dark ? 'arena-window__bar--dark' : ''}`}>
      <span className="arena-window__file">
        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
          {icon}
        </span>
        <span className="truncate">{title}</span>
      </span>
      {meta}
    </div>
    {children}
    {footer && (
      <div className={`arena-window__footer ${dark ? 'arena-window__footer--dark' : ''}`}>
        {footer}
      </div>
    )}
  </div>
);

const CodeLine: React.FC<{
  lineNumber: number;
  code: string;
}> = ({ lineNumber, code }) => (
  <div className="arena-code-line">
    <span className="arena-code-line__number" aria-hidden="true">
      {lineNumber}
    </span>
    <code className="arena-code-line__code">
      {code ? renderCode(code) : '\u00A0'}
    </code>
  </div>
);

const MetaChip: React.FC<{
  children: React.ReactNode;
  tone?: 'soft' | 'dark' | 'accent';
  className?: string;
}> = ({ children, tone = 'soft', className = '' }) => (
  <span className={`arena-chip arena-chip--${tone} ${className}`}>{children}</span>
);

export const TypingPreview: React.FC<{
  bestWpm: number;
  bestAccuracy: number;
  passage: string;
}> = ({ bestWpm, bestAccuracy, passage }) => {
  const excerptSource = passage.slice(0, 88);
  const lastSpace = excerptSource.lastIndexOf(' ');
  const excerpt =
    lastSpace > 30 ? `${excerptSource.slice(0, lastSpace)}…` : excerptSource;
  let caretIndex = 30;
  while (caretIndex < excerpt.length - 1 && excerpt.charAt(caretIndex) === ' ') {
    caretIndex += 1;
  }
  const typed = excerpt.slice(0, caretIndex);
  const current = excerpt.charAt(caretIndex) || ' ';
  const rest = excerpt.slice(caretIndex + 1);

  return (
    <PreviewStage>
      <PreviewWindow
        title="sprint.txt"
        icon="keyboard"
        meta={<MetaChip tone="accent">60s sprint</MetaChip>}
      >
        <div className="px-3 pb-3 pt-2.5">
          <p className="font-code text-[10px] leading-[1.55] text-secondary-text">
            <span className="text-primary-text">{typed}</span>
            <span className="arena-typing-current">{current}</span>
            <span>{rest}</span>
          </p>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <div className="arena-metric">
              <span className="arena-metric__label">WPM</span>
              <span className="arena-metric__value tabular-nums">
                {bestWpm > 0 ? bestWpm : '—'}
              </span>
            </div>
            <div className="arena-metric">
              <span className="arena-metric__label">Accuracy</span>
              <span className="arena-metric__value tabular-nums">
                {bestAccuracy > 0 ? `${Math.round(bestAccuracy)}%` : '—'}
              </span>
            </div>
          </div>

          <div className="arena-keyboard">
            {KEYBOARD_ROWS.map((row, rowIndex) => (
              <div key={rowIndex} className="arena-keyboard__row">
                {row.map((key) => (
                  <span
                    key={key}
                    className={`arena-key ${HOME_KEYS.has(key) ? 'arena-key--active' : ''}`}
                  >
                    {key}
                  </span>
                ))}
              </div>
            ))}
            <div className="arena-keyboard__row">
              <span className="arena-key arena-key--space">space</span>
            </div>
          </div>

          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-border">
            <div className="h-full w-[62%] rounded-full bg-[var(--arena-accent)]" />
          </div>
        </div>
      </PreviewWindow>
    </PreviewStage>
  );
};

export const CodingPreview: React.FC<{
  language: string;
  difficulty: PreviewDifficulty;
  testCaseCount: number;
  code: string;
}> = ({ language, difficulty, testCaseCount, code }) => {
  const lines = code.split('\n').slice(0, 6);
  const extension = language === 'typescript' ? 'ts' : language === 'javascript' ? 'js' : 'txt';
  const languageLabel =
    language === 'typescript' ? 'TypeScript' : language === 'javascript' ? 'JavaScript' : language;

  return (
    <PreviewStage>
      <PreviewWindow
        title={`solution.${extension}`}
        icon="code"
        dark
        meta={<MetaChip tone="dark">{languageLabel}</MetaChip>}
        footer={
          <>
            <div className="flex min-w-0 items-center gap-1.5">
              <MetaChip tone="dark">{difficulty}</MetaChip>
              <span className="arena-window__footnote">
                {testCaseCount} test case{testCaseCount === 1 ? '' : 's'}
              </span>
            </div>
            <span className="arena-run">
              <span className="material-symbols-outlined text-[10px]" aria-hidden="true">
                fact_check
              </span>
              Run checks
            </span>
          </>
        }
      >
        <div className="arena-editor">
          {lines.map((line, index) => (
            <CodeLine key={index} lineNumber={index + 1} code={line} />
          ))}
        </div>
      </PreviewWindow>
    </PreviewStage>
  );
};

export const LogicPreview: React.FC<{
  difficulty: PreviewDifficulty;
  prompt: string;
  options: Array<{ id: string; label: string }>;
  totalPuzzles: number;
}> = ({ difficulty, prompt, options, totalPuzzles }) => (
  <PreviewStage>
    <PreviewWindow
      title="reasoning"
      icon="psychology"
      meta={<MetaChip tone="accent">{difficulty}</MetaChip>}
    >
      <div className="px-3 pb-3 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-label-sm font-semibold text-primary-text">Pick the next value</span>
          <span className="shrink-0 font-code text-[8.5px] text-secondary-text tabular-nums">
            {totalPuzzles} puzzles
          </span>
        </div>
        <p className="mt-1 line-clamp-2 text-[10px] leading-[1.5] text-secondary-text">{prompt}</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {options.slice(0, 4).map((option, index) => (
            <div key={option.id} className="arena-option">
              <span className="arena-option__key">{String.fromCharCode(65 + index)}</span>
              <span className="min-w-0 truncate">{option.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
          <span className="font-label-sm text-secondary-text">Choose one</span>
          <span className="inline-flex items-center gap-1 font-label-sm font-medium text-[var(--arena-accent)]">
            Explain your reasoning
            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
              edit_note
            </span>
          </span>
        </div>
      </div>
    </PreviewWindow>
  </PreviewStage>
);

export const LeaderboardPreview: React.FC<{
  rows: ArenaLeaderboardRow[];
  viewerRank: number;
  viewerName: string;
  viewerAvatar: string;
}> = ({ rows, viewerRank, viewerName, viewerAvatar }) => (
  <PreviewStage>
    <PreviewWindow
      title="cohort.rank"
      icon="leaderboard"
      meta={<MetaChip tone="accent">Local preview</MetaChip>}
    >
      <div className="px-2.5 pb-2.5 pt-2">
        {rows.length === 0 ? (
          <p className="rounded-lg bg-light-surface-subtle px-2.5 py-4 text-center font-label-sm text-secondary-text">
            No standings yet
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {rows.map((row) => (
              <div
                key={`${row.rank}-${row.name}`}
                className={`arena-rank-row ${row.isMe ? 'arena-rank-row--me' : ''}`}
              >
                <span className={`arena-rank-badge arena-rank-badge--${row.rank}`}>
                  {row.rank}
                </span>
                <SmartImage
                  src={row.avatar}
                  alt=""
                  className="h-5 w-5 shrink-0 rounded-full border border-white object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-primary-text">
                  {row.name}
                </span>
                {row.isMe && (
                  <span className="shrink-0 rounded-full bg-lavender px-1.5 py-0.5 text-[8px] font-semibold text-on-lavender">
                    You
                  </span>
                )}
                <span className="shrink-0 font-code text-[8.5px] text-secondary-text tabular-nums">
                  {row.xp.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-light-surface-subtle px-2 py-1.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <SmartImage
              src={viewerAvatar}
              alt=""
              className="h-5 w-5 shrink-0 rounded-full border border-white object-cover"
            />
            <span className="truncate text-[9.5px] font-medium text-primary-text" title={viewerName}>
              You · #{viewerRank}
            </span>
          </span>
          <span className="shrink-0 font-label-sm text-[8.5px] text-secondary-text">
            Cohort standing
          </span>
        </div>
      </div>
    </PreviewWindow>
  </PreviewStage>
);

const Duelist: React.FC<{
  initials: string;
  name: string;
  label: string;
  mock?: boolean;
}> = ({ initials, name, label, mock = false }) => (
  <div className="arena-duelist">
    <span className={`arena-duelist__avatar ${mock ? 'arena-duelist__avatar--mock' : ''}`}>
      {mock ? (
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          smart_toy
        </span>
      ) : (
        initials
      )}
    </span>
    <p className="w-full truncate text-[10px] font-semibold text-white" title={name}>
      {name}
    </p>
    <p className="w-full truncate text-[8.5px] text-white/50">{label}</p>
    <span className="arena-duelist__status">
      <span className="arena-duelist__status-dot" aria-hidden="true" />
      Ready
    </span>
  </div>
);

export const LiveBattlePreview: React.FC<{
  viewerName: string;
  viewerInitials: string;
}> = ({ viewerName, viewerInitials }) => (
  <div aria-hidden="true" className="arena-preview-zoom">
    <div className="arena-live-preview">
      <div className="arena-live-preview__bar">
        <span className="inline-flex items-center gap-1.5 font-label-sm font-semibold text-white">
          <span className="arena-live-dot" aria-hidden="true" />
          Live Battle
        </span>
        <span className="arena-chip arena-chip--dark">Local room</span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-3">
        <Duelist initials={viewerInitials} name={viewerName} label="You" />
        <div className="arena-vs">VS</div>
        <Duelist initials="AI" name="Mock opponent" label="Simulated" mock />
      </div>

      <div className="border-t border-white/10 px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-[8.5px] text-white/55">
          <span>Ready check</span>
          <span className="font-code tabular-nums">3 questions · 90s</span>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <span className="arena-ready-row">
            <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
              check_circle
            </span>
            You
          </span>
          <span className="arena-ready-row">
            <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
              check_circle
            </span>
            Mock
          </span>
        </div>
      </div>

      <div className="border-t border-white/10 px-3 py-2 text-[8.5px] leading-[1.4] text-white/50">
        Local simulation only · no XP or leaderboard changes
      </div>
    </div>
  </div>
);
