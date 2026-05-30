"use client";

import React, { Suspense, useCallback, useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, Loader2, PenSquare, Sparkles, ArrowLeftRight, Mic } from "lucide-react";
import { toast } from "sonner";
import { useUser } from "@/features/auth/context/UserContext";
import { BillingModal } from "../../features/billing/components/BillingModal";
import { useUiV2Surface } from "../../features/feature-flags/useUiV2Surface";
import type { GenerationSettings } from "@/types";

/* ── lazy-loaded heavy components ──────────────────── */

const LibraryHubV2 = React.lazy(() =>
  import("../../features/library/v2/LibraryHubV2").then((m) => ({
    default: m.LibraryHubV2,
  })),
);

const NovelBookPlatform = React.lazy(() =>
  import("../../features/novel/components/NovelBookPlatform").then((m) => ({
    default: m.NovelBookPlatform,
  })),
);

/* ── sensible defaults for standalone usage ──────── */

const DEFAULT_NOVEL_SETTINGS: GenerationSettings = {
  voiceId: "en-US-Neural2-D",
  speed: 1,
  pitch: "Medium",
  language: "en-US",
  engine: "PRIME",
  helperProvider: "GEMINI",
  };

/* ── page component ──────────────────────────────── */

export function NovelAppPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const isV2 = useUiV2Surface(user?.uid, "library");

  const [isBillingModalOpen, setIsBillingModalOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('billing_open') === '1' || params.has('billing_open');
    }
    return false;
  });

  const handleCloseBillingModal = useCallback(() => {
    setIsBillingModalOpen(false);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('billing_open')) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('billing_open');
        navigate(`${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`, { replace: true });
      }
    }
  }, [navigate]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('billing_open') === '1' || params.has('billing_open')) {
      setIsBillingModalOpen(true);
    }
  }, []);

  const handleOpenBillingModal = useCallback(() => {
    setIsBillingModalOpen(true);
  }, []);

  const handleToast = useCallback(
    (msg: string, type?: "success" | "error" | "info") => {
      if (type === "error") toast.error(msg);
      else if (type === "success") toast.success(msg);
      else toast(msg);
    },
    [],
  );

  const handleSwitchToStudio = useCallback(
    (content: string, _title?: string) => {
      const draft = String(content || '').trim();
      if (draft) {
        try {
          localStorage.setItem('vf_studio_draft_text', draft);
        } catch { /* ignore */ }
      }
      navigate("/app/studio");
    },
    [navigate],
  );

  return (
    <div className="flex flex-col h-full bg-transparent text-white overflow-hidden">
      {/* ── Main content area ─────────────────────── */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        <Suspense
          fallback={
            <div className="flex items-center justify-center h-full gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
              <span className="text-xs font-bold uppercase tracking-widest text-white/30">
                Loading Library
              </span>
            </div>
          }
        >
          {isV2 ? (
            <LibraryHubV2 />
          ) : (
            <NovelBookPlatform
              settings={DEFAULT_NOVEL_SETTINGS}
              onToast={handleToast}
              onSwitchToStudio={handleSwitchToStudio}
              embeddedMode={false}
            />
          )}
        </Suspense>
      </main>
      <BillingModal isOpen={isBillingModalOpen} onClose={handleCloseBillingModal} source="novels" />
    </div>
  );
}
