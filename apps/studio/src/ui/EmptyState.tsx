import { type ReactNode } from "react";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 py-14 px-6 text-center",
        "rounded-2xl border border-[var(--vf-border)]/30 bg-[var(--vf-surface)]/50",
        className,
      )}
    >
      {icon && (
        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-[var(--vf-surface-2)] text-[var(--vf-color-text-muted)] [&>svg]:h-7 [&>svg]:w-7">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-[var(--vf-color-text)]">
        {title}
      </h3>
      {description && (
        <p className="max-w-xs text-sm text-[var(--vf-color-text-muted)] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
