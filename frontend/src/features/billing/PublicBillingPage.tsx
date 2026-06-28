import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingCenter } from './center';

export function PublicBillingPage() {
  const userCtx = useOptionalUser();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (userCtx?.isAuthenticated) {
      // Redirect authenticated users to workspace with billing modal
      navigate(`/app/studio?billing_open=1`, { replace: true });
    }
  }, [userCtx?.isAuthenticated, userCtx?.authReady, navigate]);

  return (
    <div>
      {/* Back to Home link at top */}
      <div className="mx-auto max-w-6xl px-4 pt-4">
        <a
          href="/landing"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </a>
      </div>
      <BillingCenter
        mode="public"
        isAuthenticated={Boolean(userCtx?.isAuthenticated)}
        billingCountry={userCtx?.stats?.billingCountry}
      />
    </div>
  );
}
