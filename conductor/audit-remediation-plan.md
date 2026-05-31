# Full-System Security Remediation Plan

## 1. Objective
To systematically remediate 6 high/critical vulnerabilities identified during the comprehensive system audit across the Library, Studio, Publishing, Billing, Wallet, and Admin domains, ensuring the integrity and security of the platform.

## 2. Scope & Impact
The audit uncovered flaws in data access controls (IDOR), transaction integrity (Race Conditions), administrative boundaries (Privilege Escalation), and business logic (Coupon bypass). Fixing these will require surgical updates to core API routes and middleware. 

## 3. Vulnerability Details & Proposed Solutions

### VULN-01: Audio Novel Job IDOR (Library & Studio)
*   **Impact:** Critical. Attackers can steal another user's generated audio by guessing predictable Job IDs.
*   **Location:** `api.v2.library.ts` and `api.v2.studio.ts`.
*   **Fix:** 
    1.  Update the `jobId` generation hash to include the user's `uid`.
    2.  Harden `readAudioNovelJob` to strictly enforce `record.uid === requester_uid` before returning data.

### VULN-02: Cross-Book Chapter Overwrite (Publishing)
*   **Impact:** High. Users can overwrite chapters in books they do not own by supplying a target `chapterId` in the upsert payload.
*   **Location:** `api.v2.publishing.ts` (`handleUpsertChapters`).
*   **Fix:** Add validation to verify that if a `chapterId` is provided, its existing `book_id` matches the `bookId` being modified. Reject the request if there is a mismatch.

### VULN-03: Coupon Usage Limit Bypass (Billing)
*   **Impact:** High. Coupons with global `usageLimit` or `maxRedemptions` can be redeemed infinitely because the endpoint only checks if the *current user* has redeemed it.
*   **Location:** `api.v2.billing.ts` (`POST /api/v2/billing/coupons/redeem`).
*   **Fix:** Implement a global increment-and-check mechanism on the coupon record (e.g., `redeemedCount < maxRedemptions`) within an atomic transaction.

### VULN-04: Balance Deduction Race Condition (Wallet)
*   **Impact:** High. Parallel requests can bypass limits and drain resources because `deductVfFromBalance` reads and writes the balance non-atomically.
*   **Location:** `frontend/src/server/services/vf-service.ts`.
*   **Fix:** Wrap the read/calculate/write sequence in a database transaction (`db.transaction`) to ensure atomic balance deduction.

### VULN-05: Admin Privilege Escalation (Admin)
*   **Impact:** High. The `api.v2.admin.ts` route hardcodes the internal `actor` object to `super_admin` with `ALL_PERMISSIONS` for anyone who passes the basic `isAdmin` check, effectively granting full privileges to lower-tier admins.
*   **Location:** `frontend/app/routes/api.v2.admin.ts`.
*   **Fix:** Remove the hardcoded `super_admin` assignment. Refactor to dynamically resolve the actor's specific role and permissions based on their database profile and the strict email allowlist.

### VULN-06: AI Model Policy Violation (AI)
*   **Impact:** Low. The `api.v2.ai.ts` analysis endpoint uses a hardcoded `gemini-2.5-flash-lite` model for instructions, violating the mandated model policy.
*   **Location:** `frontend/app/routes/api.v2.ai.ts`.
*   **Fix:** Update `callVertexAiText` usage to target `gemini-3-flash` (3.1 lite) for script analysis and direction tasks.

## 4. Implementation Phasing
*   **Phase 1: Authorization & IDOR** (Fix VULN-01 and VULN-02).
*   **Phase 2: Billing & Integrity** (Fix VULN-03 and VULN-04).
*   **Phase 3: Privileges & Policy** (Fix VULN-05 and VULN-06).

## 5. Verification
*   Execute manual review of modified files.
*   Run the automated security analyzer (`/security:analyze`) to verify structural integrity and prevent regressions.
