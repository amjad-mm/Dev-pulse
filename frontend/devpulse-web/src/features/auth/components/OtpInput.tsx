import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';

const OTP_LENGTH = 6;

interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  idPrefix?: string;
  /** Change this value to clear every box (e.g. after requesting a new code). */
  resetKey?: string | number;
}

function emptyDigits(): string[] {
  return Array.from({ length: OTP_LENGTH }, () => '');
}

/**
 * Six-box one-time-code input with paste and keyboard navigation.
 * Calls onChange with the digits joined left-to-right.
 */
export function OtpInput({
  value,
  onChange,
  disabled,
  idPrefix = 'otp',
  resetKey,
}: OtpInputProps) {
  const [digits, setDigits] = useState<string[]>(emptyDigits);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const lastEmittedRef = useRef('');

  useEffect(() => {
    setDigits(emptyDigits());
    lastEmittedRef.current = '';
    // Clear boxes whenever the parent signals a reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useEffect(() => {
    // Allow the parent to clear or externally set the code.
    if (value === lastEmittedRef.current) return;
    const chars = value.replace(/\D/g, '').slice(0, OTP_LENGTH).split('');
    setDigits(
      Array.from({ length: OTP_LENGTH }, (_, index) => chars[index] ?? ''),
    );
    lastEmittedRef.current = value;
  }, [value]);

  const emit = (next: string[]) => {
    setDigits(next);
    const code = next.join('');
    lastEmittedRef.current = code;
    onChange(code);
  };

  const handleChange = (index: number, raw: string) => {
    const incoming = raw.replace(/\D/g, '');
    const next = [...digits];

    if (!incoming) {
      next[index] = '';
      emit(next);
      return;
    }

    const chars = incoming.split('');
    let cursor = index;
    for (const char of chars) {
      if (cursor >= OTP_LENGTH) break;
      next[cursor] = char;
      cursor += 1;
    }
    emit(next);
    const focusIndex = Math.min(cursor, OTP_LENGTH - 1);
    inputsRef.current[focusIndex]?.focus();
    if (focusIndex === OTP_LENGTH - 1) inputsRef.current[focusIndex]?.select();
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        emit(next);
      } else if (index > 0) {
        event.preventDefault();
        const next = [...digits];
        next[index - 1] = '';
        emit(next);
        inputsRef.current[index - 1]?.focus();
      }
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputsRef.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (
    index: number,
    event: ClipboardEvent<HTMLInputElement>,
  ) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    const next = [...digits];
    let cursor = index;
    for (const char of pasted.slice(0, OTP_LENGTH - index)) {
      next[cursor] = char;
      cursor += 1;
    }
    emit(next);
    const focusIndex = Math.min(cursor, OTP_LENGTH - 1);
    inputsRef.current[focusIndex]?.focus();
  };

  return (
    <div
      className="flex items-center justify-between gap-1.5"
      role="group"
      aria-label="Six digit verification code"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            inputsRef.current[index] = element;
          }}
          id={index === 0 ? `${idPrefix}-code` : undefined}
          name="otp"
          value={digit}
          onChange={(event) => handleChange(index, event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={OTP_LENGTH}
          disabled={disabled}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          className="h-11 w-full min-w-0 rounded-xl border border-black bg-light-surface-subtle text-center font-body-sm font-bold tabular-nums text-primary-text outline-none transition-colors focus:border-black focus:ring-2 focus:ring-lavender disabled:opacity-60"
        />
      ))}
    </div>
  );
}
