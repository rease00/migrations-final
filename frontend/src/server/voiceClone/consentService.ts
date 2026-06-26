/**
 * Voice Clone Consent Service
 *
 * Server-side consent recording and verification for BIPA/GDPR compliance.
 * Illinois BIPA requires written consent BEFORE collecting voice biometrics,
 * with a persistent server-side audit trail. GDPR Art. 9 treats voice data
 * as special category data requiring explicit consent.
 *
 * The frontend checkbox is just UX; the DB record created here is the
 * legally binding audit trail.
 *
 * AUTOMATED: Consent confirmation emails are sent automatically after
 * recording and after withdrawal.
 */

import { randomUUID } from "node:crypto";
import { getTursoClient } from "@/shared/db/client";
import { sendEmail } from "../email/service";
import { renderConsentConfirmationEmail, renderSecurityAlertEmail } from "../email/templates";
import { getCached } from "@/shared/cacheService";
import { getKv } from "@/shared/kv";
import { r2, r2Keys } from "@/lib/r2-native";
import { createLogger } from "../observability/logger";

const consentLog = createLogger("voiceClone.consent");

/** Current consent text version — bump when wording changes. */
export const CONSENT_TEXT_VERSION = "1.1";

/** The consent text the user must agree to before voice cloning. */
export const CONSENT_TEXT =
  "I explicitly consent to V-Flow AI collecting, processing, and storing my voice biometric data for the purpose of voice cloning. I confirm that I am 18 years of age or older. I confirm that I am the person whose voice is being cloned, OR I have explicit written permission from that person. I understand that my voice data may be retained for up to 30 days and can be withdrawn at any time. I acknowledge that providing false information may result in account termination and legal liability. IMPORTANT: Voice cloning produces AI-generated synthetic speech (\"deepfake\"). I will NOT use cloned voices for impersonation, fraud, defamation, political manipulation, non-consensual likeness, or any deceptive purpose. Violations may result in immediate account termination and legal action.";

/** Look up user email from user_profiles table. */
async function lookupUserEmail(uid: string): Promise<string | null> {
  try {
    const db = getTursoClient();
    const result = await db.execute({
      sql: "SELECT email FROM user_profiles WHERE uid = ? LIMIT 1",
      args: [uid],
    });
    const row = result.rows[0] as { email?: string } | undefined;
    return row?.email || null;
  } catch {
    return null;
  }
}

/**
 * Record a consent event in the database. This is the legally binding
 * audit trail for BIPA/GDPR compliance.
 *
 * AUTO-EMAILS: A consent confirmation is sent to the user's email.
 *
 * @returns The consent record ID.
 */
/**
 * Record a consent event in the database. This is the legally binding
 * audit trail for BIPA/GDPR compliance.
 *
 * @param method - How consent was captured: "web" (checkbox), "api", "admin_override"
 *
 * AUTO-EMAILS: A consent confirmation is sent to the user's email.
 *
 * @returns The consent record ID.
 */
export async function recordConsent(
  uid: string,
  audioContentType: string,
  audioSampleHash: string,
  ipAddress: string,
  userAgent: string,
  method: string = "web",
): Promise<string> {
  const db = getTursoClient();
  const id = `consent_${randomUUID()}`;
  const now = Date.now();
  // Encode the method into userAgent for audit trail (no schema migration needed)
  const auditUserAgent = `method=${method}|${userAgent}`;
  await db.execute({
    sql: `INSERT INTO voice_clone_consent (id, uid, consented_at, consent_text, consent_version, audio_sample_hash, audio_content_type, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      uid,
      now,
      CONSENT_TEXT,
      CONSENT_TEXT_VERSION,
      audioSampleHash,
      audioContentType,
      ipAddress,
      auditUserAgent,
    ],
  });

  // ── Audit log ──
  consentLog.info("consent_granted", {
    uid,
    consentId: id,
    method,
    ip: ipAddress,
    audioHash: audioSampleHash.slice(0, 12),
    timestamp: new Date(now).toISOString(),
  });

  // ── Auto-send consent confirmation email (fire-and-forget) ──
  lookupUserEmail(uid).then((email) => {
    if (!email) return;
    const { subject, html } = renderConsentConfirmationEmail({
      consentId: id,
      uid,
      userEmail: email,
      userName: uid.slice(0, 12),
      consentText: CONSENT_TEXT,
      consentVersion: CONSENT_TEXT_VERSION,
      audioContentType,
      audioSampleHash,
      consentedAt: String(now),
      consentedAtFormatted: new Date(now).toLocaleDateString('en-IN', {
        year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      }),
      ipAddress,
      withdrawUrl: `/api/v2/voice-clone/consent/withdraw`,
      consentUrl: `/app/account?tab=security`,
    });
    sendEmail({ to: email, subject, html, category: 'consent:voice_clone', uid });
  });

  return id;
}

/**
 * Check whether a user has an active (non-withdrawn) consent record.
 * Used to gate voice clone job creation.
 *
 * CACHED in KV for 30 seconds — consent rarely changes per session.
 */
export async function hasActiveConsent(uid: string): Promise<boolean> {
  // Try KV first
  const kv = getKv();
  if (kv) {
    return getCached(kv, `cache:consent:${uid}`, 30, async () => {
      const db = getTursoClient();
      const result = await db.execute({
        sql: "SELECT id FROM voice_clone_consent WHERE uid = ? AND withdrawn_at IS NULL ORDER BY consented_at DESC LIMIT 1",
        args: [uid],
      });
      return result.rows.length > 0;
    });
  }

  // Fallback: direct DB query
  const db = getTursoClient();
  const result = await db.execute({
    sql: "SELECT id FROM voice_clone_consent WHERE uid = ? AND withdrawn_at IS NULL ORDER BY consented_at DESC LIMIT 1",
    args: [uid],
  });
  return result.rows.length > 0;
}

/**
 * Withdraw all active consent records for a user (GDPR right to withdraw).
 *
 * R2 CASCADE: Voice clone artifacts in the VF_ARTIFACTS bucket AND voice
 * clone audio files in the AUDIO_BUCKET belonging to this user are deleted
 * as part of the withdrawal. Both buckets are scanned because audio content
 * and artifact metadata are stored separately for lifecycle management.
 *
 * @param method - How withdrawal was triggered: "web" (settings page), "api", "admin_override"
 *
 * AUTO-EMAILS: A withdrawal confirmation is sent to the user's email.
 */
export async function withdrawConsent(uid: string, method: string = "web"): Promise<void> {
  const db = getTursoClient();
  const now = Date.now();

  // 1. Find active consent records for audit
  const activeRecords = await db.execute({
    sql: "SELECT id FROM voice_clone_consent WHERE uid = ? AND withdrawn_at IS NULL",
    args: [uid],
  });
  const activeConsentIds = activeRecords.rows.map(
    (r: any) => String(r.id || ""),
  );

  // 2. Mark all active records as withdrawn
  await db.execute({
    sql: "UPDATE voice_clone_consent SET withdrawn_at = ? WHERE uid = ? AND withdrawn_at IS NULL",
    args: [now, uid],
  });

  // 3a. Cascade delete voice clone artifact metadata from VF_ARTIFACTS bucket (r2.artifacts)
  let r2DeletedCount = 0;
  let r2FailCount = 0;
  try {
    const prefix = r2Keys.artifact(uid, "voice-clone", "");
    const artifactList = await r2.artifacts.list(prefix);
    if (artifactList.objects.length > 0) {
      const deleteResults = await Promise.allSettled(
        artifactList.objects.map((obj: any) => r2.artifacts.delete(obj.key)),
      );
      r2DeletedCount = deleteResults.filter((r) => r.status === "fulfilled").length;
      r2FailCount = deleteResults.filter((r) => r.status === "rejected").length;
      consentLog.info("withdraw_r2_cleanup", {
        uid,
        deleted: r2DeletedCount,
        failed: r2FailCount,
        type: "artifacts",
      });
    }
  } catch (error) {
    consentLog.error("r2_artifacts_cleanup_failed", { uid, error: String(error) });
    r2FailCount = -1; // signal complete failure
  }

  // 3b. Cascade delete voice clone audio files from AUDIO_BUCKET (r2.audio)
  // Audio is stored at key: voice-clone/{jobId}/input.wav (via writeR2Object in api.v2.voiceClone.ts)
  let audioDeletedCount = 0;
  let audioFailCount = 0;
  try {
    const jobsResult = await db.execute({
      sql: "SELECT id FROM voice_clone_jobs WHERE owner_uid = ?",
      args: [uid],
    });
    const jobIds = jobsResult.rows.map((r: any) => String(r.id || "")).filter(Boolean);
    if (jobIds.length > 0) {
      const audioKeys = jobIds.map((jobId: string) => `voice-clone/${jobId}/input.wav`);
      const deleteResults = await Promise.allSettled(
        audioKeys.map((key: string) => r2.audio.delete(key)),
      );
      audioDeletedCount = deleteResults.filter((r) => r.status === "fulfilled").length;
      audioFailCount = deleteResults.filter((r) => r.status === "rejected").length;
      consentLog.info("withdraw_audio_cleanup", {
        uid,
        deleted: audioDeletedCount,
        failed: audioFailCount,
      });
    }
  } catch (error) {
    consentLog.error("audio_r2_cleanup_failed", { uid, error: String(error) });
    audioFailCount = -1;
  }

  // 4. Audit log
  consentLog.info("consent_withdrawn", {
    uid,
    method,
    activeConsentIds,
    r2Deleted: r2DeletedCount,
    r2Failed: r2FailCount,
    audioDeleted: audioDeletedCount,
    audioFailed: audioFailCount,
    timestamp: new Date(now).toISOString(),
  });

  // 5. Also delete voice_clone_artifacts DB records for this user
  try {
    await db.execute({
      sql: "DELETE FROM voice_clone_artifacts WHERE owner_uid = ?",
      args: [uid],
    });
  } catch (error) {
    consentLog.error("db_artifact_cleanup_failed", { uid, error: String(error) });
  }

  // ── Auto-send withdrawal confirmation email (fire-and-forget) ──
  lookupUserEmail(uid).then((email) => {
    if (!email) return;
    const { subject, html } = renderSecurityAlertEmail({
      uid,
      userEmail: email,
      userName: uid.slice(0, 12),
      alertType: 'consent_withdrawn',
      reason: 'Your voice clone consent has been withdrawn. No further voice cloning will be possible.',
      details: [
        'All active voice clone consent records have been marked as withdrawn.',
        r2DeletedCount > 0
          ? `${r2DeletedCount} voice clone artifact(s) have been permanently deleted from storage.`
          : 'No stored artifacts were found for deletion.',
        'New voice cloning requests are blocked.',
      ].join(' '),
      timestamp: String(now),
      timestampFormatted: new Date(now).toLocaleDateString('en-IN', {
        year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      }),
      supportUrl: 'mailto:support@v-flow-ai.com',
    });
    sendEmail({ to: email, subject, html, category: 'consent:voice_clone_withdrawn', uid });
  });
}
