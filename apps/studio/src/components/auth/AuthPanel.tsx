import React, { useCallback, useEffect, useState } from 'react';
import { Mail, Lock, Eye, EyeOff, Loader2, AlertCircle, User, Check } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';

interface AuthPanelProps {
  mode: 'login' | 'signup';
  setMode: (mode: 'login' | 'signup') => void;
  email: string;
  setEmail: (val: string) => void;
  password: string;
  setPassword: (val: string) => void;
  displayName?: string;
  setDisplayName?: (val: string) => void;
  confirmPassword?: string;
  setConfirmPassword?: (val: string) => void;
  isLoading: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onGoogleSignIn?: () => void;
  errorMsg: string | null;
  infoMsg: string | null;
  verificationLink?: string | null;
  onForgotPassword: () => void;
  turnstileSiteKey?: string;
}

type FieldKey = 'displayName' | 'email' | 'password' | 'confirmPassword';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateField(
  field: FieldKey,
  value: string,
  context: { mode: 'login' | 'signup'; password?: string },
): string | null {
  const trimmed = value.trim();
  switch (field) {
    case 'displayName':
      if (context.mode !== 'signup') return null;
      if (!trimmed) return 'Display name is required.';
      if (trimmed.length < 2) return 'Display name must be at least 2 characters.';
      return null;
    case 'email':
      if (!trimmed) return 'Email is required.';
      if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address.';
      return null;
    case 'password':
      if (!value) return 'Password is required.';
      if (context.mode === 'signup' && value.length < 8) {
        return 'Password must be at least 8 characters.';
      }
      return null;
    case 'confirmPassword':
      if (context.mode !== 'signup') return null;
      if (!value) return 'Please confirm your password.';
      if (value !== (context.password ?? '')) return 'Passwords do not match.';
      return null;
    default:
      return null;
  }
}

export function AuthPanel({
  mode, setMode, email, setEmail, password, setPassword,
  displayName, setDisplayName, confirmPassword, setConfirmPassword,
  isLoading, onSubmit, onGoogleSignIn, errorMsg, infoMsg, verificationLink, onForgotPassword,
  turnstileSiteKey,
}: AuthPanelProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string | null>>>({});
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});

  useEffect(() => {
    // Reset per-field validation when switching modes — fields differ.
    setFieldErrors({});
    setTouched({});
  }, [mode]);

  const handleBlur = useCallback(
    (field: FieldKey, value: string) => {
      setTouched((prev) => ({ ...prev, [field]: true }));
      const error = validateField(field, value, { mode, password });
      setFieldErrors((prev) => ({ ...prev, [field]: error }));
    },
    [mode, password],
  );

  const handleChangeClearsError = useCallback((field: FieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      next[field] = null;
      return next;
    });
  }, []);

  const fieldError = (field: FieldKey): string | null => {
    if (touched[field] && fieldErrors[field]) return fieldErrors[field] ?? null;
    return null;
  };

  const displayNameError = fieldError('displayName');
  const emailError = fieldError('email');
  const passwordError = fieldError('password');
  const confirmPasswordError = fieldError('confirmPassword');

  return (
    <div className="vf-auth-form-panel">
      <div className="vf-auth-mobile-logo">
        <BrandLogo size="sm" tone="light" />
        <span className="vf-auth-mobile-eyebrow">
          {mode === 'login' ? 'Sign in' : 'Create your account'}
        </span>
      </div>

      <h1 className="vf-auth-form-title">
        {mode === 'login' ? 'Welcome back' : 'Create Account'}
      </h1>
      <p className="vf-auth-form-subtitle">
        {mode === 'login'
          ? 'Sign in to continue to your workspace.'
          : 'Start your journey with V FLOW AI today.'}
      </p>

      <div className="vf-auth-tabs">
        <button type="button" onClick={() => setMode('login')}
          className={`vf-auth-tab ${mode === 'login' ? 'vf-auth-tab--active' : ''}`}>
          LOGIN
        </button>
        <button type="button" onClick={() => setMode('signup')}
          className={`vf-auth-tab ${mode === 'signup' ? 'vf-auth-tab--active' : ''}`}>
          SIGN UP
        </button>
      </div>

      {errorMsg && (
        <div className="vf-auth-alert vf-auth-alert--error" role="alert" id="auth-error-msg">
          <AlertCircle aria-hidden="true" size={14} className="shrink-0 mt-0.5" />
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="vf-auth-alert vf-auth-alert--info" role="status" id="auth-info-msg">
          <AlertCircle aria-hidden="true" size={14} className="shrink-0 mt-0.5" />
          {infoMsg}
        </div>
      )}
      {verificationLink && (
        <div className="vf-auth-alert vf-auth-alert--info" style={{wordBreak: 'break-all'}}>
          <AlertCircle aria-hidden="true" size={14} className="shrink-0 mt-0.5" />
          <span>Verify your email: <a href={verificationLink} target="_blank" rel="noreferrer" style={{textDecoration: 'underline', color: '#78EBD1'}}>Click here</a></span>
        </div>
      )}

      <form onSubmit={onSubmit} className="vf-auth-form" noValidate>

        {mode === 'signup' && (
          <div className="vf-auth-field-group">
            <label htmlFor="route-signup-displayname" className="vf-auth-label">Display Name</label>
            <div className="vf-auth-input-wrap">
              <User aria-hidden="true" size={14} className="vf-auth-input-icon" />
              <input type="text" id="route-signup-displayname" value={displayName || ''}
                onChange={(e) => {
                  setDisplayName?.(e.target.value);
                  handleChangeClearsError('displayName');
                }}
                onBlur={(e) => handleBlur('displayName', e.target.value)}
                placeholder="Name" autoComplete="name"
                aria-required="true"
                aria-invalid={Boolean(displayNameError) || Boolean(errorMsg && /display.?name/i.test(errorMsg))}
                aria-describedby={
                  displayNameError
                    ? 'auth-displayname-error'
                    : errorMsg && /display.?name/i.test(errorMsg)
                      ? 'auth-error-msg'
                      : undefined
                }
                className="vf-auth-field" />
            </div>
            {displayNameError && (
              <p
                id="auth-displayname-error"
                role="alert"
                className="vf-auth-field-error"
              >
                {displayNameError}
              </p>
            )}
          </div>
        )}

        <div className="vf-auth-field-group">
          <label htmlFor="route-login-email" className="vf-auth-label">Email</label>
          <div className="vf-auth-input-wrap">
            <Mail aria-hidden="true" size={14} className="vf-auth-input-icon" />
            <input type="email" id="route-login-email" value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                handleChangeClearsError('email');
              }}
              onBlur={(e) => handleBlur('email', e.target.value)}
              placeholder="you@example.com" required
              aria-required="true"
              aria-invalid={Boolean(emailError) || Boolean(errorMsg && /email/i.test(errorMsg))}
              aria-describedby={
                emailError
                  ? 'auth-email-error'
                  : errorMsg && /email/i.test(errorMsg)
                    ? 'auth-error-msg'
                    : undefined
              }
              className="vf-auth-field route-login-email" />
          </div>
          {emailError && (
            <p
              id="auth-email-error"
              role="alert"
              className="vf-auth-field-error"
            >
              {emailError}
            </p>
          )}
        </div>

        <div className="vf-auth-field-group">
          <label htmlFor="auth-password" className="vf-auth-label">Password</label>
          <div className="vf-auth-input-wrap">
            <Lock aria-hidden="true" size={14} className="vf-auth-input-icon" />
            <input type={showPassword ? 'text' : 'password'} id="auth-password" value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                handleChangeClearsError('password');
                if (touched.confirmPassword) {
                  handleChangeClearsError('confirmPassword');
                }
              }}
              onBlur={(e) => handleBlur('password', e.target.value)}
              placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
              required
              aria-required="true"
              aria-invalid={Boolean(passwordError) || Boolean(errorMsg && /password/i.test(errorMsg))}
              aria-describedby={
                passwordError
                  ? 'auth-password-error'
                  : errorMsg && /password/i.test(errorMsg)
                    ? 'auth-error-msg'
                    : undefined
              }
              className="vf-auth-field vf-auth-field--pr" />
            <button type="button" onClick={() => setShowPassword(!showPassword)}
              className="vf-auth-eye-btn"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}>
              {showPassword ? <EyeOff aria-hidden="true" size={14} /> : <Eye aria-hidden="true" size={14} />}
            </button>
          </div>
          {passwordError && (
            <p
              id="auth-password-error"
              role="alert"
              className="vf-auth-field-error"
            >
              {passwordError}
            </p>
          )}
        </div>

        {mode === 'signup' && (
          <div className="vf-auth-field-group">
            <label htmlFor="auth-confirm-password" className="vf-auth-label">Confirm Password</label>
            <div className="vf-auth-input-wrap">
              <Lock aria-hidden="true" size={14} className="vf-auth-input-icon" />
              <input type={showPassword ? 'text' : 'password'}
                id="auth-confirm-password"
                value={confirmPassword || ''}
                onChange={(e) => {
                  setConfirmPassword?.(e.target.value);
                  handleChangeClearsError('confirmPassword');
                }}
                onBlur={(e) => handleBlur('confirmPassword', e.target.value)}
                placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                required
                aria-required="true"
                aria-invalid={Boolean(confirmPasswordError) || Boolean(errorMsg && /confirm|match/i.test(errorMsg))}
                aria-describedby={
                  confirmPasswordError
                    ? 'auth-confirm-password-error'
                    : errorMsg && /confirm|match/i.test(errorMsg)
                      ? 'auth-error-msg'
                      : undefined
                }
                className="vf-auth-field" />
            </div>
            {confirmPasswordError && (
              <p
                id="auth-confirm-password-error"
                role="alert"
                className="vf-auth-field-error"
              >
                {confirmPasswordError}
              </p>
            )}
          </div>
        )}

        {mode === 'signup' && (
          <label className="vf-auth-check-row">
            <input type="checkbox" checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="vf-auth-checkbox" />
            <span className={`vf-auth-checkmark ${acceptedTerms ? 'vf-auth-checkmark--on' : ''}`}>
              {acceptedTerms && <Check size={10} strokeWidth={1.5} />}
            </span>
            <span className="vf-auth-check-text">
              I agree to the{' '}
              <button type="button" className="vf-auth-inline-link">Terms</button>
              {' '}&amp;{' '}
              <button type="button" className="vf-auth-inline-link">Privacy Policy</button>
            </span>
          </label>
        )}

        {mode === 'login' && (
          <button type="button" onClick={onForgotPassword}
            className="vf-auth-forgot-link" style={{ textAlign: 'right' }}>
            Need help signing in?
          </button>
        )}

        {/* Cloudflare Turnstile bot protection widget
            Auto-renders when the Turnstile API script loads.
            The site key is a public value (safe to embed in HTML). */}
        <div
          className="cf-turnstile mt-4 flex justify-center"
          data-sitekey={turnstileSiteKey || '1x00000000000000000000AA'}
          data-theme="dark"
          data-size="normal"
          data-callback="onTurnstileSuccess"
        />

        <button type="submit" disabled={isLoading}
          className="vf-auth-submit-btn">
          {isLoading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            mode === 'login' ? 'Sign In' : 'Create Account'
          )}
        </button>
      </form>

      <div className="vf-auth-divider">
        <span>Or continue with</span>
      </div>

      <button type="button" onClick={onGoogleSignIn} disabled={isLoading}
        className="vf-auth-google-btn"
        aria-label="Sign in with Google">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
        Sign in with Google
      </button>

      <div className="vf-auth-footer">
        <a href="/legal/privacy" className="vf-auth-footer-link">Privacy</a>
        <span className="vf-auth-footer-sep">·</span>
        <a href="/legal/terms" className="vf-auth-footer-link">Terms</a>
        <span className="vf-auth-footer-sep">·</span>
        <a href="/app/support" className="vf-auth-footer-link">Support</a>
      </div>
    </div>
  );
}
