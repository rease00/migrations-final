/**
 * ClientOnly — renders children only after hydration (client-side).
 *
 * During SSR the fallback (or null) is rendered. Once the client hydrates,
 * the effect fires and the real children are rendered.
 *
 * This is the safe way to wrap React.lazy() or browser-API-dependent
 * components that would crash during streaming SSR.
 */
import { useEffect, useState, type ReactNode } from "react";

interface ClientOnlyProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export function ClientOnly({ children, fallback = null }: ClientOnlyProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return mounted ? <>{children}</> : <>{fallback}</>;
}
