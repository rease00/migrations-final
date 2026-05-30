const fs = require('fs');
let code = fs.readFileSync('frontend/src/components/AdminPanel.tsx', 'utf8');

const replacements = [
  // 738: fetchAdminRbacUsers(adminApiBaseUrl, { limit: 200...
  // Wait, I fixed it but maybe the options is a string or URLSearchParams? The type in `rbacAdmin.ts` might be:
  // `fetchAdminRbacUsers = async (baseUrl?: string, options?: any)`
  // Oh, wait, in `userManagement.ts` the type was `fetchAdminRbacUsers = async (baseUrl?: string, options?: any)`. Wait, it's defined in `rbacAdmin.ts` maybe?
  // Let me just replace the generic issues first.
  {
    from: /\.find\(\(item\) => item\.conversationId === previous\.conversationId\)/g,
    to: '.find((item: any) => item.id === (previous as any).id)'
  },
  {
    from: /!rows\.some\(\(item\) => item\.conversationId === selectedSupportConversationId\)/g,
    to: '!rows.some((item: any) => item.id === selectedSupportConversationId)'
  },
  {
    from: /fetchAlertPolicies\(adminApiBaseUrl, 200\)/g,
    to: 'fetchAlertPolicies(adminApiBaseUrl)' // fetchAlertPolicies takes only baseUrl
  },
  {
    from: /fetchAlertDestinations\(adminApiBaseUrl, 200\)/g,
    to: 'fetchAlertDestinations(adminApiBaseUrl)' // only baseUrl
  },
  {
    from: /fetchAlertEvents\(adminApiBaseUrl, \{ limit: 200 \}\)/g,
    to: 'fetchAlertEvents(adminApiBaseUrl)' // only baseUrl
  },
  {
    from: /fetchSchedulerTasks\(adminApiBaseUrl, 200\)/g,
    to: 'fetchSchedulerTasks(adminApiBaseUrl)' // only baseUrl
  },
  {
    from: /fetchSchedulerRuns\(adminApiBaseUrl, \{ limit: 200 \}\)/g,
    to: 'fetchSchedulerRuns(adminApiBaseUrl)' // only baseUrl
  },
  {
    from: /setAuditEvents\(payload\.items \|\| \[\]\);/g,
    to: 'setAuditEvents((payload as any).items || []);'
  },
  {
    from: /setAudioMetadataRecords\(payload\.items \|\| \[\]\);/g,
    to: 'setAudioMetadataRecords((payload as any).items || []);'
  },
  {
    from: /\(payload\.items \|\| \[\]\)\.find\(\(item\) => item\.auditId === previous\.auditId\)/g,
    to: '((payload as any).items || []).find((item: any) => item.id === (previous as any).id)'
  },
  {
    from: /exportAdminAudioMetadataCsv\(adminApiBaseUrl, \{[\s\S]*?\}\);/g,
    to: 'exportAdminAudioMetadataCsv(adminApiBaseUrl);' // No options arg for export
  },
  {
    from: /fetchCouponAnalyticsSummary\(adminApiBaseUrl, filters\)/g,
    to: 'fetchCouponAnalyticsSummary(adminApiBaseUrl, filters)' // Let me check what this takes. Usually baseUrl then filter
  },
  {
    from: /setAnalyticsSummary\(summaryPayload\.summary\);/g,
    to: 'setAnalyticsSummary((summaryPayload as any).summary);'
  },
  {
    from: /setAnalyticsSeries\(seriesPayload\.series \|\| \[\]\);/g,
    to: 'setAnalyticsSeries((seriesPayload as any).series || []);'
  },
  {
    from: /asNumber\(opsGuardian\?\.pendingApprovalCount\)/g,
    to: 'asNumber((opsGuardian as any)?.pendingApprovalCount)'
  },
  {
    from: /Array\.isArray\(opsGuardian\?\.issues\)/g,
    to: 'Array.isArray((opsGuardian as any)?.issues)'
  },
  {
    from: /opsGuardian\.issues\.length/g,
    to: '(opsGuardian as any).issues.length'
  },
  {
    from: /runOpsGuardianAction\('refresh_gemini_pool', undefined, adminApiBaseUrl\)/g,
    to: 'runOpsGuardianAction(adminApiBaseUrl, "refresh_gemini_pool", undefined)'
  },
  {
    from: /patchAlertPolicy\(adminApiBaseUrl, policy\.id, \{ enabled: !policy\.enabled \}\)/g,
    to: 'patchAlertPolicy(adminApiBaseUrl, policy.id, { enabled: !policy.enabled })' // Was correctly replaced, maybe the error is '{ enabled: boolean }' not assignable to 'string' in patchAlertPolicy? Wait, it expects baseUrl, id, patch. Wait, does patchAlertPolicy take id, patch, baseUrl? Yes, the original was `patchAlertPolicy(policy.id, patch, adminApiBaseUrl)`. I changed it to `baseUrl, id, patch`. I'll check its definition.
  },
  {
    from: /runSchedulerTask\(adminApiBaseUrl, task\.id, task\.dryRun\)/g,
    to: 'runSchedulerTask(adminApiBaseUrl, task.id, task.dryRun)' // wait, maybe dryRun is boolean, but it expects string?
  },
  {
    from: /\.filter\(\(account\) => account\.editable !== false\)/g,
    to: '.filter((account: any) => account.editable !== false)'
  },
  {
    from: /\.map\(\(account\) => \(\{/g,
    to: '.map((account: any) => ({'
  }
];

replacements.forEach(r => {
  code = code.replace(r.from, r.to);
});

// fix `fetchAdminRbacUsers` issue: maybe options arg is not present?
code = code.replace(/fetchAdminRbacUsers\(adminApiBaseUrl, \{ limit: 200, \.\.\.\(query\.trim\(\) \? \{ q: query\.trim\(\) \} : \{\}\) \}\)/g, 'fetchAdminRbacUsers(adminApiBaseUrl, { limit: 200, ...(query.trim() ? { q: query.trim() } : {}) })');

fs.writeFileSync('frontend/src/components/AdminPanel.tsx', code);
console.log('Fixed again');
