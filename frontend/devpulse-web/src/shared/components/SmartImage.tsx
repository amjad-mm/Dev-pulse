import React, { useState } from 'react';
import { ImageOff, User } from 'lucide-react';

interface SmartImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackText?: string;
  fallbackIcon?: string;
  fallbackBg?: string;
}

const FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
      <rect width="120" height="120" rx="16" fill="#EBE4FF"/>
      <circle cx="60" cy="46" r="18" fill="#4C1D95" fill-opacity="0.25"/>
      <path d="M28 98c4-18 18-28 32-28s28 10 32 28" fill="#4C1D95" fill-opacity="0.25"/>
    </svg>`,
  );

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt = '',
  className = '',
  fallbackIcon,
  fallbackBg,
  ...props
}) => {
  const [failed, setFailed] = useState(false);

  if ((failed || !src) && fallbackIcon) {
    return (
      <div
        className={`flex items-center justify-center ${fallbackBg ?? 'bg-lavender text-on-lavender'} ${className}`}
        aria-label={alt}
      >
        {fallbackIcon === 'person' ? (
          <User className="h-5 w-5" aria-hidden="true" />
        ) : (
          <ImageOff className="h-5 w-5" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <img
      src={failed || !src ? FALLBACK_SVG : src}
      alt={alt}
      onError={() => setFailed(true)}
      className={className}
      {...props}
    />
  );
};
