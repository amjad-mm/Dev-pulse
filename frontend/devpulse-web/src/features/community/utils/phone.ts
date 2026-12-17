export interface CountryDialCode {
  code: string;
  name: string;
  dial: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  { code: 'BD', name: 'Bangladesh', dial: '880' },
  { code: 'IN', name: 'India', dial: '91' },
  { code: 'PK', name: 'Pakistan', dial: '92' },
  { code: 'LK', name: 'Sri Lanka', dial: '94' },
  { code: 'NP', name: 'Nepal', dial: '977' },
  { code: 'AE', name: 'United Arab Emirates', dial: '971' },
  { code: 'SA', name: 'Saudi Arabia', dial: '966' },
  { code: 'QA', name: 'Qatar', dial: '974' },
  { code: 'KW', name: 'Kuwait', dial: '965' },
  { code: 'BH', name: 'Bahrain', dial: '973' },
  { code: 'OM', name: 'Oman', dial: '968' },
  { code: 'US', name: 'United States', dial: '1' },
  { code: 'CA', name: 'Canada', dial: '1' },
  { code: 'GB', name: 'United Kingdom', dial: '44' },
  { code: 'IE', name: 'Ireland', dial: '353' },
  { code: 'DE', name: 'Germany', dial: '49' },
  { code: 'FR', name: 'France', dial: '33' },
  { code: 'IT', name: 'Italy', dial: '39' },
  { code: 'ES', name: 'Spain', dial: '34' },
  { code: 'NL', name: 'Netherlands', dial: '31' },
  { code: 'SE', name: 'Sweden', dial: '46' },
  { code: 'NO', name: 'Norway', dial: '47' },
  { code: 'CH', name: 'Switzerland', dial: '41' },
  { code: 'TR', name: 'Turkey', dial: '90' },
  { code: 'EG', name: 'Egypt', dial: '20' },
  { code: 'NG', name: 'Nigeria', dial: '234' },
  { code: 'KE', name: 'Kenya', dial: '254' },
  { code: 'ZA', name: 'South Africa', dial: '27' },
  { code: 'AU', name: 'Australia', dial: '61' },
  { code: 'NZ', name: 'New Zealand', dial: '64' },
  { code: 'SG', name: 'Singapore', dial: '65' },
  { code: 'MY', name: 'Malaysia', dial: '60' },
  { code: 'ID', name: 'Indonesia', dial: '62' },
  { code: 'PH', name: 'Philippines', dial: '63' },
  { code: 'TH', name: 'Thailand', dial: '66' },
  { code: 'VN', name: 'Vietnam', dial: '84' },
  { code: 'CN', name: 'China', dial: '86' },
  { code: 'JP', name: 'Japan', dial: '81' },
  { code: 'KR', name: 'South Korea', dial: '82' },
  { code: 'BR', name: 'Brazil', dial: '55' },
  { code: 'MX', name: 'Mexico', dial: '52' },
  { code: 'AR', name: 'Argentina', dial: '54' },
];

export const DEFAULT_COUNTRY_CODE = 'BD';

export interface PhoneFormParts {
  countryCode: string;
  dialCode: string;
  nationalNumber: string;
}

export interface PhoneNormalizationResult {
  ok: boolean;
  value?: string;
  error?: string;
}

export function isSupportedDialCode(dialCode: string): boolean {
  return COUNTRY_DIAL_CODES.some((country) => country.dial === dialCode);
}

export function normalizeInternationalPhone(
  dialCode: string,
  nationalNumber: string,
): PhoneNormalizationResult {
  const country = COUNTRY_DIAL_CODES.find((item) => item.dial === dialCode);
  if (!country) {
    return { ok: false, error: 'Choose a valid country code.' };
  }

  const raw = nationalNumber.trim();
  if (!raw) {
    return { ok: false, error: 'Enter your contact number.' };
  }
  if (!/^[0-9+\s().-]+$/.test(raw)) {
    return {
      ok: false,
      error: 'Contact number can only include digits and phone punctuation.',
    };
  }

  let nationalDigits = raw.replace(/\D/g, '');
  if (nationalDigits.startsWith('00')) {
    nationalDigits = nationalDigits.slice(2);
  }
  // Strip common trunk prefixes when a country code is selected separately.
  nationalDigits = nationalDigits.replace(/^0+/, '');

  if (!nationalDigits) {
    return { ok: false, error: 'Enter your contact number.' };
  }

  const value = `+${dialCode}${nationalDigits}`;
  if (!/^\+[1-9][0-9]{6,14}$/.test(value)) {
    return {
      ok: false,
      error:
        'Enter a valid number with 7 to 15 digits including the country code.',
    };
  }
  return { ok: true, value };
}

export function isValidInternationalPhone(value: string): boolean {
  return /^\+[1-9][0-9]{6,14}$/.test(value.trim());
}

export function parseInternationalPhone(
  value: string,
): PhoneFormParts | null {
  const trimmed = value.trim();
  if (!isValidInternationalPhone(trimmed)) return null;
  const digits = trimmed.slice(1);

  const sortedByDialLength = [...COUNTRY_DIAL_CODES].sort(
    (a, b) => b.dial.length - a.dial.length,
  );
  for (const country of sortedByDialLength) {
    if (digits.startsWith(country.dial) && digits.length > country.dial.length) {
      return {
        countryCode: country.code,
        dialCode: country.dial,
        nationalNumber: digits.slice(country.dial.length),
      };
    }
  }
  return null;
}

/**
 * Autofill is only allowed from a real, valid international phone field when
 * the loaded profile actually exposes one. The current profiles schema has no
 * phone column, so this normally returns null and the field stays empty.
 */
export function deriveProfilePhone(profile: unknown): PhoneFormParts | null {
  if (!profile || typeof profile !== 'object') return null;
  const record = profile as Record<string, unknown>;
  const candidates = [
    record.phone,
    record.phone_number,
    record.contact_phone,
    record.mobile,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const parsed = parseInternationalPhone(candidate);
    if (parsed) return parsed;
  }
  return null;
}

export function validateEmailAddress(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Enter your contact email address.';
  if (
    email.length < 5 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return 'Enter a valid contact email address.';
  }
  return null;
}
