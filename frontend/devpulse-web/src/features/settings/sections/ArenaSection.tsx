import { Check } from 'lucide-react';
import { useUserSettings } from '../context/SettingsContext';
import type {
  ArenaEditorLanguage,
  EditorFontSize,
  EditorTabSize,
  LearningDifficulty,
  XpGoal,
} from '../types';
import {
  GlidingSegmentedControl,
  InteractiveBentoCard,
} from '../components/InteractivePrimitives';
import {
  SettingsField,
  SettingsSectionHeading,
  SettingsToggle,
  settingsInputClass,
} from '../components/SettingsPrimitives';
import { cn } from '@/utils/cn';

const LANGUAGE_OPTIONS: ReadonlyArray<{
  value: ArenaEditorLanguage;
  label: string;
}> = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'sql', label: 'SQL' },
];

const FONT_OPTIONS: ReadonlyArray<{ value: EditorFontSize; label: string }> = [
  { value: 13, label: '13 px' },
  { value: 14, label: '14 px' },
  { value: 16, label: '16 px' },
];

const TAB_OPTIONS: ReadonlyArray<{ value: EditorTabSize; label: string }> = [
  { value: 2, label: '2 spaces' },
  { value: 4, label: '4 spaces' },
];

const DIFFICULTY_OPTIONS: ReadonlyArray<{
  value: LearningDifficulty;
  label: string;
}> = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const XP_GOALS: ReadonlyArray<{
  value: XpGoal;
  title: string;
  blurb: string;
  recommended?: boolean;
}> = [
  {
    value: 50,
    title: 'Casual',
    blurb: 'Keep the streak alive with a light daily target.',
  },
  {
    value: 100,
    title: 'Steady',
    blurb: 'Balanced daily XP for consistent interview prep.',
    recommended: true,
  },
  {
    value: 200,
    title: 'Intensive',
    blurb: 'Sprint mode for placement season.',
  },
];

const SAMPLE_CODE: Record<ArenaEditorLanguage, string[]> = {
  javascript: [
    'function greet(name) {',
    '  const parts = name.split(" ");',
    '  const skills = ["React", "Node.js"];',
    '  return `Hello, ${parts[0]}!`;',
    '}',
    '',
    'console.log(greet("DevPulse Learner"));',
  ],
  typescript: [
    'type Role = "student" | "mentor";',
    '',
    'function greet(name: string, role: Role) {',
    '  const skills: string[] = ["React", "TypeScript"];',
    '  return `${name} — ${role} (${skills.length} skills)`;',
    '}',
    '',
    'console.log(greet("DevPulse", "student"));',
  ],
  python: [
    'def greet(name: str) -> dict:',
    '    skills = ["Python", "PostgreSQL"]',
    '    return {"name": name, "skills": skills}',
    '',
    '',
    'print(greet("DevPulse"))',
  ],
  java: [
    'public class Profile {',
    '  public static void main(String[] args) {',
    '    String name = "DevPulse";',
    '    int streak = 12;',
    '    System.out.println(name + " · " + streak);',
    '  }',
    '}',
  ],
  sql: [
    'SELECT c.name, COUNT(j.id) AS open_roles',
    'FROM companies c',
    'JOIN jobs j ON j.company_id = c.id',
    "WHERE j.status = 'active'",
    'GROUP BY c.name',
    'ORDER BY open_roles DESC;',
  ],
};

function applyIndent(lines: string[], tabSize: EditorTabSize): string {
  return lines
    .map((line) =>
      line.replace(/^(?: {2})+/, (match) =>
        ' '.repeat((match.length / 2) * tabSize),
      ),
    )
    .join('\n');
}

export function ArenaSection() {
  const { settings, updateSettings } = useUserSettings();
  const arena = settings.arena;

  const previewCode = applyIndent(SAMPLE_CODE[arena.defaultLanguage], arena.tabSize);

  return (
    <div className="space-y-4">
      <SettingsSectionHeading
        title="Arena"
        description="Editor defaults and the daily XP rhythm that fits your schedule."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Editor defaults */}
        <InteractiveBentoCard index={0} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-primary-text">
                Editor Defaults
              </h3>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
                Saved to your account and read by Arena and Learning Hub.
              </p>
            </div>
            <span className="rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary-text">
              {arena.defaultLanguage}
            </span>
          </div>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SettingsField label="Language" htmlFor="settings-arena-language">
                <select
                  id="settings-arena-language"
                  name="defaultLanguage"
                  value={arena.defaultLanguage}
                  onChange={(event) =>
                    updateSettings((prev) => ({
                      ...prev,
                      arena: {
                        ...prev.arena,
                        defaultLanguage: event.target.value as ArenaEditorLanguage,
                      },
                    }))
                  }
                  className={settingsInputClass}
                >
                  {LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </SettingsField>

              <div className="space-y-3">
                <div>
                  <p className="mb-1.5 text-[13.5px] font-semibold text-primary-text">
                    Font Size
                  </p>
                  <GlidingSegmentedControl
                    ariaLabel="Editor font size"
                    options={FONT_OPTIONS}
                    value={arena.editorFontSize}
                    onChange={(value) =>
                      updateSettings((prev) => ({
                        ...prev,
                        arena: { ...prev.arena, editorFontSize: value },
                      }))
                    }
                    size="sm"
                  />
                </div>
                <div>
                  <p className="mb-1.5 text-[13.5px] font-semibold text-primary-text">
                    Indentation
                  </p>
                  <GlidingSegmentedControl
                    ariaLabel="Editor indentation"
                    options={TAB_OPTIONS}
                    value={arena.tabSize}
                    onChange={(value) =>
                      updateSettings((prev) => ({
                        ...prev,
                        arena: { ...prev.arena, tabSize: value },
                      }))
                    }
                    size="sm"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 border-t border-border sm:grid-cols-2">
              <SettingsToggle
                id="settings-word-wrap"
                checked={arena.wordWrap}
                label="Word Wrap"
                description="Long lines wrap inside the editor instead of scrolling."
                onChange={(checked) =>
                  updateSettings((prev) => ({
                    ...prev,
                    arena: { ...prev.arena, wordWrap: checked },
                  }))
                }
              />
              <SettingsToggle
                id="settings-autosave"
                checked={arena.autoSaveDrafts}
                label="Auto-save"
                description="Keep challenge drafts on this device between sessions."
                onChange={(checked) =>
                  updateSettings((prev) => ({
                    ...prev,
                    arena: { ...prev.arena, autoSaveDrafts: checked },
                  }))
                }
              />
            </div>

            <div>
              <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-secondary-text">
                Live Preview
              </p>
              <div className="overflow-hidden rounded-xl border border-border bg-light-surface-subtle">
                <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2">
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2 w-2 rounded-full bg-border" />
                    <span className="h-2 w-2 rounded-full bg-border" />
                    <span className="h-2 w-2 rounded-full bg-border" />
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-wide text-secondary-text">
                    {arena.defaultLanguage} · {arena.editorFontSize}px ·{' '}
                    {arena.tabSize} spaces
                  </span>
                </div>
                <pre
                  data-testid="arena-code-preview"
                  aria-label="Editor preview"
                  className="overflow-auto bg-transparent p-4 font-mono leading-relaxed text-primary-text"
                  style={{
                    fontSize: `${arena.editorFontSize}px`,
                    tabSize: arena.tabSize,
                    whiteSpace: arena.wordWrap ? 'pre-wrap' : 'pre',
                    overflowX: arena.wordWrap ? 'hidden' : 'auto',
                  }}
                >
                  {previewCode}
                </pre>
              </div>
            </div>
          </div>
        </InteractiveBentoCard>

        <div className="space-y-4">
          {/* Daily XP goal */}
          <InteractiveBentoCard index={1} className="p-5">
            <h3 className="text-[15px] font-semibold text-primary-text">
              Daily XP Goal
            </h3>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
              Pick a target you can keep. Streaks reset at midnight IST.
            </p>

            <div className="mt-3.5 space-y-2">
              {XP_GOALS.map((goal) => {
                const active = arena.xpGoal === goal.value;
                return (
                  <button
                    key={goal.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateSettings((prev) => ({
                        ...prev,
                        arena: { ...prev.arena, xpGoal: goal.value },
                      }))
                    }
                    className={cn(
                      'relative w-full rounded-xl border p-3 text-left transition-colors duration-150 active:scale-[0.985]',
                      active
                        ? 'border-primary-text bg-light-surface-subtle text-primary-text'
                        : 'border-border bg-light-surface text-primary-text hover:border-primary-text/25',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold">
                        {goal.title}
                      </span>
                      {goal.recommended && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                            active
                              ? 'bg-accent text-accent-contrast'
                              : 'border border-border bg-light-surface text-secondary-text',
                          )}
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Recommended
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-end justify-between gap-2">
                      <p className="text-[12px] leading-relaxed text-secondary-text">
                        {goal.blurb}
                      </p>
                      <p className="shrink-0 text-[15px] font-semibold tabular-nums">
                        {goal.value} XP
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </InteractiveBentoCard>

          {/* Learning difficulty */}
          <InteractiveBentoCard index={2} className="p-5">
            <h3 className="text-[15px] font-semibold text-primary-text">
              Learning Difficulty
            </h3>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
              Default filter on Learning Hub practice sets.
            </p>
            <div className="mt-3.5">
              <GlidingSegmentedControl
                ariaLabel="Learning difficulty"
                options={DIFFICULTY_OPTIONS}
                value={arena.learningDifficulty}
                onChange={(value) =>
                  updateSettings((prev) => ({
                    ...prev,
                    arena: { ...prev.arena, learningDifficulty: value },
                  }))
                }
                stretch
                size="sm"
              />
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-secondary-text">
              Streaks reset daily at 12:00 AM IST.
            </p>
          </InteractiveBentoCard>
        </div>
      </div>
    </div>
  );
}
