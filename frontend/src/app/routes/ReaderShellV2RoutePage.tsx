
import React, { Suspense, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { ReaderShellV2 } from "@/features/reader/v2/ReaderShellV2";

/**
 * ReaderShellV2RoutePage — bare-bones route wrapper for the standalone
 * AI-narration reader. This complements the existing `reader-route.tsx`
 * (which renders the in-book `ReaderView` for `/library/:bookId/read`).
 *
 * The shell renders the demo text by default; the import button surfaces
 * the user's own text/EPUB. The `paid` prop is currently false until
 * billing state is wired through React Router loaders; that is the
 * intended extension point.
 */
export function ReaderShellV2RoutePage() {
  const [paid, setPaid] = useState(false);

  // Future: read billing plan from React Router loader and pass `paid={true}`
  // for users with active subscriptions. For now we keep it as a state slot
  // so the surrounding chrome (Import vs Upgrade button) is already wired.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('paid') === '1') {
      setPaid(true);
    }
  }, []);

  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-[100dvh] items-center justify-center"
          style={{ background: 'var(--vf-bg, #05060a)' }}
        >
          <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
        </div>
      }
    >
      <ReaderShellV2 paid={paid} />
    </Suspense>
  );
}
