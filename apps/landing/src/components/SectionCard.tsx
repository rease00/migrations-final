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
      className={`relative overflow-hidden rounded-3xl border border-white/5 bg-slate-950/40 shadow-2xl backdrop-blur-2xl ring-1 ring-white/10 transition-all duration-500 hover:ring-white/20 ${className}`}
      {...props}
    >
      {/* Subtle Inner Glow */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-br from-white/5 to-transparent opacity-50" />
      <div className="relative z-10">{children}</div>
    </div>
  );
});
