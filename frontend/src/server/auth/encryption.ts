/**
 * Secure encryption utility for sensitive PII (Personally Identifiable Information).
 * Uses Web Crypto API (AES-GCM) for compatibility with Cloudflare Workers and Node.js.
 */

import { createLogger } from "../observability/logger";

const encryptLog = createLogger("auth.encryption");

const ENCRYPTION_ALGORITHM = "AES-GCM";
const IV_LENGTH = 12; // Standard for AES-GCM
const KEY_LENGTH = 256;

/**
 * Returns the encryption secret from environment variables.
 * In production, this MUST be a strong, randomly generated string.
 */
const getEncryptionSecret = (): string => {
  const secret = process.env.VF_PII_ENCRYPTION_SECRET;
  if (!secret) {
    throw new Error(
      "CRITICAL: VF_PII_ENCRYPTION_SECRET is not set. Encryption is required for sensitive PII.",
    );
  }
  return secret;
};

/**
 * Derives a CryptoKey from the master secret using a dynamic or legacy salt.
 */
const getCryptoKey = async (
  secret: string,
  salt: Uint8Array,
): Promise<CryptoKey> => {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    "PBKDF2",
    false,
    ["deriveBits", "deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: ENCRYPTION_ALGORITHM, length: KEY_LENGTH },
    false,
    ["encrypt", "decrypt"],
  );
};

/**
 * Encrypts a plain text string.
 * Returns a base64-encoded string containing [saltBase64]:[ivBase64]:[ciphertext].
 * Uses a dynamic 16-byte cryptographically secure salt.
 */
export const encryptPII = async (
  plainText: string | null | undefined,
): Promise<string | null> => {
  if (!plainText) return null;

  try {
    const secret = getEncryptionSecret();
    // Generate dynamic 16-byte PBKDF2 salt
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await getCryptoKey(secret, salt);
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const enc = new TextEncoder();

    const cipherBuffer = await crypto.subtle.encrypt(
      { name: ENCRYPTION_ALGORITHM, iv },
      key,
      enc.encode(plainText),
    );

    const saltBase64 = btoa(String.fromCharCode(...salt));
    const ivBase64 = btoa(String.fromCharCode(...iv));
    const cipherBase64 = btoa(
      String.fromCharCode(...new Uint8Array(cipherBuffer)),
    );

    return `${saltBase64}:${ivBase64}:${cipherBase64}`;
  } catch (error) {
    encryptLog.error("encryption_error", { error: String(error) });
    throw new Error("Failed to encrypt PII");
  }
};

/**
 * Decrypts an encrypted string.
 * Expects a base64-encoded string containing [saltBase64]:[ivBase64]:[ciphertext]
 * or legacy format [ivBase64]:[ciphertext].
 */
export const decryptPII = async (
  encryptedText: string | null | undefined,
): Promise<string | null> => {
  if (!encryptedText) return null;
  if (!encryptedText.includes(":")) return encryptedText; // Legacy or plain text

  try {
    const parts = encryptedText.split(":");
    const secret = getEncryptionSecret();

    let salt: Uint8Array;
    let ivBase64: string;
    let cipherBase64: string;

    if (parts.length === 3) {
      // Modern format: [saltBase64]:[ivBase64]:[cipherBase64]
      const saltBase64 = parts[0]!;
      ivBase64 = parts[1]!;
      cipherBase64 = parts[2]!;
      salt = new Uint8Array(
        atob(saltBase64)
          .split("")
          .map((c) => c.charCodeAt(0)),
      );
    } else if (parts.length === 2) {
      // Legacy format: [ivBase64]:[cipherBase64] using static salt
      ivBase64 = parts[0]!;
      cipherBase64 = parts[1]!;
      const enc = new TextEncoder();
      salt = enc.encode("vf-pii-salt-static");
    } else {
      return encryptedText;
    }

    const iv = new Uint8Array(
      atob(ivBase64)
        .split("")
        .map((c) => c.charCodeAt(0)),
    );
    const cipherBuffer = new Uint8Array(
      atob(cipherBase64)
        .split("")
        .map((c) => c.charCodeAt(0)),
    );

    const key = await getCryptoKey(secret, salt);

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: ENCRYPTION_ALGORITHM, iv },
      key,
      cipherBuffer,
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (error) {
    encryptLog.error("decryption_error", { error: String(error) });
    // Return original if decryption fails (might be plain text from before migration)
    return encryptedText;
  }
};
