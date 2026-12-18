import { useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { ApplyToProjectInput, CommunityProject } from '../api/projects.api';
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_CODE,
  deriveProfilePhone,
  normalizeInternationalPhone,
  validateEmailAddress,
} from '../utils/phone';
import { TagInput } from './TagInput';

const COMMON_SKILL_SUGGESTIONS = [
  'React',
  'TypeScript',
  'Node.js',
  'Python',
  'SQL',
  'UI/UX Design',
  'Mobile Development',
  'Docker',
  'Figma',
  'Machine Learning',
];

interface JoinProjectModalProps {
  project: CommunityProject;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (input: ApplyToProjectInput) => Promise<void> | void;
}

function describeError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function JoinProjectModal({
  project,
  submitting,
  onClose,
  onSubmit,
}: JoinProjectModalProps) {
  const { user, profile } = useAuth();
  const initialPhone = useMemo(() => deriveProfilePhone(profile), [profile]);
  const initialCountry = useMemo(() => {
    if (initialPhone) {
      const match = COUNTRY_DIAL_CODES.find(
        (country) => country.code === initialPhone.countryCode,
      );
      if (match) return match.code;
    }
    return (
      COUNTRY_DIAL_CODES.find((country) => country.code === DEFAULT_COUNTRY_CODE)
        ?.code ?? COUNTRY_DIAL_CODES[0].code
    );
  }, [initialPhone]);

  const [fullName, setFullName] = useState(profile?.full_name?.trim() ?? '');
  const [batch, setBatch] = useState(profile?.batch_code?.trim() ?? '');
  const [skills, setSkills] = useState<string[]>(
    () =>
      (profile?.skills ?? [])
        .map((skill) => skill.trim())
        .filter(Boolean),
  );
  const [countryCode, setCountryCode] = useState(initialCountry);
  const [phoneNumber, setPhoneNumber] = useState(
    initialPhone?.nationalNumber ?? '',
  );
  const [email, setEmail] = useState((user?.email ?? '').trim());
  const [roleRequested, setRoleRequested] = useState(
    project.rolesNeeded[0] ?? 'Developer',
  );
  const [error, setError] = useState<string | null>(null);

  const selectedCountry =
    COUNTRY_DIAL_CODES.find((country) => country.code === countryCode) ??
    COUNTRY_DIAL_CODES[0];
  const skillSuggestions = useMemo(
    () =>
      Array.from(
        new Set([...(profile?.skills ?? []), ...COMMON_SKILL_SUGGESTIONS]),
      ),
    [profile?.skills],
  );

  const normalizedPreview = useMemo(() => {
    if (!phoneNumber.trim()) return null;
    const result = normalizeInternationalPhone(
      selectedCountry.dial,
      phoneNumber,
    );
    return result.ok ? result.value ?? null : null;
  }, [phoneNumber, selectedCountry.dial]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanName = fullName.trim();
    const cleanBatch = batch.trim();
    const cleanEmail = email.trim();
    const cleanRole = roleRequested.trim() || 'Member';

    if (cleanName.length < 2 || cleanName.length > 120) {
      setError('Full name must be between 2 and 120 characters.');
      return;
    }
    if (cleanBatch.length < 1 || cleanBatch.length > 60) {
      setError('Add your batch or cohort.');
      return;
    }
    if (skills.length < 1) {
      setError('Add at least one skill.');
      return;
    }
    const phone = normalizeInternationalPhone(selectedCountry.dial, phoneNumber);
    if (!phone.ok || !phone.value) {
      setError(phone.error ?? 'Enter a valid international contact number.');
      return;
    }
    const emailError = validateEmailAddress(cleanEmail);
    if (emailError) {
      setError(emailError);
      return;
    }
    if (cleanRole.length > 80) {
      setError('Requested role must be 80 characters or fewer.');
      return;
    }

    try {
      await onSubmit({
        fullName: cleanName,
        batch: cleanBatch,
        skills,
        contactPhone: phone.value,
        contactEmail: cleanEmail,
        roleRequested: cleanRole,
      });
    } catch (submitError) {
      setError(describeError(submitError, 'Unable to send your application.'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-5 sm:p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline-md text-primary-text">
              Apply to join
            </h2>
            <p className="mt-0.5 font-label-sm text-secondary-text">
              {project.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close application dialog"
            className="w-8 h-8 shrink-0 rounded-full border border-border inline-flex items-center justify-center disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <p className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-label-sm text-secondary-text">
          These details are saved as a private snapshot with this application and
          are only visible to the project owner. Editing them here will not
          change your DevPulse profile.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Full name <span className="text-error">*</span>
            </span>
            <input
              type="text"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              disabled={submitting}
              maxLength={120}
              autoComplete="name"
              className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Batch / cohort <span className="text-error">*</span>
            </span>
            <input
              type="text"
              value={batch}
              onChange={(event) => setBatch(event.target.value)}
              placeholder="e.g. CSE-2026"
              disabled={submitting}
              maxLength={60}
              className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-label-sm text-secondary-text">
            Skills <span className="text-error">*</span>
          </span>
          <TagInput
            value={skills}
            onChange={setSkills}
            suggestions={skillSuggestions}
            placeholder="Add a skill and press Enter"
            disabled={submitting}
            ariaLabel="Add skill"
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Contact number <span className="text-error">*</span>
          </span>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={countryCode}
              onChange={(event) => setCountryCode(event.target.value)}
              disabled={submitting}
              aria-label="Country calling code"
              className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text disabled:opacity-60 sm:max-w-[13.5rem]"
            >
              {COUNTRY_DIAL_CODES.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name} (+{country.dial})
                </option>
              ))}
            </select>
            <input
              type="tel"
              inputMode="tel"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              placeholder="1712 345678"
              disabled={submitting}
              autoComplete="tel-national"
              aria-label="Contact number without country code"
              className="min-w-0 flex-1 rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
            />
          </div>
          <span className="font-label-sm text-secondary-text">
            {normalizedPreview
              ? `Saved as ${normalizedPreview}`
              : `International format: +${selectedCountry.dial} followed by your number.`}
          </span>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Contact email <span className="text-error">*</span>
          </span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
            maxLength={254}
            autoComplete="email"
            placeholder="you@example.com"
            className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
          />
          <span className="font-label-sm text-secondary-text">
            Only the project owner can see this on your application.
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Role you want to contribute as
          </span>
          <select
            value={roleRequested}
            onChange={(event) => setRoleRequested(event.target.value)}
            disabled={submitting}
            className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
          >
            {project.rolesNeeded.length > 0 ? (
              project.rolesNeeded.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))
            ) : (
              <option value="Developer">Developer</option>
            )}
            {project.rolesNeeded.length > 0 &&
              !project.rolesNeeded.includes('Developer') && (
                <option value="Developer">Other / Developer</option>
              )}
          </select>
        </label>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-9 rounded-full bg-dark-card px-5 font-body-sm text-white disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit application'}
          </button>
        </div>
      </form>
    </div>
  );
}
