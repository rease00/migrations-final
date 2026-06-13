
import { forwardRef, useMemo, type HTMLAttributes } from "react";
import { cn } from "./cn";
import { cfImage } from "@/lib/cfImage";

type AvatarSize = "sm" | "md" | "lg" | "xl";

export interface AvatarProps extends HTMLAttributes<HTMLDivElement> {
  src?: string | null;
  alt?: string;
  size?: AvatarSize;
  fallback?: string;
}

const sizeClasses: Record<AvatarSize, string> = {
  sm: "h-7 w-7 text-xs",
  md: "h-9 w-9 text-sm",
  lg: "h-11 w-11 text-base",
  xl: "h-14 w-14 text-lg",
};

export const Avatar = forwardRef<HTMLDivElement, AvatarProps>(function Avatar(
  { src, alt, size = "md", fallback, className, ...rest },
  ref,
) {
  const initials =
    fallback ??
    (alt
      ?.split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ??
      "?");

  const avatarWidth = size === "xl" ? 224 : size === "lg" ? 176 : size === "md" ? 144 : 112;
  const cssSize = size === "xl" ? 56 : size === "lg" ? 44 : size === "md" ? 36 : 28;
  const optimizedSrc = useMemo(
    () => (src ? cfImage(src, { width: avatarWidth, quality: 80, fit: "cover" }) : ""),
    [src, avatarWidth],
  );

  return (
    <div
      ref={ref}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
        "bg-[var(--glass-bg-2)] text-[var(--vf-color-text-muted)] font-medium",
        sizeClasses[size],
        className,
      )}
      {...rest}
    >
      {optimizedSrc ? (
        <img
          src={optimizedSrc}
          alt={alt ?? ""}
          width={cssSize}
          height={cssSize}
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
});
