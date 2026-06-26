import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingCenter } from './center';

export function PublicBillingPage() {
  const userCtx = useOptionalUser();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (userCtx?.isAuthenticated) {
      // Preserve search parameters (like tab, resumeCheckout, etc.)
      navigate(`/app/billing${location.search}`, { replace: true });
    }
  }, [userCtx?.isAuthenticated, userCtx?.authReady, location.search, navigate]);

  return (
    <BillingCenter
      mode="public"
      isAuthenticated={Boolean(userCtx?.isAuthenticated)}
      billingCountry={userCtx?.stats?.billingCountry}
    />
  );
}
