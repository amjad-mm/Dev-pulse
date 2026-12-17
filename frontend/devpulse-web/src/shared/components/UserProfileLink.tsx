import type { MouseEventHandler, ReactNode } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';

export interface UserProfileLinkProps {
  userId?: string | null;
  /** Visible identity content (avatar, name, or both). */
  content: ReactNode;
  /** Optional non-interactive content fallback; defaults to `content`. */
  fallbackContent?: ReactNode;
  className?: string;
  title?: string;
  ariaLabel?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

export function userProfilePath(userId: string): string {
  return `/profile/${encodeURIComponent(userId)}`;
}

/**
 * Links a real user identity to its read-only public profile.
 *
 * Renders plain text when the UUID is missing and intentionally does not add
 * any interactive wrapper around children, so it can safely wrap existing
 * avatars or names without creating nested controls.
 */
export function UserProfileLink({
  userId,
  content,
  fallbackContent,
  className,
  title,
  ariaLabel,
  onClick,
}: UserProfileLinkProps) {
  const inRouter = useInRouterContext();
  const normalizedId = userId?.trim();
  if (normalizedId && !inRouter) {
    return (
      <a
        href={userProfilePath(normalizedId)}
        className={className}
        title={title}
        aria-label={ariaLabel}
        onClick={onClick}
      >
        {content}
      </a>
    );
  }

  if (!normalizedId) {
    return (
      <span className={className} title={title}>
        {fallbackContent ?? content}
      </span>
    );
  }

  return (
    <Link
      to={userProfilePath(normalizedId)}
      className={className}
      title={title}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      {content}
    </Link>
  );
}
