/**
 * PII field encryption helpers.
 *
 * Centralizes encryption/decryption for sensitive fields like bank account
 * numbers, IFSC codes, and beneficiary names. The schema in shared/schema.ts
 * requires these fields to be encrypted at rest using the format [iv]:[ciphertext].
 *
 * Previously the encryption utility existed but was never called from the
 * KYC/profile write paths, leaving bank PII as plaintext in the database.
 *
 * All write paths that touch PII columns MUST go through these helpers.
 */

import { encryptPII, decryptPII } from './encryption';

export interface PiiBankFields {
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankBeneficiaryName?: string | null;
}

/**
 * Encrypt bank PII fields for safe database storage. Returns a new object
 * with encrypted values; input is not mutated. Fields that are null/undefined
 * or already encrypted (contain ':') are passed through unchanged.
 */
export async function encryptBankFields<T extends PiiBankFields>(fields: T): Promise<T> {
  const out = { ...fields } as T;
  if (fields.bankAccountNumber && !fields.bankAccountNumber.includes(':')) {
    (out as PiiBankFields).bankAccountNumber = await encryptPII(fields.bankAccountNumber);
  }
  if (fields.bankIfsc && !fields.bankIfsc.includes(':')) {
    (out as PiiBankFields).bankIfsc = await encryptPII(fields.bankIfsc);
  }
  if (fields.bankBeneficiaryName && !fields.bankBeneficiaryName.includes(':')) {
    (out as PiiBankFields).bankBeneficiaryName = await encryptPII(fields.bankBeneficiaryName);
  }
  return out;
}

/**
 * Decrypt bank PII fields read from the database. Returns plain-text values
 * for application use (e.g., API responses to the user). Fields without
 * a ':' separator are returned unchanged (legacy plaintext or null).
 */
export async function decryptBankFields<T extends PiiBankFields>(fields: T): Promise<T> {
  const out = { ...fields } as T;
  if (fields.bankAccountNumber) {
    (out as PiiBankFields).bankAccountNumber = await decryptPII(fields.bankAccountNumber);
  }
  if (fields.bankIfsc) {
    (out as PiiBankFields).bankIfsc = await decryptPII(fields.bankIfsc);
  }
  if (fields.bankBeneficiaryName) {
    (out as PiiBankFields).bankBeneficiaryName = await decryptPII(fields.bankBeneficiaryName);
  }
  return out;
}
