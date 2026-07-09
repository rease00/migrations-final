/**
 * StudioLeftRail — Desktop left sidebar navigation (64px).
 */
import { motion, useReducedMotion } from "motion/react";
import { useNavigate } from "react-router";
import { Mic2, Mic, BarChart3, User, Settings } from "lucide-react";

interface StudioLeftRailProps {
  isPhone: boolean;
  onOpenSettings: () => void;
}

export function StudioLeftRail({ isPhone, onOpenSettings }: StudioLeftRailProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const navigate = useNavigate();

  if (isPhone) return null;

  return (
    <aside className="hidden md:flex w-16 shrink-0 h-full bg-[color:var(--vf-surface)] border-r border-[color:var(--vf-border)]/40 flex flex-col items-center pt-4 pb-3 z-10">
      <div className="flex flex-col items-center gap-3 flex-1">
        {([
          { id: "ws-studio", icon: Mic, label: "Studio", route: "/app" },
          { id: "ws-voices", icon: Mic2, label: "Voices", route: "/app/voices" },
          { id: "ws-runs", icon: BarChart3, label: "Runs", route: "/app/runs" },
        ] as const).map((item) => {
          const isCurrent = item.id === "ws-studio";
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => { if (!isCurrent) navigate(item.route); }}
              className={`relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all cursor-pointer ${
                isCurrent
                  ? "bg-gradient-to-b from-[var(--aurora-1)]/20 to-[var(--aurora-3)]/10 text-[var(--aurora-2)] border border-[var(--aurora-2)]/25 shadow-[0_0_12px_rgba(56,232,208,0.08)]"
                  : "text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)]"
              }`}
              title={item.label}
            >
              <item.icon className="h-5 w-5" />
              <span className="vf-rail-label">{item.label}</span>
              {isCurrent && (
                <motion.div
                  layoutId="wsRailActive"
                  className="absolute left-0 w-0.5 h-6 bg-[var(--aurora-2)] rounded-r"
                  transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col items-center gap-2 mt-auto">
        <button
          type="button"
          onClick={() => navigate("/app/profile")}
          className="flex flex-col items-center justify-center h-10 w-10 rounded-xl text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)] transition-all cursor-pointer"
          title="Account"
        >
          <User className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex flex-col items-center justify-center h-10 w-10 rounded-xl text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)] transition-all cursor-pointer"
          title="Settings"
        >
          <Settings className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
