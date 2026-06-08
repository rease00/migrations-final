import { WifiOff } from "lucide-react";
import { useState, useEffect } from "react";
import { Button } from "@/ui/Button";

export function OfflinePageRoute() {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const handler = () => window.location.reload();
    window.addEventListener("online", handler);
    return () => window.removeEventListener("online", handler);
  }, []);

  const handleRetry = () => {
    setRetrying(true);
    if (navigator.onLine) {
      window.location.reload();
    } else {
      setTimeout(() => setRetrying(false), 2000);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-4 text-center">
      <WifiOff className="h-16 w-16 text-vf-text-muted" />
      <h1 className="text-2xl font-semibold text-vf-text">You are offline</h1>
      <p className="max-w-md text-sm text-vf-text-muted">
        Your internet connection was lost. V Flow AI needs a network connection to work.
        We'll automatically reconnect when you're back online.
      </p>
      <Button onClick={handleRetry} disabled={retrying}>
        {retrying ? "Checking..." : "Try Again"}
      </Button>
    </div>
  );
}
