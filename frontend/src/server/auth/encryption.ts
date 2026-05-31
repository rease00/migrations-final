/**
 * Secure encryption utility for sensitive PII (Personally Identifiable Information).
 * Uses Web Crypto API (AES-GCM) for compatibility with Cloudflare Workers and Node.js.
 */

const ENCRYPTION_ALGORITHM = 'AES-GCM';
const IV_LENGTH = 12; // Standard for AES-GCM
const KEY_LENGTH = 256;

/**
 * Returns the encryption secret from environment variables.
 * In production, this MUST be a strong, randomly generated string.
 */
const getEncryptionSecret = (): string => {
  const secret = process.env.VF_PII_ENCRYPTION_SECRET;
  if (!secret) {
    throw new Error('CRITICAL: VF_PII_ENCRYPTION_SECRET is not set. Encryption is required for sensitive PII.');
  }
  return secret;
};

/**
 * Derives a CryptoKey from the master secret.
 */
const getCryptoKey = async (secret: string): Promise<CryptoKey> => {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode('vf-pii-salt-static'), // In a more complex system, use a per-user salt
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: ENCRYPTION_ALGORITHM, length: KEY_LENGTH },
    false,
    ['encrypt', 'decrypt']
  );
};

/**
 * Encrypts a plain text string.
 * Returns a base64-encoded string containing [iv]:[ciphertext].
 */
export const encryptPII = async (plainText: string | null | undefined): Promise<string | null> => {
  if (!plainText) return null;

  try {
    const secret = getEncryptionSecret();
    const key = await getCryptoKey(secret);
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const enc = new TextEncoder();
    
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: ENCRYPTION_ALGORITHM, iv },
      key,
      enc.encode(plainText)
    );

    const ivBase64 = btoa(String.fromCharCode(...iv));
    const cipherBase64 = btoa(String.fromCharCode(...new Uint8Array(cipherBuffer)));

    return `${ivBase64}:${cipherBase64}`;
  } catch (error) {
    console.error('[Encryption Error]', error);
    throw new Error('Failed to encrypt PII');
  }
};

/**
 * Decrypts an encrypted string.
 * Expects a base64-encoded string containing [iv]:[ciphertext].
 */
export const decryptPII = async (encryptedText: string | null | undefined): Promise<string | null> => {
  if (!encryptedText) return null;
  if (!encryptedText.includes(':')) return encryptedText; // Legacy or plain text

  try {
    const [ivBase64, cipherBase64] = encryptedText.split(':');
    const iv = new Uint8Array(atob(ivBase64!).split('').map(c => c.charCodeAt(0)));
    const cipherBuffer = new Uint8Array(atob(cipherBase64!).split('').map(c => c.charCodeAt(0)));

    const secret = getEncryptionSecret();
    const key = await getCryptoKey(secret);

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: ENCRYPTION_ALGORITHM, iv },
      key,
      cipherBuffer
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (error) {
    console.error('[Decryption Error]', error);
    // Return original if decryption fails (might be plain text from before migration)
    return encryptedText;
  }
};
