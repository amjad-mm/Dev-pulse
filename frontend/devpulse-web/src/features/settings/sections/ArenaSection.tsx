import { Code2, Flame, Sparkles } from 'lucide-react';
import { useUserSettings } from '../context/SettingsContext';
import type {
  ArenaEditorLanguage,
  EditorFontSize,
  EditorTabSize,
  LearningDifficulty,
  XpGoal,
} from '../types';
import {
  SegmentedControl,
  SettingsCard,
  SettingsDivider,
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
  { value: 50, title: 'Casual', blurb: 'Keep the streak alive with a light daily target.' },
  {
    value: 100,
    title: 'Steady',
    blurb: 'Balanced daily XP for consistent interview prep.',
    recommended: true,
  },
  { value: 200, title: 'Intensive', blurb: 'Sprint mode for placement season.' },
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
    <div id="settings-arena" className="space-y-4">
      <SettingsSectionHeading
        title="Arena"
        description="Editor defaults and the daily XP rhythm that fits your schedule."
      />

      <SettingsCard
        title="Editor defaults"
        description="Applied when you open a coding or SQL challenge."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SettingsField label="Default language" htmlFor="settings-arena-language">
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
                <p className="mb-1.5 text-[13px] font-semibold text-primary-text">
                  Font size
                </p>
                <SegmentedControl
                  ariaLabel="Editor font size"
                  options={FONT_OPTIONS}
                  value={arena.editorFontSize}
                  onChange={(value) =>
                    updateSettings((prev) => ({
                      ...prev,
                      arena: { ...prev.arena, editorFontSize: value },
                    }))
                  }
                />
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-semibold text-primary-text">
                  Indent
                </p>
                <SegmentedControl
                  ariaLabel="Editor tab size"
                  options={TAB_OPTIONS}
                  value={arena.tabSize}
                  onChange={(value) =>
                    updateSettings((prev) => ({
                      ...prev,
                      arena: { ...prev.arena, tabSize: value },
                    }))
                  }
                />
              </div>
            </div>
          </div>

          <SettingsDivider />

          <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            <SettingsToggle
              id="settings-word-wrap"
              checked={arena.wordWrap}
              label="Word wrap"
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
              label="Auto-save drafts"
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
            <div className="mb-1.5 flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
              <p className="text-xs font-medium text-secondary-text">Live preview</p>
            </div>
            <pre
              aria-label="Editor preview"
              className="overflow-auto rounded-xl border border-slate-800 bg-[#0f172a] p-4 font-mono leading-relaxed text-slate-100"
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
      </SettingsCard>

      <SettingsCard
        title="Daily XP Goal"
        description="Aim for a target you can keep — streaks reset at midnight IST."
        action={<Flame className="h-4 w-4 text-orange-500" aria-hidden="true" />}
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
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
                  'relative rounded-xl border p-3.5 text-left transition-colors',
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-border bg-light-surface text-primary-text hover:bg-light-surface-subtle',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{goal.title}</span>
                  {goal.recommended && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        active
                          ? 'bg-white/15 text-white'
                          : 'bg-emerald-50 text-emerald-700',
                      )}
                    >
                      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      Recommended
                    </span>
                  )}
                </div>
                <p
                  className={cn(
                    'mt-1 text-xs leading-relaxed',
                    active ? 'text-white/70' : 'text-secondary-text',
                  )}
                >
                  {goal.blurb}
                </p>
                <p className="mt-2 text-lg font-bold tabular-nums">
                  {goal.value} XP
                </p>
              </button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard title="Learning difficulty" description="Default filter on Learning Hub practice sets.">
        <SegmentedControl
          ariaLabel="Learning difficulty"
          options={DIFFICULTY_OPTIONS}
          value={arena.learningDifficulty}
          onChange={(value) =>
            updateSettings((prev) => ({
              ...prev,
              arena: { ...prev.arena, learningDifficulty: value },
            }))
          }
        />
        <p className="mt-3 text-xs text-secondary-text">
          Streaks reset daily at 12:00 AM IST.
        </p>
      </SettingsCard>
    </div>
  );
}
