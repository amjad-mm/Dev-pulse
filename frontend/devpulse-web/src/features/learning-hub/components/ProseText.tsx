import { Fragment } from 'react';

interface ProseTextProps {
  text: string;
  className?: string;
}

/**
 * Renders question and answer prose with lightweight inline-code styling for
 * backtick-wrapped spans. Output remains plain text otherwise; no HTML is
 * injected and no rich-text dependency is required.
 */
export function ProseText({ text, className = '' }: ProseTextProps) {
  const segments = text.split(/(`[^`\n]+`)/g);

  return (
    <p className={`whitespace-pre-wrap break-words ${className}`}>
      {segments.map((segment, index) => {
        if (
          segment.length > 2 &&
          segment.startsWith('`') &&
          segment.endsWith('`')
        ) {
          return (
            <code
              key={index}
              className="rounded-[4px] border border-border bg-light-surface-subtle px-1 py-0.5 font-code text-[0.86em] leading-normal text-primary-text"
            >
              {segment.slice(1, -1)}
            </code>
          );
        }
        return <Fragment key={index}>{segment}</Fragment>;
      })}
    </p>
  );
}
