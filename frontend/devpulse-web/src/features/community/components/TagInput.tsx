import { useState, type KeyboardEvent } from 'react';

interface TagInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  disabled?: boolean;
  maxItems?: number;
  maxLength?: number;
  ariaLabel?: string;
}

export function normalizeTagInput(raw: string): string {
  return raw
    .trim()
    .replace(/,+$/, '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function hasDuplicateTag(items: string[], candidate: string): boolean {
  const key = candidate.trim().toLowerCase();
  return items.some((item) => item.trim().toLowerCase() === key);
}

const CHIP_CLASS =
  'dp-inset inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-label-sm text-[var(--dp-text)]';

export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = 'Add a tag and press Enter',
  disabled = false,
  maxItems = 20,
  maxLength = 50,
  ariaLabel = 'Add tag',
}: TagInputProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addTag = (raw: string) => {
    const cleaned = normalizeTagInput(raw);
    if (!cleaned) return;
    if (cleaned.length > maxLength) {
      setError(`Each tag must be ${maxLength} characters or fewer.`);
      return;
    }
    if (hasDuplicateTag(value, cleaned)) {
      setError(null);
      setDraft('');
      return;
    }
    if (value.length >= maxItems) {
      setError(`You can add up to ${maxItems} tags.`);
      return;
    }
    setError(null);
    onChange([...value, cleaned]);
    setDraft('');
  };

  const removeTag = (tag: string) => {
    setError(null);
    onChange(value.filter((item) => item !== tag));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(draft);
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };

  const availableSuggestions = suggestions.filter(
    (suggestion) => !hasDuplicateTag(value, suggestion),
  );

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span key={tag} className={CHIP_CLASS}>
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                disabled={disabled}
                aria-label={`Remove ${tag}`}
                className="text-[var(--dp-text-secondary)] transition-colors hover:text-[var(--dp-text)] disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  close
                </span>
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || value.length >= maxItems}
          maxLength={maxLength + 10}
          aria-label={ariaLabel}
          className="dp-input min-w-0 flex-1 rounded-xl px-3.5 py-2 font-body-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => addTag(draft)}
          disabled={disabled || !draft.trim() || value.length >= maxItems}
          className="dp-inset h-9 shrink-0 rounded-full px-4 font-label-sm text-[var(--dp-text)] transition-colors hover:border-[color:var(--dp-accent-border)] disabled:opacity-60"
        >
          Add
        </button>
      </div>

      {error && (
        <p role="alert" className="font-label-sm text-[color:var(--dp-danger)]">
          {error}
        </p>
      )}

      {availableSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-label-sm text-[var(--dp-text-secondary)]">
            Suggestions:
          </span>
          {availableSuggestions.slice(0, 18).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addTag(suggestion)}
              disabled={disabled || value.length >= maxItems}
              className="rounded-full border border-dashed border-[color:var(--dp-inset-border)] px-2.5 py-0.5 font-label-sm text-[var(--dp-text-secondary)] transition-colors hover:border-[color:var(--dp-accent-border)] hover:text-[color:var(--dp-accent)] disabled:opacity-60"
            >
              + {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
