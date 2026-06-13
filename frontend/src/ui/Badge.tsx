import React, { type HTMLAttributes } from "react";
import { cn } from "./cn";

type BadgeVariant = "default" | "success" | "warning" | "danger" | "aurora";
type BadgeSize = "sm" | "md";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: "bg-[var(--glass-bg-2)] text-[var(--vf-color-text-muted)]",
  success: "bg-[var(--vf-color-success,#10b981)]/15 text-[var(--vf-color-success,#10b981)]",
  warning: "bg-[var(--vf-color-warning,#f59e0b)]/15 text-[var(--vf-color-warning,#f59e0b)]",
  danger: "bg-[var(--vf-color-error,#ef4444)]/15 text-[var(--vf-color-error,#ef4444)]",
  aurora: "aurora-bg text-white",
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: "px-1.5 py-0.5 text-xs",
  md: "px-2 py-0.5 text-xs",
};

export const Badge = React.memo(function Badge({
  variant = "default",
  size = "md",
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium leading-none transition-colors duration-200",
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
});
