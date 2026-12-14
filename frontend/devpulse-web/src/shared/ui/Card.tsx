import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface CardProps {
  title?: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}

export function Card({ title, description, children, className }: CardProps) {
  return (
    <section
      className={cn(
        'rounded-xl border border-slate-800 bg-slate-900/70 p-5 shadow-sm',
        className,
      )}
    >
      {title && <h2 className="text-base font-semibold text-slate-100">{title}</h2>}
      {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
      {children && <div className={title || description ? 'mt-4' : ''}>{children}</div>}
    </section>
  );
}
