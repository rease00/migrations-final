/**
 * StudioMobileNav — Mobile navigation drawer (portaled AnimatePresence).
 */
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { useNavigate } from "react-router";
import { Sparkles, Mic2, BarChart3, Mic, User, X } from "lucide-react";

interface StudioMobileNavProps {
  isPhone: boolean;
  isMobileMenuOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS = [
  { id: "ws-studio", icon: Mic, label: "Studio Dashboard", route: "/app" },
  { id: "ws-voices", icon: Mic2, label: "Voice Library", route: "/app/voices" },
  { id: "ws-runs", icon: BarChart3, label: "Runs & Analytics", route: "/app/runs" },
] as const;

export function StudioMobileNav({ isPhone, isMobileMenuOpen, onClose }: StudioMobileNavProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const navigate = useNavigate();

  if (!isPhone) return null;

  return (
    <AnimatePresence>
      {isMobileMenuOpen && (
        <>
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 z-50"
          />
          <motion.aside
            initial={shouldReduceMotion ? { x: 0 } : { x: "-100%" }}
            animate={{ x: 0 }}
            exit={shouldReduceMotion ? { x: 0 } : { x: "-100%" }}
            transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.35 }}
            className="fixed top-0 left-0 h-full w-64 bg-[color:var(--vf-surface)] border-r border-[color:var(--vf-border)]/40 z-50 flex flex-col p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-cyan-400 animate-pulse" aria-hidden="true" />
                <span className="font-bold text-sm tracking-wider bg-gradient-to-r from-cyan-400 to-indigo-400 bg-clip-text text-transparent">V-Flow AI</span>
              </div>
              <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition">
                <X size={18} />
              </button>
            </div>
            <nav className="flex flex-col gap-2 flex-1">
              {NAV_ITEMS.map((item) => {
                const isCurrent = item.id === "ws-studio";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { onClose(); if (!isCurrent) navigate(item.route); }}
                    className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-gradient-to-r from-cyan-500/20 to-indigo-500/10 text-cyan-400 border border-cyan-500/25 shadow-md"
                        : "text-[color:var(--vf-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)]"
                    }`}
                  >
                    <item.icon className="h-5 w-5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[color:var(--vf-border)]/40 pt-4 flex flex-col gap-2 mt-auto">
              <button
                type="button"
                onClick={() => { onClose(); navigate("/app/profile"); }}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-[color:var(--vf-text-muted)] hover:bg-white/5 transition-all cursor-pointer"
              >
                <User className="h-5 w-5" aria-hidden="true" />
                <span>Account Profile</span>
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
