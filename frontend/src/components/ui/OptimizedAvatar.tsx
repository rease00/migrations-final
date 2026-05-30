'use client';

import React, { useCallback, useState } from 'react';

interface OptimizedAvatarProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | null | undefined;
  alt: string;
  fallback?: React.ReactNode; // Fallback when no image or load fails
  containerClassName?: string;
  quality?: number;
}

/**
 * Optimized avatar image component with standard img tag
 */
export const OptimizedAvatar: React.FC<OptimizedAvatarProps> = ({
  src,
  alt,
  fallback = '?',
  containerClassName = '',
  className = 'h-full w-full object-cover',
  width = 40,
  height = 40,
  quality,
  ...props
}) => {
  const [imageError, setImageError] = useState(false);

  const handleError = useCallback(() => {
    setImageError(true);
  }, []);

  return (
    <div className={containerClassName}>
      {!imageError && src ? (
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          className={className}
          onError={handleError}
          loading="lazy"
          {...props}
        />
      ) : (
        fallback
      )}
    </div>
  );
};
