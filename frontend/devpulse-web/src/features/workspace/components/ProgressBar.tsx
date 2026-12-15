interface ProgressBarProps {
  value: number;
  label?: string;
  tone?: 'dark' | 'mint';
}

export function ProgressBar({
  value,
  label,
  tone = 'dark',
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <span className="font-label-sm text-secondary-text">{label}</span>
          <span className="font-label-sm text-primary-text tabular-nums">
            {Math.round(clamped)}%
          </span>
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-light-surface-subtle"
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Project progress'}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${
            tone === 'mint' ? 'bg-green' : 'bg-dark-card'
          }`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
