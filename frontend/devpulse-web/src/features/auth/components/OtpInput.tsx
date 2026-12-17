import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import '../auth-otp.css';

const OTP_LENGTH = 6;

interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  idPrefix?: string;
  /** Change this value to clear every box (e.g. after requesting a new code). */
  resetKey?: string | number;
  autoFocus?: boolean;
}

function emptyDigits(): string[] {
  return Array.from({ length: OTP_LENGTH }, () => '');
}

/**
 * Six-box one-time-code input with auto-advance, backspace navigation and
 * full 6-digit paste/autofill. Styled as tactile warm-glass squares.
 * Calls onChange with the digits joined left-to-right.
 */
export function OtpInput({
  value,
  onChange,
  disabled,
  idPrefix = 'otp',
  resetKey,
  autoFocus = false,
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

  const fillFrom = (startIndex: number, chars: string[]): number => {
    const next = [...digits];
    let cursor = startIndex;
    for (const char of chars) {
      if (cursor >= OTP_LENGTH) break;
      next[cursor] = char;
      cursor += 1;
    }
    emit(next);
    return Math.min(cursor, OTP_LENGTH - 1);
  };

  const handleChange = (index: number, raw: string) => {
    const incoming = raw.replace(/\D/g, '');
    const next = [...digits];

    if (!incoming) {
      next[index] = '';
      emit(next);
      return;
    }

    // Autofill / full-code entry can land in any box — always fill left-to-right.
    const startIndex = incoming.length >= OTP_LENGTH ? 0 : index;
    const focusIndex = fillFrom(startIndex, incoming.split(''));
    inputsRef.current[focusIndex]?.focus();
    if (focusIndex === OTP_LENGTH - 1) inputsRef.current[focusIndex]?.select();
  };

  const handleKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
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
    // A full 6-digit paste always overwrites every box from the start.
    const startIndex = pasted.length >= OTP_LENGTH ? 0 : index;
    const chars = pasted.slice(0, OTP_LENGTH - startIndex).split('');
    const focusIndex = fillFrom(startIndex, chars);
    inputsRef.current[focusIndex]?.focus();
    if (focusIndex === OTP_LENGTH - 1) inputsRef.current[focusIndex]?.select();
  };

  return (
    <div
      className="dp-otp-inputs"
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
          type="text"
          value={digit}
          onChange={(event) => handleChange(index, event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={OTP_LENGTH}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          className="dp-input dp-otp-box"
        />
      ))}
    </div>
  );
}
