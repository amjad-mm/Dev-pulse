import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LocateFixed,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { armChristmasIntroForLogin } from '@/features/christmas-intro';
import { friendlyAuthError } from '@/features/auth/lib/auth-errors';
import { markAuthMethod } from '@/features/auth/lib/auth-method';
import {
  CompanionBot,
  useUserSettings,
} from '@/features/settings';
import { CORE_TECH_STACKS } from '@/shared/constants/tech-stacks';
import {
  PasswordChecklist,
  PASSWORD_RULE_MESSAGE,
  isPasswordValid,
} from '@/shared/components/PasswordChecklist';
import { Logo } from '@/shared/components/Logo';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { getSupabaseClient } from '@/shared/lib/supabase';
import { cn } from '@/utils/cn';
import {
  BIO_MAX_LENGTH,
  checkUsernameAvailable,
  saveOnboardingStep1,
  saveOnboardingStep2,
  sanitizeUsername,
  validatePortfolioUrl,
  validateUsername,
} from './onboarding-service';
import {
  findNearestHub,
  getCurrentCoordinates,
  reverseGeocodeCoordinates,
} from './onboarding-location';
import './onboarding.css';

export interface ProfileSetupOnboardingProps {
  /** Called once Step 1 is saved and the optional Step 2 has been finished. */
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
const PASSWORD_MIN_LENGTH = 8;

const AUTH_OR_FK_FAILURE_RE =
  /23503|profiles_id_fkey|user.*not.*exist|does not exist|jwt|invalid.*token|session.*missing|sub claim|not authenticated/i;

function isDeletedOrAuthFailure(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { status?: unknown; code?: unknown; message?: unknown };
  if (record.status === 401 || record.status === 403) return true;
  if (record.code === '23503' || record.code === '401' || record.code === '403') {
    return true;
  }
  const msg = typeof record.message === 'string' ? record.message : '';
  return AUTH_OR_FK_FAILURE_RE.test(msg);
}

/**
 * Mandatory post-auth onboarding gate.
 *
 * Step 1 (required, no close/skip): interactive CompanionBot + provider pill,
 * Display Name, unique plain Username (letters/numbers/`_`/`.` with debounced
 * live check), Location with inline GPS Detect + nearest DevPulse hub, and a
 * required Set Password field for Google/GitHub/Email OTP members (hidden for
 * Email+Password signups). Continue persists the profile fields and marks
 * `onboarding_completed = true`.
 * Step 2 (optional details): Short Bio, Core Skills pills and a GitHub/Portfolio
 * URL (optional), completed with a single burnt terracotta Finish Setup action.
 */
export function ProfileSetupOnboarding({
  onFinished,
}: ProfileSetupOnboardingProps) {
  useDocumentTitle('Set up your profile');
  const {
    user,
    profile,
    refreshProfile,
    forceLocalSignOutAndRedirect,
    signInProvider,
    signupMethod,
  } = useAuth();
  const { reloadSettings } = useUserSettings();

  const userId = user?.id ?? null;
  const needsPasswordSetup = !(
    signInProvider === 'email' && signupMethod === 'password'
  );
  const providerLabel =
    signInProvider === 'google'
      ? 'Signed in with Google'
      : signInProvider === 'github'
        ? 'Signed in with GitHub'
        : 'Email verified';

  const initialFullName = useMemo(
    () => (profile?.full_name ?? '').trim(),
    // Only read once on mount — the gate mounts after the live profile loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initialLocation = useMemo(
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
  const [location, setLocation] = useState(initialLocation);
  const [locationTouched, setLocationTouched] = useState(false);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [nearestHub, setNearestHub] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [passwordServerError, setPasswordServerError] = useState<string | null>(
    null,
  );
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
  const locationAutoFilledRef = useRef(false);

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
      ? 'Enter your display name (at least 2 characters).'
      : null;
  const locationFieldError =
    locationTouched && location.trim().length < 2
      ? 'Enter your location, e.g. Manjeri, Kerala.'
      : null;
  const passwordFieldError =
    needsPasswordSetup && passwordTouched && !isPasswordValid(password)
      ? password.length === 0
        ? 'Set a password to continue.'
        : PASSWORD_RULE_MESSAGE
      : null;
  const shownLocationError = locationFieldError ?? detectError;
  const shownPasswordError = passwordFieldError ?? passwordServerError;

  const canContinue =
    fullName.trim().length >= 2 &&
    usernameStatus === 'available' &&
    validateUsername(username) === null &&
    location.trim().length >= 2 &&
    (!needsPasswordSetup || isPasswordValid(password)) &&
    !detecting &&
    !saving;

  const skillOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    for (const skill of [...CORE_TECH_STACKS, ...(profile?.skills ?? [])]) {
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
    armChristmasIntroForLogin();
    onFinished();
  };

  const handleDetectLocation = async () => {
    if (detecting || saving) return;
    setDetectError(null);
    setStep1Error(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setDetectError(
        'Location detection is not supported on this device. Type your city manually.',
      );
      return;
    }

    setDetecting(true);
    try {
      const position = await getCurrentCoordinates();
      if (!mountedRef.current) return;
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const hub = findNearestHub(lat, lng);
      setLatitude(lat);
      setLongitude(lng);
      setNearestHub(hub.name);

      let label = '';
      try {
        label = await reverseGeocodeCoordinates(lat, lng);
      } catch {
        label = '';
      }
      if (!mountedRef.current) return;

      if (label) {
        locationAutoFilledRef.current = true;
        setLocation(label);
        setLocationTouched(true);
        setDetectError(null);
      } else if (!location.trim()) {
        locationAutoFilledRef.current = false;
        setDetectError(
          'We found your coordinates but not your city name. Type it manually.',
        );
      }
    } catch (error) {
      if (!mountedRef.current) return;
      setDetectError(
        error instanceof Error
          ? error.message
          : 'Could not detect your location. Type your city manually.',
      );
    } finally {
      if (mountedRef.current) setDetecting(false);
    }
  };

  const handleStep1Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setStep1Error(null);
    setFullNameTouched(true);
    setLocationTouched(true);
    setPasswordTouched(true);
    setPasswordServerError(null);

    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setStep1Error('Enter your display name (at least 2 characters).');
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

    const cleanLocation = location.trim();
    if (cleanLocation.length < 2) {
      setStep1Error('Enter your location, e.g. Manjeri, Kerala.');
      return;
    }

    if (needsPasswordSetup && !isPasswordValid(password)) {
      setPasswordTouched(true);
      setStep1Error(PASSWORD_RULE_MESSAGE);
      return;
    }
    if (!userId) return;

    setSaving(true);
    try {
      if (needsPasswordSetup) {
        const client = getSupabaseClient();
        if (!client) {
          setStep1Error(
            'Cloud services are not configured yet. Please try again later.',
          );
          return;
        }
        const { error: passwordError } = await client.auth.updateUser({
          password,
          data: { signup_method: 'password' },
        });
        if (!mountedRef.current) return;
        if (passwordError) {
          if (isDeletedOrAuthFailure(passwordError)) {
            await forceLocalSignOutAndRedirect();
            return;
          }
          setPasswordServerError(friendlyAuthError(passwordError));
          return;
        }
        const userEmail = (user?.email ?? '').trim();
        if (userEmail) markAuthMethod(userEmail, 'password');
      }

      const result = await saveOnboardingStep1({
        userId,
        fullName: cleanName,
        username: cleanUsername,
        city: cleanLocation,
        latitude,
        longitude,
        nearestHub,
      });
      if (!mountedRef.current) return;

      if (!result.ok) {
        if (isDeletedOrAuthFailure(result)) {
          await forceLocalSignOutAndRedirect();
          return;
        }
        if (result.code === 'username_taken') {
          setUsernameStatus('taken');
          setUsernameMessage('Username already taken');
        } else {
          setStep1Error(result.message);
        }
        return;
      }

      setStep(2);
    } catch (error) {
      if (isDeletedOrAuthFailure(error)) {
        await forceLocalSignOutAndRedirect();
        return;
      }
      if (mountedRef.current) {
        setStep1Error(friendlyAuthError(error));
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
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
      if (isDeletedOrAuthFailure(result)) {
        await forceLocalSignOutAndRedirect();
        return;
      }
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

  const handleLocationChange = (event: ChangeEvent<HTMLInputElement>) => {
    setStep1Error(null);
    setDetectError(null);
    setLocation(event.target.value);
    if (locationAutoFilledRef.current) {
      locationAutoFilledRef.current = false;
      setLatitude(null);
      setLongitude(null);
      setNearestHub(null);
    }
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
          <Logo height={26} />
        </div>
      </header>

      <main className="dp-onboarding-stage">
        <section
          className="dp-card dp-onboarding-card"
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
            className="dp-inset dp-onboarding-progress"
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
                    botId="bot-1"
                    size="lg"
                    interactive
                    alt="Your DevPulse companion"
                  />
                </div>
                <span
                  className="dp-onboarding-bot-pill"
                  data-auth-provider={signInProvider ?? 'email'}
                >
                  <span className="dp-onboarding-bot-dot" aria-hidden="true" />
                  {providerLabel}
                </span>
              </div>

              <h1 id="onboarding-title" className="dp-onboarding-title">
                Set up your profile
              </h1>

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
                    Display Name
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
                    placeholder="Your name"
                    maxLength={FULL_NAME_MAX_LENGTH}
                    disabled={saving}
                    aria-invalid={Boolean(fullNameError)}
                    aria-describedby={
                      fullNameError
                        ? 'onboarding-full-name-error'
                        : undefined
                    }
                    className={cn(
                      'dp-input dp-onboarding-input',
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
                      'dp-input dp-onboarding-username-shell',
                      usernameInvalid && 'is-invalid',
                    )}
                  >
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
                        <Check aria-hidden="true" /> Available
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
                    htmlFor="onboarding-location"
                    className="dp-onboarding-label"
                  >
                    Location
                  </label>
                  <div
                    className={cn(
                      'dp-input dp-onboarding-location-shell',
                      shownLocationError && 'is-invalid',
                    )}
                  >
                    <input
                      id="onboarding-location"
                      name="location"
                      type="text"
                      autoComplete="address-level2"
                      value={location}
                      onChange={handleLocationChange}
                      onBlur={() => setLocationTouched(true)}
                      placeholder="Manjeri, Kerala"
                      maxLength={80}
                      disabled={saving}
                      aria-invalid={Boolean(shownLocationError)}
                      aria-describedby={
                        shownLocationError
                          ? 'onboarding-location-error'
                          : nearestHub
                            ? 'onboarding-location-hub'
                            : undefined
                      }
                      className="dp-onboarding-location-input"
                    />
                    <button
                      type="button"
                      className="dp-onboarding-detect-btn"
                      onClick={() => void handleDetectLocation()}
                      disabled={saving || detecting}
                    >
                      {detecting ? (
                        <span
                          className="dp-onboarding-spinner"
                          aria-hidden="true"
                        />
                      ) : (
                        <LocateFixed aria-hidden="true" />
                      )}
                      {detecting ? 'Detecting…' : 'Detect'}
                    </button>
                  </div>
                  {shownLocationError ? (
                    <p
                      id="onboarding-location-error"
                      className="dp-onboarding-field-error"
                      role="alert"
                    >
                      {shownLocationError}
                    </p>
                  ) : nearestHub ? (
                    <p
                      id="onboarding-location-hub"
                      className="dp-onboarding-helper dp-onboarding-hub-note"
                    >
                      Nearest hub: <strong>{nearestHub}</strong>
                    </p>
                  ) : null}
                </div>

                {needsPasswordSetup && (
                  <div className="dp-onboarding-field">
                    <label
                      htmlFor="onboarding-password"
                      className="dp-onboarding-label"
                    >
                      Set Password
                    </label>
                    <div
                      className={cn(
                        'dp-input dp-onboarding-password-shell',
                        shownPasswordError && 'is-invalid',
                      )}
                    >
                      <input
                        id="onboarding-password"
                        name="new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(event) => {
                          setStep1Error(null);
                          setPasswordServerError(null);
                          setPassword(event.target.value);
                        }}
                        onBlur={() => setPasswordTouched(true)}
                        placeholder="8+ chars, 1 uppercase, 1 number"
                        minLength={PASSWORD_MIN_LENGTH}
                        maxLength={72}
                        disabled={saving}
                        aria-invalid={Boolean(shownPasswordError)}
                        aria-describedby={
                          shownPasswordError
                            ? 'onboarding-password-error'
                            : 'onboarding-password-rules'
                        }
                        className="dp-onboarding-password-input"
                      />
                      <button
                        type="button"
                        className="dp-onboarding-eye-btn"
                        onClick={() => setShowPassword((visible) => !visible)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        disabled={saving}
                      >
                        {showPassword ? (
                          <EyeOff aria-hidden="true" />
                        ) : (
                          <Eye aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {shownPasswordError && (
                      <p
                        id="onboarding-password-error"
                        className="dp-onboarding-field-error"
                        role="alert"
                      >
                        {shownPasswordError}
                      </p>
                    )}
                    <PasswordChecklist
                      password={password}
                      id="onboarding-password-rules"
                      className="mt-2"
                    />
                  </div>
                )}

                {step1Error && (
                  <p className="dp-onboarding-form-error" role="alert">
                    {step1Error}
                  </p>
                )}

                <button
                  type="submit"
                  className="dp-btn-primary dp-onboarding-primary-btn"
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
                      ({bio.length}/{BIO_MAX_LENGTH})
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
                    className="dp-input dp-onboarding-textarea"
                  />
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
                    GitHub or Portfolio URL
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
                      'dp-input dp-onboarding-input',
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
                      Optional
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
                    className="dp-btn-primary dp-onboarding-primary-btn"
                    disabled={saving}
                  >
                    {saving ? (
                      'Saving…'
                    ) : (
                      <>
                        Finish Setup
                        <ArrowRight aria-hidden="true" />
                      </>
                    )}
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
