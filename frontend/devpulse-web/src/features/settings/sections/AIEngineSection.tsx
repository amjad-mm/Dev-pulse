import { useState } from 'react';
import { Check, Eye, EyeOff, KeyRound } from 'lucide-react';
import HoverNeonAIButton from '@/components/ui/HoverNeonAIButton';
import { getSupabaseBrowserClient } from '@/features/job-map/lib/supabase-client';
import { cn } from '@/utils/cn';
import {
  AI_PROVIDER_OPTIONS,
  getAiProviderDefaultModel,
  getAiProviderLabel,
  normalizeAiProvider,
  readAiKey,
  readAiSettings,
  writeAiKey,
  writeAiSettings,
  type AiEngineMode,
  type AiEngineProvider,
  type AiEngineSettings,
} from '../lib/settings-service';
import { useOptionalUserSettings } from '../context/SettingsContext';
import { settingsInputClass } from '../components/SettingsPrimitives';

type VerifyState = 'idle' | 'testing' | 'verified' | 'error';

const VERIFY_FAILED_FALLBACK = 'That key could not be verified.';

/** Pulls a readable message out of a Supabase Functions invoke error/response. */
async function extractInvokeMessage(error: unknown): Promise<string> {
  if (!error) return '';
  if (typeof error === 'string') return error.trim();
  if (typeof error !== 'object') return '';
  const record = error as {
    name?: unknown;
    message?: unknown;
    context?: unknown;
  };

  const context = record.context;
  if (context && typeof context === 'object' && 'text' in context) {
    try {
      const response = context as Response;
      const raw = await response.clone().text();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as {
            error?: unknown;
            message?: unknown;
          };
          if (
            typeof parsed.error === 'string' &&
            parsed.error.trim().length > 0
          ) {
            return parsed.error.trim();
          }
          if (
            typeof parsed.message === 'string' &&
            parsed.message.trim().length > 0
          ) {
            return parsed.message.trim();
          }
        } catch {
          return raw.slice(0, 300).trim();
        }
      }
    } catch {
      // Fall through to the SDK error message.
    }
  }

  if (record.name === 'FunctionsFetchError') {
    return 'Could not reach the verification service. Check your connection and try again.';
  }
  if (typeof record.message === 'string' && record.message.trim().length > 0) {
    return record.message.trim();
  }
  return '';
}

export function AIEngineSection() {
  const settingsContext = useOptionalUserSettings();
  const [initialSettings] = useState(() => readAiSettings());
  const [mode, setMode] = useState<AiEngineMode>(initialSettings.mode);
  const [provider, setProvider] = useState<AiEngineProvider>(
    initialSettings.provider,
  );
  const [key, setKey] = useState(() => readAiKey(initialSettings.provider));
  const [showKey, setShowKey] = useState(false);
  const [verifyState, setVerifyState] = useState<VerifyState>('idle');
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);

  const syncAiToSettingsContext = (patch: Partial<AiEngineSettings>) => {
    settingsContext?.updateSettings((prev) => ({
      ...prev,
      ai: { ...prev.ai, ...patch },
    }));
  };

  const chooseMode = (next: AiEngineMode) => {
    setMode(next);
    writeAiSettings({ mode: next });
    syncAiToSettingsContext({ mode: next });
  };

  const chooseProvider = (next: AiEngineProvider) => {
    const normalized = normalizeAiProvider(next, provider);
    setProvider(normalized);
    writeAiSettings({ provider: normalized });
    syncAiToSettingsContext({ provider: normalized });
    setKey(readAiKey(normalized));
    setShowKey(false);
    setVerifyState('idle');
    setVerifyMessage(null);
  };

  const handleKeyChange = (value: string) => {
    setKey(value);
    if (verifyState !== 'idle') {
      setVerifyState('idle');
      setVerifyMessage(null);
    }
  };

  const handleTest = async () => {
    if (verifyState === 'testing') return;
    const trimmedKey = key.trim();
    if (!trimmedKey) {
      setVerifyState('error');
      setVerifyMessage('Paste your API key first.');
      return;
    }

    setVerifyState('testing');
    setVerifyMessage(null);
    writeAiKey(provider, trimmedKey);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setVerifyState('error');
      setVerifyMessage(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to verify keys.',
      );
      return;
    }

    try {
      const { data, error } = await client.functions.invoke(
        'ai-byok-proxy',
        {
          body: {
            provider,
            apiKey: trimmedKey,
            mode: 'verify',
          },
        },
      );

      if (error) {
        const message = await extractInvokeMessage(error);
        setVerifyState('error');
        setVerifyMessage(message || VERIFY_FAILED_FALLBACK);
        return;
      }

      const payload = data as {
        ok?: unknown;
        error?: unknown;
        model?: unknown;
      } | null;

      if (payload && payload.ok === true) {
        setVerifyState('verified');
        const model =
          typeof payload.model === 'string' && payload.model.trim()
            ? ` · ${payload.model.trim()}`
            : '';
        setVerifyMessage(`Active · Key verified${model}`);
        return;
      }

      const serverError =
        typeof payload?.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : '';
      setVerifyState('error');
      setVerifyMessage(serverError || VERIFY_FAILED_FALLBACK);
    } catch (err) {
      const message = await extractInvokeMessage(err);
      setVerifyState('error');
      setVerifyMessage(message || VERIFY_FAILED_FALLBACK);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[18px] font-bold tracking-tight text-[var(--dp-text)]">
          AI Engine
        </h2>
        <p className="mt-0.5 text-[12px] text-[var(--dp-text-secondary)]">
          Choose the AI that powers your workspace.
        </p>
      </div>

      <section className="dp-settings-card p-5">
        <h3 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Active AI Provider
        </h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={mode === 'builtin'}
            onClick={() => chooseMode('builtin')}
            className={cn(
              'flex h-11 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold transition-colors duration-150 active:scale-[0.985]',
              mode === 'builtin'
                ? 'dp-btn-primary'
                : 'border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[var(--dp-text)] hover:border-[color:var(--dp-accent-border)]',
            )}
          >
            DevPulse Built-in AI (Free)
          </button>

          <HoverNeonAIButton
            size="md"
            fullWidth
            aria-pressed={mode === 'byok'}
            onClick={() => chooseMode('byok')}
            className="dp-ai-provider-choice h-11"
          >
            {mode === 'byok' && (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Use My API Key
          </HoverNeonAIButton>
        </div>
        <p className="mt-2 text-[11px] text-[var(--dp-text-secondary)]">
          {mode === 'builtin'
            ? 'Built-in AI is active. Free daily caps apply.'
            : 'Your personal key is active. Requests route through your selected provider and the key stays in this browser.'}
        </p>
      </section>

      <section className="dp-settings-card p-5">
        <h3 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Your Personal API Key
        </h3>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-ai-provider"
              className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
            >
              Provider
            </label>
            <select
              id="settings-ai-provider"
              name="aiProvider"
              value={provider}
              onChange={(event) =>
                chooseProvider(
                  event.target.value as AiEngineProvider,
                )
              }
              className={cn(settingsInputClass, 'dp-input')}
            >
              {AI_PROVIDER_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[var(--dp-text-secondary)]">
              Default model: {getAiProviderDefaultModel(provider)}
            </p>
          </div>

          <div>
            <label
              htmlFor="settings-ai-key"
              className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
            >
              API Key
            </label>
            <div className="relative">
              <KeyRound
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--dp-text-secondary)]"
                aria-hidden="true"
              />
              <input
                id="settings-ai-key"
                name="aiApiKey"
                type={showKey ? 'text' : 'password'}
                value={key}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => handleKeyChange(event.target.value)}
                onBlur={() => writeAiKey(provider, key)}
                placeholder={`Paste your ${getAiProviderLabel(provider)} key`}
                className={cn(settingsInputClass, 'dp-input pl-9 pr-10')}
              />
              <button
                type="button"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                aria-pressed={showKey}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]"
              >
                {showKey ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <HoverNeonAIButton
            size="sm"
            onClick={() => void handleTest()}
            loading={verifyState === 'testing'}
            loadingText="Testing…"
            disabled={!key.trim()}
          >
            Test &amp; Verify Key
          </HoverNeonAIButton>

          {verifyState === 'verified' && (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success-surface px-2.5 py-1 text-[11px] font-semibold text-success-text"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              {verifyMessage}
            </span>
          )}
          {verifyState === 'error' && verifyMessage && (
            <p
              role="alert"
              className="text-[11.5px] leading-relaxed text-danger-text"
            >
              {verifyMessage}
            </p>
          )}
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-[var(--dp-text-secondary)]">
          Stored locally in your browser only — never saved to your profile or
          synced settings. Switch to DevPulse Built-in AI any time.
        </p>
      </section>
    </div>
  );
}
