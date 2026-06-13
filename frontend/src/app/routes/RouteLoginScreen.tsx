import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate, useRouteLoaderData } from 'react-router';

import { APP_ROUTE_PATHS, resolveSafeInternalNextPath, type AuthRouteMode } from '../navigation';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { useUser } from '@/features/auth/context/UserContext';
import FuturisticAuthScreen from '@/components/auth/FuturisticAuthScreen';
import type { RootLoaderData } from '../../../app/root';

interface RouteLoginScreenProps {
  initialMode?: AuthRouteMode;
  nextPath?: string | null;
}

export function RouteLoginScreen({ initialMode, nextPath }: RouteLoginScreenProps) {
  const navigate = useNavigate();
  const rootData = useRouteLoaderData<RootLoaderData>('root');
  const turnstileSiteKey = rootData?.turnstileSiteKey;
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, requestPasswordReset } = useUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode || 'login');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [verificationLink, setVerificationLink] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>('');

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem('vf_saved_login_email');
      if (savedEmail) {
        setEmail(savedEmail);
      }
    } catch (e) {
      // Ignore localStorage errors (e.g. security block or incognito mode)
    }
  }, []);

  const safeNextPath = useMemo(
    () => resolveSafeInternalNextPath(nextPath, APP_ROUTE_PATHS.studio) || APP_ROUTE_PATHS.studio,
    [nextPath],
  );

  const handleEmailSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'signup' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    // Collect Turnstile token from the rendered widget if not already set via callback.
    // Falls back to turnstile.getResponse() for the auto-rendered widget.
    let effectiveToken = turnstileToken;
    if (!effectiveToken && typeof (window as any).turnstile?.getResponse === 'function') {
      try {
        const response = (window as any).turnstile.getResponse();
        if (response) effectiveToken = response;
      } catch {
        // Turnstile API not yet ready — proceed without token (server will reject).
      }
    }

    setIsLoading(true);
    let authSucceeded = false;
    try {
      const result = mode === 'signup'
        ? await signUpWithEmail(email, password, displayName, effectiveToken)
        : await signInWithEmail(email, password, effectiveToken);

      if (!result.ok) {
        const message = sanitizeUiText(result.error || 'Please check your details and try again.');
        if ('requiresEmailVerification' in result && result.requiresEmailVerification) {
          setInfoMsg(message);
          return;
        }
        setErrorMsg(message);
        const provisioningHint = 'provisioningHint' in result ? String(result.provisioningHint || '').trim() : '';
        if (provisioningHint) {
          setErrorMsg(`${message} ${sanitizeUiText(provisioningHint)}`);
        }
        return;
      }

      if (mode === 'signup' && 'requiresEmailVerification' in result && result.requiresEmailVerification) {
        setMode('login');
        const verifyToken = 'verificationToken' in result ? result.verificationToken : null;
        if (verifyToken) {
          const verifyUrl = `${window.location.origin}/api/auth/verify-email?token=${verifyToken}`;
          setVerificationLink(verifyUrl);
        }
        setInfoMsg('Account created. Verify your email before signing in.');
        setPassword('');
        setIsLoading(false);
        return;
      }

      authSucceeded = true;

      setInfoMsg(mode === 'signup' ? 'Account created successfully.' : 'Signed in successfully.');
      if (mode === 'login') {
        try {
          localStorage.setItem('vf_saved_login_email', email);
        } catch (e) {
          // Ignore storage errors in restricted contexts
        }
      }

      // Keep loading state active during navigation to avoid a flash
      // of the interactive form before the next page finishes loading.
      navigate(safeNextPath, { replace: true });
    } catch (error) {
      setErrorMsg(sanitizeUiText(String((error as { message?: unknown } | null)?.message || 'Authentication failed.')));
    } finally {
      if (!authSucceeded) {
        setIsLoading(false);
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsLoading(true);
    let authSucceeded = false;
    try {
      const result = await signInWithGoogle();
      if (!result.ok) {
        setErrorMsg(sanitizeUiText(result.error || 'Google sign-in failed.'));
        return;
      }
      authSucceeded = true;
      // Keep loading state active during navigation to avoid flash.
      navigate(safeNextPath, { replace: true });
    } catch (error) {
      setErrorMsg(sanitizeUiText(String((error as { message?: unknown } | null)?.message || 'Google sign-in failed.')));
    } finally {
      if (!authSucceeded) {
        setIsLoading(false);
      }
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    const normalizedEmail = String(email || '').trim();
    if (!normalizedEmail) {
      setErrorMsg('Please enter your email address first.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await requestPasswordReset(normalizedEmail);
      if (result.ok) {
        setInfoMsg('Password reset email sent. Please check your inbox.');
      } else {
        setErrorMsg(sanitizeUiText(result.error || 'Failed to send password reset email.'));
      }
    } catch (error) {
      setErrorMsg(sanitizeUiText(String((error as { message?: unknown } | null)?.message || 'Failed to send password reset email.')));
    } finally {
      setIsLoading(false);
    }
  };

  const handleModeChange = (newMode: 'login' | 'signup') => {
    setMode(newMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setConfirmPassword('');
    // Reset Turnstile on mode change so a fresh challenge is issued.
    setTurnstileToken('');
    if (typeof (window as any).turnstile?.reset === 'function') {
      try { (window as any).turnstile.reset(); } catch { /* widget not rendered yet */ }
    }
  };

  return (
    <FuturisticAuthScreen
      mode={mode}
      setMode={handleModeChange}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      displayName={displayName}
      setDisplayName={setDisplayName}
      confirmPassword={confirmPassword}
      setConfirmPassword={setConfirmPassword}
      isLoading={isLoading}
      onSubmit={handleEmailSubmit}
      onGoogleSignIn={handleGoogleSignIn}
      errorMsg={errorMsg}
      infoMsg={infoMsg}
      verificationLink={verificationLink}
      onForgotPassword={handleForgotPassword}
      turnstileSiteKey={turnstileSiteKey}
    />
  );
}
