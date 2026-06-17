import React from "react";

type BrandSize = "sm" | "md" | "lg" | "hero";
type BrandTone = "light" | "dark";

interface BrandLogoProps {
  size?: BrandSize;
  tone?: BrandTone;
  showWordmark?: boolean;
  className?: string;
}

const BRAND_LOGO_SRC = "/brand-logo.svg";
const BRAND_LOGO_ALT = "V-Flow AI logo";

const SIZE_MAP: Record<
  BrandSize,
  {
    mark: string;
    title: string;
    subtitle: string;
    gap: string;
  }
> = {
  sm: {
    mark: "h-9 w-9",
    title: "text-base",
    subtitle: "text-xs tracking-[0.18em]",
    gap: "gap-2",
  },
  md: {
    mark: "h-11 w-11",
    title: "text-xl",
    subtitle: "text-[12px] tracking-[0.2em]",
    gap: "gap-3",
  },
  lg: {
    mark: "h-14 w-14",
    title: "text-3xl",
    subtitle: "text-[12px] tracking-[0.22em]",
    gap: "gap-3.5",
  },
  hero: {
    mark: "h-[15rem] w-[15rem]",
    title: "text-3xl",
    subtitle: "text-[12px] tracking-[0.22em]",
    gap: "gap-4",
  },
};

export const BrandLogo = React.memo(function BrandLogo({
  size = "md",
  tone = "dark",
  showWordmark = true,
  className = "",
}: BrandLogoProps) {
  const spec = SIZE_MAP[size];
  const titleToneClass = tone === "light" ? "text-slate-100" : "text-slate-900";
  const subtitleToneClass =
    tone === "light" ? "text-slate-400" : "text-slate-500";

  return (
    <div
      className={`inline-flex items-center ${spec.gap} ${className}`}
      data-testid="brand-logo"
    >
      <img
        src={BRAND_LOGO_SRC}
        alt={BRAND_LOGO_ALT}
        width={240}
        height={240}
        data-testid="brand-logo-mark"
        className={`vf-brand-mark vf-brand-mark--live relative inline-block shrink-0 ${spec.mark} object-contain select-none`}
        draggable={false}
        loading="eager"
        fetchPriority="high"
        decoding="sync"
      />
      {showWordmark && (
        <span
          className="flex min-w-0 flex-col leading-none"
          data-testid="brand-logo-wordmark"
        >
          <span
            className={`truncate ${spec.title} font-extrabold tracking-tight ${titleToneClass}`}
          >
            V-Flow AI
          </span>
          <span
            className={`mt-1 truncate font-mono font-bold uppercase ${spec.subtitle} ${subtitleToneClass}`}
          >
            AI Voice Studio
          </span>
        </span>
      )}
    </div>
  );
});
