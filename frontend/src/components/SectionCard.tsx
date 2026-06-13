import React from "react";

interface SectionCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export const SectionCard = React.memo(function SectionCard({
  children,
  className = "",
  ...props
}: SectionCardProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] shadow-2xl ring-1 ring-[color:var(--vf-border)]/30 transition-all duration-500 hover:ring-white/20 ${className}`}
      {...props}
    >
      {/* Subtle Inner Glow */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-br from-white/5 to-transparent opacity-50" />
      <div className="relative z-10">{children}</div>
    </div>
  );
});
