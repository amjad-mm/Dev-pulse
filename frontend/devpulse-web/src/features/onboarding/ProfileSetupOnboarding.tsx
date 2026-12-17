import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { ArrowRight, Check } from 'lucide-react';
import logoUrl from '@/assets/logo.svg';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  CompanionBot,
  SKILL_SUGGESTIONS,
  useUserSettings,
} from '@/features/settings';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { cn } from '@/utils/cn';
import { env } from '@/utils/env';
import {
  BIO_MAX_LENGTH,
  checkUsernameAvailable,
  saveOnboardingStep1,
  saveOnboardingStep2,
  sanitizeUsername,
  validatePortfolioUrl,
  validateUsername,
} from './onboarding-service';
import './onboarding.css';

export interface ProfileSetupOnboardingProps {
  /** Called once Step 1 is saved and Step 2 has been finished or skipped. */
  onFinished: () => void;
}

type OnboardingStep = 1 | 2;

type UsernameStatus =
  | 'idle'
  | 'invalid'
  | 'checking'
  | 'available'
  | 'taken'
  | 'error';

const USERNAME_DEBOUNCE_MS = 350;
const FULL_NAME_MAX_LENGTH = 80;

/**
 * Mandatory post-auth onboarding gate.
 *
 * Step 1 (required): Full Name, unique Username (debounced live availability
 * check) and Home City — no skip, no close, no role/batch pickers. Saving
 * persists the starter bot avatar and `onboarding_completed = true`.
 * Step 2 (optional): Short Bio, Core Skills chips and a GitHub/Portfolio URL.
 */
export function ProfileSetupOnboarding({
  onFinished,
}: ProfileSetupOnboardingProps) {
  useDocumentTitle('Set up your profile');
  const { user, profile, refreshProfile } = useAuth();
  const { reloadSettings } = useUserSettings();

  const userId = user?.id ?? null;

  const initialFullName = useMemo(
    () => (profile?.full_name ?? '').trim(),
    // Only read once on mount — the gate mounts after the live profile loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initialCity = useMemo(
    () => (profile?.city ?? '').trim(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initialUsername = useMemo(
    () => sanitizeUsername(profile?.username ?? ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [step, setStep] = useState<OnboardingStep>(1);
  const [saving, setSaving] = useState(false);

  // Step 1 state
  const [fullName, setFullName] = useState(initialFullName);
  const [fullNameTouched, setFullNameTouched] = useState(false);
  const [username, setUsername] = useState(initialUsername);
  const [usernameStatus, setUsernameStatus] =
    useState<UsernameStatus>('idle');
  const [usernameMessage, setUsernameMessage] = useState<string | null>(null);
  const [city, setCity] = useState(initialCity);
  const [step1Error, setStep1Error] = useState<string | null>(null);

  // Step 2 state
  const [bio, setBio] = useState(() => (profile?.bio ?? '').slice(0, BIO_MAX_LENGTH));
  const [selectedSkills, setSelectedSkills] = useState<string[]>(() => [
    ...(profile?.skills ?? []),
  ]);
  const [portfolioUrl, setPortfolioUrl] = useState(
    () => profile?.portfolio_url ?? '',
  );
  const [urlError, setUrlError] = useState<string | null>(null);
  const [step2Error, setStep2Error] = useState<string | null>(null);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const usernameCheckSeq = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      usernameCheckSeq.current += 1;
    };
  }, []);

  // Debounced live uniqueness lookup against `check_username_available`.
  useEffect(() => {
    if (step !== 1) return undefined;
    const requestId = ++usernameCheckSeq.current;
    const trimmed = username.trim();

    if (!trimmed) {
      setUsernameStatus('idle');
      setUsernameMessage(null);
      return undefined;
    }

    const validationError = validateUsername(trimmed);
    if (validationError) {
      setUsernameStatus('invalid');
      setUsernameMessage(validationError);
      return undefined;
    }

    // The user's own persisted handle is not "taken" for them.
    const ownUsername = (profile?.username ?? '').trim().toLowerCase();
    if (ownUsername && trimmed === ownUsername) {
      setUsernameStatus('available');
      setUsernameMessage(null);
      return undefined;
    }

    setUsernameStatus('checking');
    setUsernameMessage(null);

    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          const available = await checkUsernameAvailable(trimmed);
          if (
            cancelled ||
            !mountedRef.current ||
            requestId !== usernameCheckSeq.current
          ) {
            return;
          }
          setUsernameStatus(available ? 'available' : 'taken');
          setUsernameMessage(available ? null : 'Username already taken');
        } catch {
          if (
            cancelled ||
            !mountedRef.current ||
            requestId !== usernameCheckSeq.current
          ) {
            return;
          }
          setUsernameStatus('error');
          setUsernameMessage(
            'Could not verify that username. Check your connection and try again.',
          );
        }
      })();
    }, USERNAME_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [username, step, profile?.username]);

  // Move focus and scroll to the top when Step 2 opens.
  useEffect(() => {
    if (step !== 2) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const frame = window.requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  const fullNameError =
    fullNameTouched && fullName.trim().length < 2
      ? 'Enter your full name (at least 2 characters).'
      : null;

  const canContinue =
    fullName.trim().length >= 2 &&
    usernameStatus === 'available' &&
    validateUsername(username) === null &&
    !saving;

  const skillOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    for (const skill of [...SKILL_SUGGESTIONS, ...(profile?.skills ?? [])]) {
      const key = skill.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      options.push(skill);
    }
    return options;
  }, [profile?.skills]);

  const finishOnboarding = async () => {
    try {
      await refreshProfile();
    } catch {
      // The gate is released locally even if the refresh hiccups.
    }
    try {
      await reloadSettings();
    } catch {
      // Settings cache can re-sync on the next visit.
    }
    onFinished();
  };

  const handleStep1Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setStep1Error(null);
    setFullNameTouched(true);

    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setStep1Error('Enter your full name (at least 2 characters).');
      return;
    }

    const cleanUsername = sanitizeUsername(username);
    if (cleanUsername !== username) setUsername(cleanUsername);
    const validationError = validateUsername(cleanUsername);
    if (validationError) {
      setUsernameStatus('invalid');
      setUsernameMessage(validationError);
      return;
    }
    if (usernameStatus !== 'available') {
      setStep1Error(
        usernameStatus === 'checking'
          ? 'Hold on — we are still checking your username.'
          : 'Choose an available username to continue.',
      );
      return;
    }
    if (!userId) return;

    setSaving(true);
    const result = await saveOnboardingStep1({
      userId,
      fullName: cleanName,
      username: cleanUsername,
      city,
    });
    if (!mountedRef.current) return;
    setSaving(false);

    if (!result.ok) {
      if (result.code === 'username_taken') {
        setUsernameStatus('taken');
        setUsernameMessage('Username already taken');
      } else {
        setStep1Error(result.message);
      }
      return;
    }

    setStep(2);
  };

  const handleStep2Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setStep2Error(null);

    const urlValidationError = validatePortfolioUrl(portfolioUrl);
    if (urlValidationError) {
      setUrlError(urlValidationError);
      return;
    }
    if (!userId) return;

    setSaving(true);
    const result = await saveOnboardingStep2({
      userId,
      bio,
      skills: selectedSkills,
      portfolioUrl,
    });
    if (!mountedRef.current) return;

    if (!result.ok) {
      setSaving(false);
      if (result.code === 'invalid_url') {
        setUrlError(result.message);
      } else {
        setStep2Error(result.message);
      }
      return;
    }

    await finishOnboarding();
  };

  const handleSkipStep2 = async () => {
    if (saving) return;
    setStep2Error(null);
    setSaving(true);
    await finishOnboarding();
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills((previous) => {
      const key = skill.toLowerCase();
      const exists = previous.some((item) => item.toLowerCase() === key);
      if (exists) {
        return previous.filter((item) => item.toLowerCase() !== key);
      }
      return [...previous, skill];
    });
  };

  const handleUsernameChange = (event: ChangeEvent<HTMLInputElement>) => {
    setStep1Error(null);
    setUsername(sanitizeUsername(event.target.value));
  };

  const usernameInvalid =
    usernameStatus === 'taken' ||
    usernameStatus === 'invalid' ||
    usernameStatus === 'error';

  if (!user) return null;

  return (
    <div className="dp-onboarding-root" data-onboarding-step={step}>
      <header className="dp-onboarding-topbar">
        <div className="dp-onboarding-brand">
          <img src={logoUrl} alt="" className="dp-onboarding-logo" />
          <span>{env.appName}</span>
        </div>
      </header>

      <main className="dp-onboarding-stage">
        <section
          className="dp-onboarding-card"
          aria-labelledby="onboarding-title"
          data-onboarding-card
        >
          <div className="dp-onboarding-meta">
            <span className="dp-onboarding-step-label">
              {step === 1
                ? 'Step 1 of 2 · Required'
                : 'Step 2 of 2 · Optional'}
            </span>
            <span className="dp-onboarding-meta-next">
              {step === 1 ? 'Optional details next' : 'Final step'}
            </span>
          </div>

          <div
            className="dp-onboarding-progress"
            role="progressbar"
            aria-label="Profile setup progress"
            aria-valuemin={0}
            aria-valuemax={2}
            aria-valuenow={step}
            aria-valuetext={step === 1 ? 'Step 1 of 2' : 'Step 2 of 2'}
          >
            <span
              className="dp-onboarding-progress-fill"
              style={{ width: step === 1 ? '50%' : '100%' }}
            />
          </div>

          {step === 1 ? (
            <div className="dp-onboarding-step" key="step-1">
              <div className="dp-onboarding-bot-block">
                <div className="dp-onboarding-medallion">
                  <CompanionBot
                    botId="bot-m1-lv1"
                    size="lg"
                    alt="Your Origin · Lv.1 starter companion"
                  />
                </div>
                <span className="dp-onboarding-bot-pill">
                  <span className="dp-onboarding-bot-dot" aria-hidden="true" />
                  Origin · Lv.1 Starter
                </span>
              </div>

              <h1 id="onboarding-title" className="dp-onboarding-title">
                Set up your profile
              </h1>
              <p className="dp-onboarding-subtitle">
                Pick your unique handle to get started on DevPulse.
              </p>

              <form
                className="dp-onboarding-form"
                onSubmit={handleStep1Submit}
                noValidate
              >
                <div className="dp-onboarding-field">
                  <label
                    htmlFor="onboarding-full-name"
                    className="dp-onboarding-label"
                  >
                    Full Name
                  </label>
                  <input
                    id="onboarding-full-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(event) => {
                      setStep1Error(null);
                      setFullName(event.target.value);
                    }}
                    onBlur={() => setFullNameTouched(true)}
                    placeholder="Your full name"
                    maxLength={FULL_NAME_MAX_LENGTH}
                    disabled={saving}
                    aria-invalid={Boolean(fullNameError)}
                    aria-describedby={
                      fullNameError
                        ? 'onboarding-full-name-error'
                        : undefined
                    }
                    className={cn(
                      'dp-onboarding-input',
                      fullNameError && 'is-invalid',
                    )}
                  />
                  {fullNameError && (
                    <p
                      id="onboarding-full-name-error"
                      className="dp-onboarding-field-error"
                      role="alert"
                    >
                      {fullNameError}
                    </p>
                  )}
                </div>

                <div className="dp-onboarding-field">
                  <label
                    htmlFor="onboarding-username"
                    className="dp-onboarding-label"
                  >
                    Username
                  </label>
                  <div
                    className={cn(
                      'dp-onboarding-username-shell',
                      usernameInvalid && 'is-invalid',
                    )}
                  >
                    <span className="dp-onboarding-at" aria-hidden="true">
                      @
                    </span>
                    <input
                      id="onboarding-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={username}
                      onChange={handleUsernameChange}
                      placeholder="yourhandle"
                      maxLength={30}
                      disabled={saving}
                      aria-invalid={usernameInvalid}
                      aria-describedby="onboarding-username-feedback"
                      className="dp-onboarding-username-input"
                    />
                    {usernameStatus === 'checking' && (
                      <span className="dp-onboarding-check-status is-checking">
                        <span
                          className="dp-onboarding-spinner"
                          aria-hidden="true"
                        />
                        Checking…
                      </span>
                    )}
                    {usernameStatus === 'available' && (
                      <span
                        className="dp-onboarding-check-status is-available"
                        data-username-status="available"
                      >
                        <span aria-hidden="true">✓</span> Available
                      </span>
                    )}
                  </div>
                  <div
                    id="onboarding-username-feedback"
                    className="dp-onboarding-username-feedback"
                    aria-live="polite"
                  >
                    {usernameMessage && <span>{usernameMessage}</span>}
                  </div>
                </div>

                <div className="dp-onboarding-field">
                  <label
                    htmlFor="onboarding-city"
                    className="dp-onboarding-label"
                  >
                    Home City
                  </label>
                  <input
                    id="onboarding-city"
                    name="city"
                    type="text"
                    autoComplete="address-level2"
                    value={city}
                    onChange={(event) => {
                      setStep1Error(null);
                      setCity(event.target.value);
                    }}
                    placeholder="e.g. Manjeri, Kerala"
                    maxLength={80}
                    disabled={saving}
                    className="dp-onboarding-input"
                  />
                </div>

                {step1Error && (
                  <p className="dp-onboarding-form-error" role="alert">
                    {step1Error}
                  </p>
                )}

                <button
                  type="submit"
                  className="dp-onboarding-primary-btn"
                  disabled={!canContinue}
                >
                  {saving ? (
                    'Saving…'
                  ) : (
                    <>
                      Continue
                      <ArrowRight aria-hidden="true" />
                    </>
                  )}
                </button>

                <p className="dp-onboarding-footnote">
                  Step 2 (Bio, Skills &amp; Links) can be skipped
                </p>
              </form>
            </div>
          ) : (
            <div className="dp-onboarding-step" key="step-2">
              <div className="dp-onboarding-step2-head">
                <h1
                  id="onboarding-title"
                  ref={titleRef}
                  tabIndex={-1}
                  className="dp-onboarding-title"
                >
                  Add your developer details
                </h1>
                <p className="dp-onboarding-subtitle">
                  Optional — tell people what you build and where to find your
                  work.
                </p>
              </div>

              <form
                className="dp-onboarding-form dp-onboarding-form--step2"
                onSubmit={handleStep2Submit}
                noValidate
              >
                <div className="dp-onboarding-field">
                  <div className="dp-onboarding-label-row">
                    <label
                      htmlFor="onboarding-bio"
                      className="dp-onboarding-label"
                    >
                      Short Bio
                    </label>
                    <span
                      className="dp-onboarding-counter"
                      aria-hidden="true"
                    >
                      {bio.length}/{BIO_MAX_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="onboarding-bio"
                    name="bio"
                    rows={3}
                    value={bio}
                    onChange={(event) =>
                      setBio(event.target.value.slice(0, BIO_MAX_LENGTH))
                    }
                    placeholder="Full-stack developer building calm, useful interfaces."
                    maxLength={BIO_MAX_LENGTH}
                    disabled={saving}
                    className="dp-onboarding-textarea"
                    aria-describedby="onboarding-bio-hint"
                  />
                  <p id="onboarding-bio-hint" className="dp-onboarding-helper">
                    A short introduction — {BIO_MAX_LENGTH} characters max.
                  </p>
                </div>

                <fieldset className="dp-onboarding-field dp-onboarding-skills">
                  <legend className="dp-onboarding-label">Core Skills</legend>
                  <div className="dp-onboarding-chips">
                    {skillOptions.map((skill) => {
                      const active = selectedSkills.some(
                        (item) => item.toLowerCase() === skill.toLowerCase(),
                      );
                      return (
                        <button
                          key={skill}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSkill(skill)}
                          disabled={saving}
                          className={cn(
                            'dp-onboarding-chip',
                            active && 'is-active',
                          )}
                        >
                          {active && <Check aria-hidden="true" />}
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="dp-onboarding-field">
                  <label
                    htmlFor="onboarding-portfolio"
                    className="dp-onboarding-label"
                  >
                    GitHub / Portfolio URL
                  </label>
                  <input
                    id="onboarding-portfolio"
                    name="portfolioUrl"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    value={portfolioUrl}
                    onChange={(event) => {
                      setUrlError(null);
                      setStep2Error(null);
                      setPortfolioUrl(event.target.value);
                    }}
                    onBlur={() => {
                      if (portfolioUrl.trim()) {
                        setUrlError(validatePortfolioUrl(portfolioUrl));
                      }
                    }}
                    placeholder="https://github.com/yourhandle"
                    maxLength={240}
                    disabled={saving}
                    aria-invalid={Boolean(urlError)}
                    aria-describedby={
                      urlError
                        ? 'onboarding-portfolio-error'
                        : 'onboarding-portfolio-hint'
                    }
                    className={cn(
                      'dp-onboarding-input',
                      urlError && 'is-invalid',
                    )}
                  />
                  {urlError ? (
                    <p
                      id="onboarding-portfolio-error"
                      className="dp-onboarding-field-error"
                      role="alert"
                    >
                      {urlError}
                    </p>
                  ) : (
                    <p
                      id="onboarding-portfolio-hint"
                      className="dp-onboarding-helper"
                    >
                      Optional — shown on your public profile.
                    </p>
                  )}
                </div>

                {step2Error && (
                  <p className="dp-onboarding-form-error" role="alert">
                    {step2Error}
                  </p>
                )}

                <div className="dp-onboarding-step2-actions">
                  <button
                    type="submit"
                    className="dp-onboarding-primary-btn"
                    disabled={saving}
                  >
                    {saving ? 'Saving…' : 'Finish Setup'}
                  </button>
                  <button
                    type="button"
                    className="dp-onboarding-skip-btn"
                    onClick={() => void handleSkipStep2()}
                    disabled={saving}
                  >
                    Skip for now
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
