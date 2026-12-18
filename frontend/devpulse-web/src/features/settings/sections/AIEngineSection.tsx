import { useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Pause, Trash2 } from 'lucide-react';
import HoverNeonAIButton from '@/components/ui/HoverNeonAIButton';
import { getSupabaseBrowserClient } from '@/features/job-map/lib/supabase-client';
import { cn } from '@/utils/cn';
import {
  AI_PROVIDER_OPTIONS,
  deleteAiKey,
  getAiProviderDefaultModel,
  getAiProviderLabel,
  getAiProviderModels,
  isValidAiModelId,
  normalizeAiProvider,
  readAiKey,
  readAiModel,
  readAiSettings,
  writeAiKey,
  writeAiModel,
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

function resolveModelUi(provider: AiEngineProvider): {
  choice: string;
  custom: string;
} {
  const saved = readAiModel(provider);
  const presets = getAiProviderModels(provider);
  return presets.includes(saved)
    ? { choice: saved, custom: '' }
    : { choice: 'custom', custom: saved };
}

export function AIEngineSection() {
  const settingsContext = useOptionalUserSettings();
  const [initialSettings] = useState(() => readAiSettings());
  const [mode, setMode] = useState<AiEngineMode>(initialSettings.mode);
  const [provider, setProvider] = useState<AiEngineProvider>(
    initialSettings.provider,
  );
  const [key, setKey] = useState(() => readAiKey(initialSettings.provider));
  const [savedKeyPresent, setSavedKeyPresent] = useState(
    () => readAiKey(initialSettings.provider).length > 0,
  );
  const [showKey, setShowKey] = useState(false);
  const [verifyState, setVerifyState] = useState<VerifyState>('idle');
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [modelUi, setModelUi] = useState(() =>
    resolveModelUi(initialSettings.provider),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const providerOption =
    AI_PROVIDER_OPTIONS.find((option) => option.id === provider) ??
    AI_PROVIDER_OPTIONS[0];
  const modelOptions = providerOption.models;
  const modelChoice = modelUi.choice;
  const customModel = modelUi.custom;
  const customModelTrimmed = customModel.trim();
  const customModelInvalid =
    modelChoice === 'custom' &&
    customModelTrimmed.length > 0 &&
    !isValidAiModelId(customModelTrimmed);
  const activeModel =
    modelChoice === 'custom' ? customModelTrimmed : modelChoice;
  const modelForRequest = isValidAiModelId(activeModel)
    ? activeModel
    : providerOption.defaultModel;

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
    const nextKey = readAiKey(normalized);
    setKey(nextKey);
    setSavedKeyPresent(nextKey.length > 0);
    setShowKey(false);
    setVerifyState('idle');
    setVerifyMessage(null);
    setConfirmDelete(false);
    setModelUi(resolveModelUi(normalized));
  };

  const handleKeyChange = (value: string) => {
    setKey(value);
    if (verifyState !== 'idle') {
      setVerifyState('idle');
      setVerifyMessage(null);
    }
  };

  const handleKeyBlur = () => {
    const trimmed = key.trim();
    writeAiKey(provider, trimmed);
    setSavedKeyPresent(trimmed.length > 0);
  };

  const handleModelChoiceChange = (value: string) => {
    if (value === 'custom') {
      setModelUi((prev) => ({ choice: 'custom', custom: prev.custom }));
    } else {
      setModelUi({ choice: value, custom: '' });
      writeAiModel(provider, value);
    }
    if (verifyState === 'verified') {
      setVerifyState('idle');
      setVerifyMessage(null);
    }
  };

  const persistCustomModel = () => {
    const trimmed = customModel.trim();
    if (!trimmed) {
      const defaultModel = getAiProviderDefaultModel(provider);
      setModelUi({ choice: defaultModel, custom: '' });
      writeAiModel(provider, defaultModel);
      return;
    }
    if (!isValidAiModelId(trimmed)) return;
    writeAiModel(provider, trimmed);
  };

  const handlePause = () => {
    const trimmed = key.trim();
    if (trimmed) {
      writeAiKey(provider, trimmed);
      setSavedKeyPresent(true);
    }
    setConfirmDelete(false);
    chooseMode('builtin');
    setVerifyState('idle');
    setVerifyMessage(null);
  };

  const handleDeleteConfirmed = () => {
    deleteAiKey(provider);
    setKey('');
    setShowKey(false);
    setSavedKeyPresent(false);
    setVerifyState('idle');
    setVerifyMessage(null);
    setConfirmDelete(false);
    setModelUi({
      choice: getAiProviderDefaultModel(provider),
      custom: '',
    });
    if (mode === 'byok') {
      chooseMode('builtin');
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
    if (customModelInvalid) {
      setVerifyState('error');
      setVerifyMessage(
        'Custom model ID may only use letters, numbers, / - _ . : (max 120 characters).',
      );
      return;
    }

    setVerifyState('testing');
    setVerifyMessage(null);
    writeAiKey(provider, trimmedKey);
    setSavedKeyPresent(true);
    if (isValidAiModelId(activeModel)) {
      writeAiModel(provider, activeModel);
    }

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
            model: modelForRequest,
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

          <button
            type="button"
            aria-pressed={mode === 'byok'}
            onClick={() => chooseMode('byok')}
            className={cn(
              'flex h-11 items-center justify-center gap-2 rounded-full px-4 text-[12.5px] font-semibold transition-colors duration-150 active:scale-[0.985]',
              mode === 'byok'
                ? 'dp-btn-primary'
                : 'border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[var(--dp-text)] hover:border-[color:var(--dp-accent-border)]',
            )}
          >
            {mode === 'byok' && (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Use My API Key</span>
          </button>
        </div>
        <p className="mt-2 text-[11px] text-[var(--dp-text-secondary)]">
          {mode === 'builtin'
            ? 'Built-in AI is active. Requests are authenticated and rate-limited per student, with a structured baseline if the live model is busy.'
            : 'Your personal key is active. The key is saved only in this browser and sent with each request through the DevPulse proxy; DevPulse never stores or logs it on its servers.'}
        </p>
      </section>

      <section className="dp-settings-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-[var(--dp-text)]">
            Your Personal API Key
          </h3>
          {savedKeyPresent && mode === 'builtin' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dp-accent)]">
              <Pause className="h-3 w-3" aria-hidden="true" />
              Paused
            </span>
          )}
        </div>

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
                chooseProvider(event.target.value as AiEngineProvider)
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
              htmlFor="settings-ai-model"
              className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
            >
              Model
            </label>
            <select
              id="settings-ai-model"
              name="aiModel"
              value={modelChoice}
              onChange={(event) => handleModelChoiceChange(event.target.value)}
              className={cn(settingsInputClass, 'dp-input')}
            >
              {modelOptions.map((model) => (
                <option key={model} value={model}>
                  {model}
                  {model === providerOption.defaultModel ? ' (default)' : ''}
                </option>
              ))}
              <option value="custom">Custom model ID...</option>
            </select>
            <p className="mt-1 text-[11px] text-[var(--dp-text-secondary)]">
              {modelChoice === 'custom'
                ? 'Enter any model ID supported by your provider.'
                : 'Retired models are migrated to the provider default automatically.'}
            </p>
          </div>

          {modelChoice === 'custom' && (
            <div className="sm:col-span-2">
              <label
                htmlFor="settings-ai-custom-model"
                className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
              >
                Custom model ID
              </label>
              <input
                id="settings-ai-custom-model"
                name="aiCustomModel"
                type="text"
                value={customModel}
                onChange={(event) => {
                  const value = event.target.value;
                  setModelUi((prev) => ({ ...prev, custom: value }));
                  if (verifyState === 'verified') {
                    setVerifyState('idle');
                    setVerifyMessage(null);
                  }
                }}
                onBlur={persistCustomModel}
                placeholder={providerOption.defaultModel}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={customModelInvalid}
                className={cn(settingsInputClass, 'dp-input')}
              />
              <p
                className={cn(
                  'mt-1 text-[11px]',
                  customModelInvalid
                    ? 'text-danger-text'
                    : 'text-[var(--dp-text-secondary)]',
                )}
              >
                {customModelInvalid
                  ? 'Use letters, numbers, / - _ . : only (max 120 characters).'
                  : 'Letters, numbers, / - _ . : only (max 120 characters). Saved when the field loses focus.'}
              </p>
            </div>
          )}

          <form
            id="settings-ai-key-form"
            className="sm:col-span-2"
            onSubmit={(event) => {
              event.preventDefault();
              void handleTest();
            }}
          >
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
                onBlur={handleKeyBlur}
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
          </form>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <HoverNeonAIButton
            type="submit"
            form="settings-ai-key-form"
            size="sm"
            loading={verifyState === 'testing'}
            loadingText="Testing…"
            disabled={!key.trim() || customModelInvalid}
          >
            Test &amp; Verify Key
          </HoverNeonAIButton>

          {(savedKeyPresent || key.trim().length > 0) && (
            <>
              <button
                type="button"
                onClick={handlePause}
                disabled={mode === 'builtin'}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 text-[11.5px] font-semibold text-[var(--dp-text)] transition-colors hover:border-[color:var(--dp-accent-border)] disabled:cursor-default disabled:opacity-55"
              >
                <Pause className="h-3 w-3" aria-hidden="true" />
                Disable / Pause Key
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-danger-border bg-danger-surface px-3 text-[11.5px] font-semibold text-danger-text transition-colors hover:border-danger-text"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Delete Key
              </button>
            </>
          )}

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

        {confirmDelete && (
          <div
            role="alertdialog"
            aria-label="Confirm API key deletion"
            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-danger-border bg-danger-surface px-3 py-2 text-[11.5px] text-danger-text"
          >
            <span>
              Delete the saved key and custom model for{' '}
              {getAiProviderLabel(provider)}? This cannot be undone.
            </span>
            <button
              type="button"
              onClick={handleDeleteConfirmed}
              className="rounded-full border border-danger-text px-2.5 py-1 text-[11px] font-semibold text-danger-text transition-colors hover:bg-danger-text hover:text-white"
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-full border border-[color:var(--dp-inset-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dp-text)]"
            >
              Cancel
            </button>
          </div>
        )}

        <p className="mt-3 text-[11px] leading-relaxed text-[var(--dp-text-secondary)]">
          Saved only in this browser. Each request sends the key through the
          DevPulse proxy to your selected provider; DevPulse never stores or logs
          your key on its servers. Pausing keeps the key saved on this device and
          switches back to Built-in AI; deleting removes the key and custom model
          immediately.
        </p>
      </section>
    </div>
  );
}
