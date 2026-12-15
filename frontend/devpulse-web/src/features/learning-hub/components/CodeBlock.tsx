interface CodeBlockProps {
  code: string;
  label?: string;
  className?: string;
}

export function CodeBlock({
  code,
  label = 'Code snippet',
  className = '',
}: CodeBlockProps) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-white/10 bg-dark-card text-white ${className}`}
    >
      <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5 font-code text-[10.5px] uppercase tracking-[0.09em] text-white/55">
        <span
          className="material-symbols-outlined text-[15px]"
          aria-hidden="true"
        >
          code
        </span>
        {label}
      </div>
      <div
        className="lh-code-scroll overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70"
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        <pre className="min-w-max p-4 font-code text-[12.5px] leading-[1.7] text-white/90">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
