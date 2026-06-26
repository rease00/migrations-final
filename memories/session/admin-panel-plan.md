# Admin Panel & Operations Architect - Execution Plan

## Phase 1: Foundation (Store + Tabs + Types)
1. Enhance `tabs.ts` - Add new tab types: billing, gst, support, audit-log, system-health, feature-flags
2. Enhance `loadPlan.ts` - Add new AdminDataSection values
3. Enhance `adminStore.ts` - Add state for GST, billing ops, support tickets, audit log, system health
4. Enhance `types.ts` - Add new type interfaces

## Phase 2: Backend API + Service Layer
5. Add new API routes in `api.v2.admin.ts`:
   - GET /api/v2/admin/billing/subscriptions
   - GET /api/v2/admin/billing/invoices
   - GET /api/v2/admin/billing/payments
   - GET/POST /api/v2/admin/gst/records
   - GET /api/v2/admin/gst/invoices
   - GET /api/v2/admin/gst/filing-summary
   - GET /api/v2/admin/gst/export
   - GET /api/v2/admin/system/health
   - POST /api/v2/admin/system/cache/invalidate
   - GET /api/v2/admin/audit/events/export
   - GET /api/v2/admin/feature-flags
   - POST /api/v2/admin/actions/subscription/cancel
   - POST /api/v2/admin/actions/account/cleanup
6. Create service files:
   - `gstAdmin.ts`
   - `billingOpsAdmin.ts`
   - `systemHealthAdmin.ts`

## Phase 3: Frontend Pages + Panels
7. Create `AdminBillingPage.tsx` - Billing operations (subscriptions, invoices, payments)
8. Create `AdminGstPage.tsx` - GST compliance
9. Create `AdminSupportPage.tsx` - Support/IT operations
10. Create `AdminAuditPage.tsx` - Audit log
11. Create `AdminSystemHealthPage.tsx` - System health
12. Create corresponding panel components
13. Update `AdminPanel.tsx` - New tabs with lazy loading

## Phase 4: Verification
14. Type check
15. Lint
16. Build
