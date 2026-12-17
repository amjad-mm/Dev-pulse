import { useUserSettings } from '../context/SettingsContext';
import type {
  ArenaEditorLanguage,
  EditorFontSize,
  EditorTabSize,
  LearningDifficulty,
  XpGoal,
} from '../types';
import { GlidingSegmentedControl } from '../components/InteractivePrimitives';
import {
  SettingsField,
  SettingsToggle,
  settingsInputClass,
} from '../components/SettingsPrimitives';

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

const XP_OPTIONS: ReadonlyArray<{ value: XpGoal; label: string }> = [
  { value: 50, label: '50 XP' },
  { value: 100, label: '100 XP' },
  { value: 200, label: '200 XP' },
];

const DIFFICULTY_OPTIONS: ReadonlyArray<{
  value: LearningDifficulty;
  label: string;
}> = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const SAMPLE_CODE: Record<ArenaEditorLanguage, string> = {
  javascript: 'function greet(name) {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet("DevPulse"));',
  typescript: 'function greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet("DevPulse"));',
  python: 'def greet(name: str) -> str:\n    return f"Hello, {name}!"\n\nprint(greet("DevPulse"))',
  java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello, DevPulse!");\n  }\n}',
  sql: 'SELECT name, xp\nFROM members\nORDER BY xp DESC\nLIMIT 5;',
};

export function ArenaSection() {
  const { settings, updateSettings } = useUserSettings();
  const arena = settings.arena;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="dp-settings-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
            Code Editor
          </h2>
          <span className="rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--dp-text-secondary)]">
            {arena.defaultLanguage}
          </span>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
              className={`${settingsInputClass} dp-input`}
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </SettingsField>

          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-[var(--dp-text)]">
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
              stretch
              size="sm"
            />
          </div>

          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-[var(--dp-text)]">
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
              stretch
              size="sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <SettingsToggle
              id="settings-word-wrap"
              checked={arena.wordWrap}
              label="Word Wrap"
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
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  arena: { ...prev.arena, autoSaveDrafts: checked },
                }))
              }
            />
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-[color:var(--dp-obsidian-border)] bg-[#0F1013]">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wide text-[#9E988F]">
              Preview
            </span>
          </div>
          <pre
            data-testid="arena-code-preview"
            aria-label="Editor preview"
            className="overflow-auto p-3 font-mono leading-relaxed text-[#F7F4EF]"
            style={{
              fontSize: `${arena.editorFontSize}px`,
              tabSize: arena.tabSize,
              whiteSpace: arena.wordWrap ? 'pre-wrap' : 'pre',
              overflowX: arena.wordWrap ? 'hidden' : 'auto',
            }}
          >
            {SAMPLE_CODE[arena.defaultLanguage]}
          </pre>
        </div>
      </section>

      <div className="space-y-4">
        <section className="dp-settings-card p-5">
          <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
            Study Goals
          </h2>
          <div className="mt-3">
            <GlidingSegmentedControl
              ariaLabel="Daily study goal"
              options={XP_OPTIONS}
              value={arena.xpGoal}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  arena: { ...prev.arena, xpGoal: value },
                }))
              }
              stretch
            />
          </div>
        </section>

        <section className="dp-settings-card p-5">
          <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
            Difficulty
          </h2>
          <div className="mt-3">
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
            />
          </div>
        </section>
      </div>
    </div>
  );
}
