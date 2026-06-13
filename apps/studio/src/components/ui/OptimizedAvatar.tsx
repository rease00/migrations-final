import React, { useCallback, useMemo, useState } from 'react';
import { cfImage } from '@/lib/cfImage';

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

  const optimizedSrc = useMemo(
    () => cfImage(src, { width: typeof width === 'number' ? width : 80, quality: quality ?? 80 }),
    [src, width, quality],
  );

  return (
    <div className={containerClassName}>
      {!imageError && optimizedSrc ? (
        <img
          src={optimizedSrc}
          alt={alt}
          width={width}
          height={height}
          className={className}
          onError={handleError}
          loading="lazy"
          decoding="async"
          {...props}
        />
      ) : (
        fallback
      )}
    </div>
  );
};
