import { describe, expect, it } from 'vitest';
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_CODE,
  deriveProfilePhone,
  isValidInternationalPhone,
  normalizeInternationalPhone,
  parseInternationalPhone,
  validateEmailAddress,
} from '../utils/phone';

describe('international phone utilities', () => {
  it('normalizes a selected country dial code and national number', () => {
    expect(normalizeInternationalPhone('880', '01712-345678')).toEqual({
      ok: true,
      value: '+8801712345678',
    });
    expect(normalizeInternationalPhone('44', '(7911) 123 456')).toEqual({
      ok: true,
      value: '+447911123456',
    });
  });

  it('rejects unsupported dial codes, empty input, and invalid characters', () => {
    expect(normalizeInternationalPhone('999', '1712345678').ok).toBe(false);
    expect(normalizeInternationalPhone('880', '   ').ok).toBe(false);
    expect(normalizeInternationalPhone('880', '1712abc456').ok).toBe(false);
  });

  it('enforces E.164 length bounds after normalization', () => {
    expect(normalizeInternationalPhone('1', '123').ok).toBe(false);
    expect(
      normalizeInternationalPhone('880', '1712345678901234').ok,
    ).toBe(false);
  });

  it('validates and parses stored international numbers', () => {
    expect(isValidInternationalPhone('+8801712345678')).toBe(true);
    expect(isValidInternationalPhone('01712345678')).toBe(false);
    expect(isValidInternationalPhone('+880171')).toBe(false);

    expect(parseInternationalPhone('+8801712345678')).toEqual({
      countryCode: 'BD',
      dialCode: '880',
      nationalNumber: '1712345678',
    });
    expect(parseInternationalPhone('+447911123456')).toEqual({
      countryCode: 'GB',
      dialCode: '44',
      nationalNumber: '7911123456',
    });
    expect(parseInternationalPhone('not-a-phone')).toBeNull();
  });

  it('only derives a phone from a real valid profile field', () => {
    expect(deriveProfilePhone(null)).toBeNull();
    expect(deriveProfilePhone({})).toBeNull();
    expect(deriveProfilePhone({ full_name: 'Test User' })).toBeNull();
    expect(deriveProfilePhone({ phone: '01712345678' })).toBeNull();
    expect(deriveProfilePhone({ phone: '+8801712345678' })).toEqual({
      countryCode: 'BD',
      dialCode: '880',
      nationalNumber: '1712345678',
    });
    expect(deriveProfilePhone({ contact_phone: '+447911123456' })).toEqual({
      countryCode: 'GB',
      dialCode: '44',
      nationalNumber: '7911123456',
    });
  });

  it('includes a default country and unique country codes', () => {
    expect(
      COUNTRY_DIAL_CODES.some((country) => country.code === DEFAULT_COUNTRY_CODE),
    ).toBe(true);
    expect(new Set(COUNTRY_DIAL_CODES.map((country) => country.code)).size).toBe(
      COUNTRY_DIAL_CODES.length,
    );
  });
});

describe('contact email validation', () => {
  it('accepts a well formed email address', () => {
    expect(validateEmailAddress('student@example.com')).toBeNull();
  });

  it('rejects empty and malformed addresses', () => {
    expect(validateEmailAddress('')).not.toBeNull();
    expect(validateEmailAddress('student')).not.toBeNull();
    expect(validateEmailAddress('student@example')).not.toBeNull();
    expect(validateEmailAddress('student @example.com')).not.toBeNull();
    expect(validateEmailAddress(`${'a'.repeat(250)}@example.com`)).not.toBeNull();
  });
});
