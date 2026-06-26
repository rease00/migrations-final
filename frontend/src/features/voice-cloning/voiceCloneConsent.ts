import type { UserProfile } from "@/types";

/**
 * Voice Clone Consent Module (BIPA/GDPR compliant)
 *
 * The server-side DB record in `voice_clone_consent` is the legally binding
 * audit trail. The frontend functions here are UX helpers that call the
 * server API and cache consent status in memory for the session lifetime.
 *
 * IMPORTANT: Voice biometric consent data must NOT be persisted to
 * localStorage (GDPR Art. 5 data minimization, BIPA audit requirements).
 * All persistence is server-side only.
 */

/** Canonical consent text shown to users — must match server-side CONSENT_TEXT. */
export const CONSENT_TEXT =
  "I explicitly consent to V-Flow AI collecting, processing, and storing my voice biometric data for the purpose of voice cloning. I confirm that I am 18 years of age or older. I understand that my voice data may be retained for up to 30 days and can be withdrawn at any time. I acknowledge that I have the right to request deletion of all voice biometric data. IMPORTANT: Voice cloning produces AI-generated synthetic speech (\"deepfake\"). I will NOT use cloned voices for impersonation, fraud, defamation, political manipulation, non-consensual likeness, or any deceptive purpose. Violations may result in immediate account termination and legal action.";

export const CONSENT_TEXT_VERSION = "1.1";

// In-memory cache of server-confirmed consent status per user.
// Voice biometric data must not be persisted client-side (BIPA/GDPR compliance).
const consentCache = new Map<string, boolean>();

export const isAbortError = (error: unknown): boolean => {
  if (!error) return false;
  const name = String(
    (error as { name?: unknown } | null | undefined)?.name || "",
  )
    .trim()
    .toLowerCase();
  const message = String(
    (error as { message?: unknown } | null | undefined)?.message || "",
  )
    .trim()
    .toLowerCase();
  return (
    name === "aborterror" ||
    message.includes("aborted") ||
    message.includes("cancelled") ||
    message.includes("canceled")
  );
};

/**
 * Build a stable user key for consent lookups.
 */
export const resolveVoiceCloneConsentUserKey = (
  user: UserProfile | null | undefined,
): string => {
  const uid = String(user?.uid || "")
    .trim()
    .toLowerCase();
  if (uid) return `uid:${uid}`;
  const userId = String(user?.userId || "")
    .trim()
    .toLowerCase();
  if (userId) return `user:${userId}`;
  const username = String(user?.username || "")
    .trim()
    .toLowerCase();
  if (username) return `username:${username}`;
  const email = String(user?.email || "")
    .trim()
    .toLowerCase();
  if (email) return `email:${email}`;
  return "guest";
};

/**
 * Check server-side whether the user has active (non-withdrawn) consent.
 * Returns false for guests or on network error — never grants consent
 * without a confirmed server response.
 */
export const hasPersistedVoiceCloneConsent = async (
  uid: string,
): Promise<boolean> => {
  const safeUid = String(uid || "").trim();
  if (!safeUid) return false;

  // Check in-memory cache first
  if (consentCache.has(safeUid)) return consentCache.get(safeUid)!;

  try {
    const res = await fetch("/api/v2/voice-clone/consent/status", {
      method: "GET",
      credentials: "include",
    });
    if (!res.ok) {
      consentCache.set(safeUid, false);
      return false;
    }
    const body = (await res.json()) as { hasConsent?: boolean };
    const hasConsent = body.hasConsent === true;
    consentCache.set(safeUid, hasConsent);
    return hasConsent;
  } catch {
    consentCache.set(safeUid, false);
    return false;
  }
};

/**
 * Submit consent to the server. The server creates a legally binding
 * audit trail record in `voice_clone_consent` table.
 *
 * @returns true if the server accepted the consent record.
 */
export const persistVoiceCloneConsentAcceptance = async (
  uid: string,
  audioContentType: string,
  audioSampleHash: string,
): Promise<boolean> => {
  const safeUid = String(uid || "").trim();
  if (!safeUid) return false;

  try {
    const res = await fetch("/api/v2/voice-clone/consent/record", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioContentType,
        audioSampleHash,
      }),
    });
    if (!res.ok) return false;
    consentCache.set(safeUid, true);
    return true;
  } catch {
    return false;
  }
};

/**
 * Clear the in-memory consent cache (e.g., on logout).
 */
export const clearConsentCache = (): void => {
  consentCache.clear();
};
