# 🛡️ Preflight Audit Report
**Date:** 2026-06-11T12:00:00.000Z
**Session:** preflight-20260611-1200 (Master Session: master-20260611-full)
**Overall Score:** 64/100 — 🟠 HOLD

## Executive Summary

| Metric | Value |
|--------|-------|
| Overall Readiness Score | **64/100 — HOLD** |
| Security Rating | 🟡 62/100 — MEDIUM |
| Database Health | 🟡 58/100 — MEDIUM |
| A11Y & SEO Compliance | 🟡 74/100 — MEDIUM |
| Dependency Health | 🟡 54/100 — MEDIUM |
| Cost Efficiency | 🟡 78/100 — MEDIUM |
| Total Findings | **28** (1 critical, 4 high, 13 medium, 10 low) |
| Est. Monthly Cost Savings | $45.00 |

## Go / No-Go Recommendation

**RECOMMENDATION: HOLD — 🔴 Significant issues found. Fix all CRITICAL and HIGH items before deploying.**

The codebase shows strong engineering practices (proper CORS configuration, security headers, rate limiting architecture, SEO metadata, component accessibility) but has several critical and high-severity issues that must be addressed before production launch:

1. **CRITICAL:** vitest has a known CVE (CVSS 9.8) — fix available immediately
2. **HIGH:** 30+ SELECT * queries in production paths waste Turso resources
3. **HIGH:** Raw string db.delete bypasses Drizzle type safety (SQL injection vector)
4. **HIGH:** uuid transitive dependency has CVE (CVSS 7.5)
5. **HIGH:** Missing `<html lang>` attribute — WCAG AA failure
6. **MEDIUM:** CSP has `'unsafe-inline'` weakening XSS protection

The overall score of 64/100 places this at "HOLD" — the application has good architectural foundations but needs targeted fixes before it's production-ready.

## Critical & High Findings (Must Fix)

### CRITICAL: vitest < 3.2.6 — CVE CVSS 9.8
- **Fix:** `npm install vitest@3.2.6 --save-dev`
- **Impact:** Arbitrary file read/execution if Vitest UI is enabled

### HIGH: 30+ SELECT * queries
- **Fix:** Replace `db.select()` with `db.select({ col1: table.col1, ... })` across all server service files
- **Impact:** 20-50% higher latency, expensive Turso row reads at scale

### HIGH: Raw string db.delete in bookStorage.ts
- **Fix:** Convert to typed Drizzle syntax
- **Impact:** SQL injection risk, no compile-time validation

### HIGH: uuid CVE (CVSS 7.5) via gaxios
- **Fix:** `npm audit fix` to update transitive uuid dependency
- **Impact:** Buffer bounds check missing, potential out-of-bounds write

### HIGH: Missing `<html lang="...">` attribute
- **Fix:** Add `lang="en"` to `<html>` element in root.tsx
- **Impact:** WCAG SC 3.1.1 failure, screen readers use incorrect pronunciation

## Priority Matrix

| Priority | Count | Action Required |
|----------|-------|-----------------|
| 🔴 IMMEDIATE | 1 | Fix vitest CVE before any deployment |
| 🟠 FIX BEFORE DEPLOY | 4 | Fix all HIGH issues (SELECT *, raw delete, uuid CVE, html lang) |
| 🟡 QUICK WIN | 13 | Medium-severity issues — low effort, high impact |
| 🔵 BACKLOG | 10 | Low-severity issues — monitor or schedule for next sprint |

## Agent Reports Summary

### AA-1: Security & Auth Penetration Auditor — Score: 62/100 🟡
- **2 Medium:** CSP unsafe-inline, raw db.delete bypass
- **4 Low:** Error message leaking, GEMINI_API_KEY ref, dev UID bypass risk, VITE_ env exposure
- **Strengths:** Proper CORS whitelist, good security headers (HSTS, XFO, XCTO), rate limiting on all auth endpoints, DOMPurify sanitization in ReaderView
- **Top fix:** Remove 'unsafe-inline' from CSP script-src directive

### AA-2: Database & Query Profiler — Score: 58/100 🟡
- **2 High:** SELECT * everywhere, raw db.delete bypass
- **3 Medium:** payloadJson dual-write, inconsistent timestamp types, missing composite indexes
- **1 Low:** Connection pool not explicitly configured
- **Strengths:** Comprehensive indexing strategy (all FK columns indexed, composite indexes on active tables), good schema typing
- **Top fix:** Convert all db.select() calls to specify required columns

### AA-3: Frontend Accessibility & SEO Compliance — Score: 74/100 🟡
- **1 High:** Missing `<html lang>` attribute
- **4 Medium:** ReaderView dangerouslySetInnerHTML, incomplete sitemap, missing JSON-LD fields, no visible focus indicators
- **1 Low:** Missing twitter:image
- **Strengths:** Excellent SEO metadata (OG tags, Twitter cards, JSON-LD, canonical URLs, robots.txt), good aria-label usage across components, DOMPurify sanitization
- **Top fix:** Add lang="en" to root HTML element

### AA-4: Dependency & License Risk Assessor — Score: 54/100 🟡
- **1 Critical:** vitest CVE (CVSS 9.8)
- **1 High:** uuid CVE (CVSS 7.5)
- **2 Medium:** esbuild CVE, Drizzle pre-1.0 breaking change risk
- **1 Low:** 677 total dependencies (large surface)
- **Strengths:** Only 7 vulnerabilities total (well-maintained for 677 deps), shared package has 0 vulns
- **Top fix:** `npm install vitest@3.2.6 --save-dev`

### AA-5: Cost & Resource Allocation Auditor — Score: 78/100 🟡
- **2 Medium:** SELECT * cost impact at scale, sync cache clear-all eviction
- **3 Low:** payloadJson dual-write, R2 consolidation, queue concurrency limits
- **Strengths:** Excellent cloud-native architecture (CF rate limiting, KV caching, R2 storage, Queues), free-tier friendly, good cost isolation
- **Top fix:** Specify columns in db.select() to reduce Turso row reads

## Production Readiness Checklist

- [ ] 🔴 ALL CRITICAL security findings resolved (vitest CVE)
- [ ] 🟠 ALL HIGH security findings resolved (SELECT *, raw delete, uuid CVE, html lang)
- [ ] 🟠 Database queries optimized for expected load (column specification)
- [ ] 🟠 WCAG AA compliance verified (html lang, focus indicators)
- [ ] 🟡 SEO metadata present on all pages
- [ ] 🟡 All dependencies patched to latest safe versions
- [ ] 🔵 License compliance reviewed
- [ ] 🟡 Cloud costs reviewed and optimized
- [x] ✅ Rate limiting configured on auth endpoints (AUTH_LIMITER: 10 req/min)
- [x] ✅ Security headers configured on all responses (HSTS, XFO, XCTO, RP, PP)
- [ ] 🟡 CSP policy is restrictive (remove 'unsafe-inline')
- [x] ✅ Session cookies hardened (better-auth defaults: httpOnly, secure, sameSite)
- [x] ✅ CORS correctly scoped (whitelist, not wildcard)
- [ ] 🟡 Error messages do not leak stack traces
- [x] ✅ Sitemap.xml and robots.txt configured
- [ ] 🟡 Structured data (JSON-LD) enhanced with SiteNavigationElement
- [x] ✅ Cache headers configured on static assets (_headers file)
- [ ] 🔵 CDN cache hit ratio > 70%
- [ ] 🟠 No SELECT * in production queries
- [x] ✅ All database columns with filters are indexed
- [ ] 🟡 Runaway function protection in place (queue limits, timeouts)
- [ ] 🔵 Staging/preview resources tagged for cleanup
