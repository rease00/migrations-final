import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, Sun, Monitor, Moon, Type } from 'lucide-react';
import { UI_BRAND_THEME_CONFIGS, UI_BRAND_THEME_ORDER, type UiBrandThemeId } from '@/shared/theme/brandThemes';
import type { UiTheme } from '@/app/workspace/studioTypes';
import { useWorkspaceViewport } from '@/shared/ui/useWorkspaceViewport';

interface AppearancePopoverProps {
  open: boolean;
  onClose: () => void;
  rightPanelOpen?: boolean;
  isDarkUi: boolean;
  uiTheme: UiTheme;
  setUiTheme: (theme: UiTheme | ((prev: UiTheme) => UiTheme)) => void;
  uiBrandTheme: UiBrandThemeId;
  setUiBrandTheme: (theme: UiBrandThemeId) => void;
  uiFontScale: number;
  setUiFontScale: (scale: number) => void;
  resolvedTheme: string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const themeIcons = {
  dark: Moon,
  light: Sun,
  system: Monitor,
} as const;

const brandColors: Record<UiBrandThemeId, string[]> = {
  vflow: ['#47d6ca', '#4f7cff', '#f3b86b'],
  neon: ['#22d3ee', '#8b5cf6', '#ec4899'],
  aurora: ['#38e8d0', '#4f7cff', '#ffb76b'],
  sunset: ['#fb7185', '#fb923c', '#a78bfa'],
  emerald: ['#34d399', '#10b981', '#22d3ee'],
};

function AppearancePanel({ isDarkUi, uiTheme, setUiTheme, uiBrandTheme, setUiBrandTheme, uiFontScale, setUiFontScale, resolvedTheme, showToast }: AppearancePopoverProps) {
  return (
    <div className="p-4 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--vf-text)]">
          Appearance
        </span>
        <span className="text-[9px] text-[color:var(--vf-text-muted)]">
          {uiTheme === 'system' ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` : uiTheme === 'dark' ? 'Dark' : 'Light'} · {UI_BRAND_THEME_CONFIGS[uiBrandTheme].label}
        </span>
      </div>

      {/* Interface Theme */}
      <div>
        <div className="flex bg-black/10 dark:bg-white/5 p-1 rounded-xl gap-1">
          {(['dark', 'system', 'light'] as const).map((mode) => {
            const active = uiTheme === mode;
            const Icon = themeIcons[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setUiTheme(mode)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-[10px] font-bold rounded-lg capitalize transition-all cursor-pointer border ${
                  active
                    ? 'bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/30'
                    : 'text-[color:var(--vf-text-muted)] border-transparent hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]'
                }`}
              >
                <Icon size={13} />
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Palette */}
      <div>
        <div className="mb-3 text-[10px] font-bold uppercase tracking-widest text-[color:var(--vf-text)]">
          Color Palette
        </div>
        <div className="flex gap-3 justify-between">
          {UI_BRAND_THEME_ORDER.map((brandId) => {
            const theme = UI_BRAND_THEME_CONFIGS[brandId];
            const active = uiBrandTheme === brandId;
            const colors = brandColors[brandId] || ['#3b82f6'];
            return (
              <button
                key={brandId}
                type="button"
                onClick={() => {
                  setUiBrandTheme(brandId);
                  showToast(`Switched to ${theme.label}`, 'success');
                }}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <div
                  className={`w-10 h-10 rounded-full border-2 transition-all flex items-center justify-center ${
                    active
                      ? 'border-[color:var(--vf-accent-primary)] shadow-[0_0_12px_var(--vf-accent-primary-glow)] scale-105'
                      : 'border-transparent group-hover:border-white/20 group-hover:scale-105'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]}, ${colors[2]})`,
                  }}
                >
                  {active && (
                    <div className="w-2 h-2 rounded-full bg-white shadow-md" />
                  )}
                </div>
                <span className={`text-[9px] font-semibold ${active ? 'text-[color:var(--vf-accent-primary)]' : 'text-[color:var(--vf-text-muted)] group-hover:text-[color:var(--vf-text)]'}`}>
                  {theme.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* UI Scale */}
      <div>
        <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[color:var(--vf-text)]">
          <span className="flex items-center gap-1.5"><Type size={12} /> Scale</span>
          <span className="text-[color:var(--vf-accent-primary)]">{Math.round(uiFontScale * 100)}%</span>
        </div>
        <div className="grid grid-cols-5 gap-1 bg-black/10 dark:bg-white/5 p-1 rounded-xl">
          {([0.8, 0.9, 1.0, 1.1, 1.2] as const).map((scale) => {
            const active = Math.abs(uiFontScale - scale) < 0.05;
            return (
              <button
                key={scale}
                type="button"
                onClick={() => setUiFontScale(scale)}
                className={`py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer border ${
                  active
                    ? 'bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/30'
                    : 'text-[color:var(--vf-text-muted)] border-transparent hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]'
                }`}
              >
                {Math.round(scale * 100)}%
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export const AppearancePopover: React.FC<AppearancePopoverProps> = (props) => {
  const { open, onClose, rightPanelOpen } = props;
  const { isPhone } = useWorkspaceViewport();
  const panelRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const rightOffset = rightPanelOpen ? 'calc(26rem + 0.5rem)' : '1rem';

  useEffect(() => {
    if (!open || !isPhone) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open, isPhone]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.15 }}
            className="fixed inset-0 z-50 bg-black/60"
            onClick={onClose}
          />

          {isPhone ? (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              transition={prefersReducedMotion ? { duration: 0.1 } : { type: 'spring', bounce: 0, duration: 0.3 }}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] shadow-2xl"
            >
              <div className="sticky top-0 flex items-center justify-between px-4 pt-3 pb-2 bg-[color:var(--vf-surface)] border-b border-[color:var(--vf-border)]/40">
                <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--vf-text)]">Appearance</span>
                <button
                  onClick={onClose}
                  className="p-1 rounded-lg hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <AppearancePanel {...props} />
            </motion.div>
          ) : (
            <motion.div
              ref={panelRef}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
              transition={prefersReducedMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 400, damping: 30 }}
              style={{ right: rightOffset }}
              className="fixed top-[60px] z-50 w-[320px] rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 pt-3 pb-0">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--vf-text-muted)]">
                  Quick Appearance
                </span>
                <button
                  onClick={onClose}
                  className="p-1 rounded-lg hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <AppearancePanel {...props} />
            </motion.div>
          )}
        </>
      )}
    </AnimatePresence>
  );
};
