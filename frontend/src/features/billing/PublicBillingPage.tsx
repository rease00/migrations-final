import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingSurface } from './surface/BillingSurface';

export function PublicBillingPage() {
  const userCtx = useOptionalUser();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (userCtx?.isAuthenticated) {
      const params = new URLSearchParams(location.search);
      const source = params.get('source');
      const isNovels = source === 'novels';
      const targetPath = isNovels ? '/app/library/billing' : '/app/billing';

      // Preserve search parameters (like tab, resumeCheckout, etc.)
      navigate(`${targetPath}${location.search}`, { replace: true });
    }
  }, [userCtx?.isAuthenticated, userCtx?.authReady, location.search, navigate]);

  return (
    <BillingSurface
      mode="public"
      returnPath="/billing"
      appBuyUrl="/app/billing"
      homeUrl="/"
      isAuthenticated={Boolean(userCtx?.isAuthenticated)}
    />
  );
}
