import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, ArrowRight, ArrowLeft, X } from 'lucide-react';

interface TourStep {
  title: string;
  body: string;
  target?: string;
  placement?: 'bottom' | 'top' | 'left' | 'right' | 'center';
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome to V FLOW AI Studio",
    body: "Let's take a quick 20-second tour of your workspace to help you get started with professional AI voice design and audio generation.",
    placement: 'center',
  },
  {
    title: "Main Script Editor",
    body: "This is your canvas. Write script blocks and assign custom speaker cast names. Use [Speaker]: tags or let the AI Director format it.",
    target: "#studio-editor-area",
    placement: 'right',
  },
  {
    title: "HoloCircle Quota Tracker",
    body: "Monitor your spendable VF credits in real-time. Click to view detailed free monthly allowance, premium tier perks, and paid credits.",
    target: '[data-testid="holocircle-trigger"]',
    placement: 'bottom',
  },
  {
    title: "Notification Center Feed",
    body: "Stay updated on background audio generations, credit renewals, and important system activity logs inside this glassmorphic panel.",
    target: '[data-testid="notifications-trigger"]',
    placement: 'bottom',
  },
  {
    title: "Interactive Playback Dock",
    body: "Generate full voiceovers, control audio playback, select active speaker voices, and configure premium parameters in this sleek capsule dock.",
    target: '#studio-generation-dock',
    placement: 'top',
  }
];

interface WorkspaceTourProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WorkspaceTour: React.FC<WorkspaceTourProps> = ({ isOpen, onClose }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const [cardPos, setCardPos] = useState({ top: 0, left: 0 });
  const [isPhone, setIsPhone] = useState(false);

  // Check if viewport is mobile
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkMobile = () => {
      setIsPhone(window.innerWidth <= 767);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Update target bounding client rect and positioning
  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const step = TOUR_STEPS[stepIndex];
      if (!step) return;
      
      if (!step.target || step.placement === 'center') {
        setTargetRect(null);
        return;
      }

      const element = document.querySelector(step.target);
      if (element) {
        // Scroll element into view smoothly if needed
        element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        
        const rect = element.getBoundingClientRect();
        setTargetRect({
          top: rect.top + window.scrollY,
          left: rect.left + window.scrollX,
          width: rect.width,
          height: rect.height,
        });
      } else {
        setTargetRect(null);
      }
    };

    // Delay briefly to allow transitions or layouts to settle
    const timer = setTimeout(updatePosition, 100);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
    };
  }, [stepIndex, isOpen]);

  // Compute tooltip card position relative to the target Rect
  useEffect(() => {
    if (isPhone || !targetRect) return;

    const step = TOUR_STEPS[stepIndex];
    if (!step) return;
    const cardWidth = 340;
    const cardHeight = 200; // approximate
    const gap = 16;
    let top = 0;
    let left = 0;

    const placement = step.placement || 'bottom';

    if (placement === 'bottom') {
      top = targetRect.top + targetRect.height + gap;
      left = targetRect.left + (targetRect.width - cardWidth) / 2;
    } else if (placement === 'top') {
      top = targetRect.top - cardHeight - gap;
      left = targetRect.left + (targetRect.width - cardWidth) / 2;
    } else if (placement === 'right') {
      top = targetRect.top + (targetRect.height - cardHeight) / 2;
      left = targetRect.left + targetRect.width + gap;
    } else if (placement === 'left') {
      top = targetRect.top + (targetRect.height - cardHeight) / 2;
      left = targetRect.left - cardWidth - gap;
    }

    // Edge boundaries protection
    if (left + cardWidth > window.innerWidth - 20) {
      left = window.innerWidth - cardWidth - 20;
    }
    if (left < 20) {
      left = 20;
    }
    if (top + cardHeight > window.innerHeight - 20) {
      top = window.innerHeight - cardHeight - 20;
    }
    if (top < 20) {
      top = 20;
    }

    setCardPos({ top, left });
  }, [targetRect, stepIndex, isPhone]);

  if (!isOpen) return null;

  const currentStep = TOUR_STEPS[stepIndex];
  if (!currentStep) return null;

  const handleNext = () => {
    if (stepIndex < TOUR_STEPS.length - 1) {
      setStepIndex(stepIndex + 1);
    } else {
      localStorage.setItem('vf:workspace:tour-completed', 'true');
      localStorage.removeItem('vf:is-first-signup');
      onClose();
    }
  };

  const handleBack = () => {
    if (stepIndex > 0) {
      setStepIndex(stepIndex - 1);
    }
  };

  const handleSkip = () => {
    localStorage.setItem('vf:workspace:tour-completed', 'true');
    localStorage.removeItem('vf:is-first-signup');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9990] overflow-hidden select-none">
      {/* SVG backdrop cutout mask */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-[9991]">
        <defs>
          <mask id="tour-mask-cutout">
            {/* White color keeps background masked/overlayed */}
            <rect width="100%" height="100%" fill="white" />
            {/* Black color cuts a hole in the mask */}
            {targetRect && (
              <rect
                x={targetRect.left - 6}
                y={targetRect.top - 6}
                width={targetRect.width + 12}
                height={targetRect.height + 12}
                rx={12}
                fill="black"
              />
            )}
          </mask>
        </defs>
        {/* Actual overlay overlaying the whole window except the cutout */}
        <rect
          width="100%"
          height="100%"
          fill="rgba(2, 6, 12, 0.92)"
          mask="url(#tour-mask-cutout)"
          className="pointer-events-auto"
          onClick={handleSkip}
        />
      </svg>

      {/* Glowing boundary ring around target element */}
      {targetRect && (
        <motion.div
          key={`highlight-${stepIndex}`}
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="absolute z-[9992] pointer-events-none rounded-xl border-2 border-cyan-400/80 shadow-[0_0_18px_rgba(34,211,238,0.5),_inset_0_0_10px_rgba(34,211,238,0.15)]"
          style={{
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
          }}
        />
      )}

      {/* Tour tooltips */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`step-${stepIndex}`}
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
          className="absolute z-[9995] w-[340px] max-w-[calc(100vw-32px)] rounded-2xl border border-cyan-500/20 bg-[color:var(--vf-surface)] backdrop-blur-sm p-5 text-[color:var(--vf-text)] shadow-[0_20px_50px_rgba(0,0,0,0.65),_inset_0_1px_1px_rgba(255,255,255,0.1)] flex flex-col pointer-events-auto"
          style={isPhone || !targetRect ? {
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
          } : {
            top: cardPos.top,
            left: cardPos.left,
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4.5 w-4.5 text-cyan-400 animate-pulse" />
              <span className="text-xs font-black uppercase tracking-wider text-cyan-400">V FLOW AI Tour</span>
            </div>
            <button
              onClick={handleSkip}
              className="p-1 rounded-md text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)] transition-colors"
              title="Skip Tour"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Title & Body */}
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[color:var(--vf-text)] mb-1.5 flex items-center gap-1.5">
              {currentStep.title}
            </h3>
            <p className="text-xs text-[color:var(--vf-text-muted)] leading-relaxed font-medium">
              {currentStep.body}
            </p>
          </div>

          {/* Footer Controls */}
          <div className="flex items-center justify-between pt-3.5 border-t border-white/5 mt-auto">
            {/* Step indicators */}
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === stepIndex ? 'w-4 bg-cyan-400' : 'w-1.5 bg-slate-700'
                  }`}
                />
              ))}
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2">
              {stepIndex > 0 && (
                <button
                  onClick={handleBack}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)] transition-all"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
              )}
              <button
                onClick={handleNext}
                className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-black bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 transition-all shadow-[0_0_10px_rgba(34,211,238,0.25)] hover:shadow-[0_0_15px_rgba(34,211,238,0.4)]"
              >
                <span>{stepIndex === TOUR_STEPS.length - 1 ? 'Start Designing' : 'Next'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
