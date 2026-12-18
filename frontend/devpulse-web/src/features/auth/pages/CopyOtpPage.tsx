import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Copy, ArrowLeft } from 'lucide-react';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback when clipboard permission is denied.
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CopyOtpPage() {
  useDocumentTitle('Copy Verification Code');
  const [searchParams] = useSearchParams();
  const code = (searchParams.get('code') ?? '').trim();

  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!code) {
      setCopied(false);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(() => {
          if (!cancelled) setCopied(true);
        })
        .catch(() => {
          if (!cancelled) setCopied(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleManualCopy = useCallback(async () => {
    if (!code) return;
    const ok = await copyTextToClipboard(code);
    setCopied(ok);
  }, [code]);

  const loginHref = code
    ? `/login?otp=${encodeURIComponent(code)}`
    : '/login';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center overflow-x-clip bg-[#F6EFE7] px-4 py-10 text-[#18181B]">
      <div className="w-full max-w-md rounded-3xl border border-[#E5D8CA] bg-[#FFFBF7] p-6 shadow-[0_18px_42px_-16px_rgba(86,68,50,0.18)] sm:p-8">
        <div className="mb-6 flex justify-center">
          <img
            src="/devpulse-email-logo.png"
            alt="DevPulse"
            className="h-10 w-auto object-contain"
          />
        </div>

        <h1 className="text-center font-display text-2xl font-bold tracking-tight text-[#18181B]">
          Your verification code
        </h1>
        <p className="mt-2 text-center text-sm text-[#57524B]">
          {code
            ? 'Use this one-time code to finish signing in to DevPulse.'
            : 'No verification code was found in this link.'}
        </p>

        {code ? (
          <div className="mt-6 rounded-2xl border border-[#E5D8CA] bg-[#F6EFE7] px-4 py-5 text-center">
            <div
              className="select-all font-mono text-3xl font-bold tracking-[0.28em] text-[#18181B] sm:text-4xl"
              aria-label="Verification code"
            >
              {code}
            </div>

            <div
              className="mt-3 flex min-h-6 items-center justify-center"
              role="status"
              aria-live="polite"
            >
              {copied ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A]/12 px-3 py-1 text-xs font-semibold text-[#15803D]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Code Copied
                </span>
              ) : (
                <span className="text-xs font-medium text-[#7C746A]">
                  Tap Copy Code below to copy to your clipboard
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-[#E5D8CA] bg-[#F6EFE7] px-4 py-5 text-center text-sm text-[#57524B]">
            Open the link from your DevPulse email again, or return to the sign-in
            page to request a new code.
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3">
          {code && (
            <button
              type="button"
              onClick={() => void handleManualCopy()}
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#DF521B] px-5 text-base font-semibold text-white shadow-[0_10px_24px_-8px_rgba(223,82,27,0.55)] transition-colors hover:bg-[#C84615] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DF521B]"
            >
              {copied ? (
                <>
                  <Check className="h-5 w-5" aria-hidden="true" />
                  Code Copied
                </>
              ) : (
                <>
                  <Copy className="h-5 w-5" aria-hidden="true" />
                  Copy Code
                </>
              )}
            </button>
          )}

          <Link
            to={loginHref}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#DF521B]/30 bg-[#FFFBF7] px-5 text-sm font-semibold text-[#DF521B] transition-colors hover:border-[#DF521B] hover:bg-[#F6EFE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DF521B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
