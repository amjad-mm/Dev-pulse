import type { FormEvent } from 'react';
import { env } from '@/utils/env';
import { AuthCompanionHero } from './AuthCompanionHero';
import { OtpInput } from './OtpInput';
import '../auth-otp.css';

const OTP_LENGTH = 6;

export interface EmailOtpScreenProps {
  email: string;
  code: string;
  onCodeChange: (code: string) => void;
  onVerify: () => void;
  onResend: () => void;
  onBack: () => void;
  /** Seconds remaining before "Resend code" becomes available again. */
  resendIn: number;
  resending?: boolean;
  verifying?: boolean;
  error?: string | null;
  resetKey?: string | number;
  idPrefix?: string;
  title?: string;
  backLabel?: string;
}

/**
 * Dedicated Email OTP verification screen.
 *
 * Desktop gets the warm obsidian hero with the Lv.1 Circuit Sprout Cube
 * companion; mobile shows the compact companion above the card. The card holds
 * six tactile square code boxes, a burnt terracotta `Verify code` action and a
 * timed `Resend code` control. No magic-link buttons exist anywhere in this
 * flow.
 */
export function EmailOtpScreen({
  email,
  code,
  onCodeChange,
  onVerify,
  onResend,
  onBack,
  resendIn,
  resending = false,
  verifying = false,
  error,
  resetKey,
  idPrefix = 'otp',
  title = 'Verify your email',
  backLabel = 'Use a different email',
}: EmailOtpScreenProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifying) return;
    onVerify();
  };

  const resendDisabled = verifying || resending || resendIn > 0;

  return (
    <div className="dp-canvas dp-otp-root" data-otp-screen>
      <div className="dp-otp-shell">
        <aside className="dp-otp-hero">
          <div className="dp-otp-hero-brand">
            <img src="/logo.svg" alt="" className="dp-otp-logo" />
            <span>{env.appName}</span>
          </div>
          <div className="dp-otp-hero-stage">
            <AuthCompanionHero variant="hero" />
          </div>
        </aside>

        <div className="dp-otp-panel">
          <header className="dp-otp-topbar">
            <div className="dp-otp-brand">
              <img src="/logo.svg" alt="" className="dp-otp-logo" />
              <span>{env.appName}</span>
            </div>
          </header>

          <main className="dp-otp-stage">
            <section
              className="dp-card dp-otp-card"
              aria-labelledby="dp-otp-title"
              data-otp-card
            >
              <div className="dp-otp-bot-block">
                <AuthCompanionHero variant="compact" size={112} />
              </div>

              <h1 id="dp-otp-title" className="dp-otp-title">
                {title}
              </h1>
              <p className="dp-otp-subtitle">
                Enter the 6-digit code sent to <strong>{email}</strong>
              </p>

              <form className="dp-otp-form" onSubmit={handleSubmit} noValidate>
                <OtpInput
                  value={code}
                  onChange={onCodeChange}
                  disabled={verifying}
                  idPrefix={idPrefix}
                  resetKey={resetKey}
                  autoFocus
                />

                {error && (
                  <p className="dp-otp-error" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="dp-btn-primary dp-otp-primary-btn"
                  disabled={verifying || code.replace(/\D/g, '').length !== OTP_LENGTH}
                >
                  {verifying ? (
                    <>
                      <span className="dp-otp-spinner" aria-hidden="true" />
                      Verifying…
                    </>
                  ) : (
                    'Verify code'
                  )}
                </button>
              </form>

              <div className="dp-otp-footer-row">
                <button
                  type="button"
                  className="dp-otp-link-btn"
                  onClick={onBack}
                  disabled={verifying}
                >
                  {backLabel}
                </button>
                <button
                  type="button"
                  className="dp-otp-link-btn"
                  onClick={onResend}
                  disabled={resendDisabled}
                >
                  {resending
                    ? 'Sending…'
                    : resendIn > 0
                      ? `Resend code in ${resendIn}s`
                      : 'Resend code'}
                </button>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
