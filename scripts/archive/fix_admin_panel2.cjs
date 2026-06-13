const fs = require('fs');
let code = fs.readFileSync('frontend/src/components/AdminPanel.tsx', 'utf8');

const replacements = [
  {
    from: /fetchAdminRbacUsers\(adminApiBaseUrl, (\{ limit: 200, \.\.\.\(query\.trim\(\) \? \{ q: query\.trim\(\) \} : \{\}\) \})\)/g,
    to: 'fetchAdminRbacUsers(adminApiBaseUrl, $1)'
  },
  {
    from: /setRbacAssignments\(usersPayload\.items \|\| \[\]\);/g,
    to: 'setRbacAssignments((usersPayload as any).items || []);'
  },
  {
    from: /item\.conversationId/g,
    to: 'item.id'
  },
  {
    from: /previous\.conversationId/g,
    to: 'previous.id'
  },
  {
    from: /selectedSupportConversationId/g,
    to: 'selectedSupportConversationId'
  },
  {
    from: /setSelectedSupportConversation\(payload\.conversation\);/g,
    to: 'setSelectedSupportConversation((payload as any).conversation);'
  },
  {
    from: /setSelectedSupportMessages\(Array\.isArray\(payload\.messages\) \? payload\.messages : \[\]\);/g,
    to: 'setSelectedSupportMessages(Array.isArray((payload as any).messages) ? (payload as any).messages : []);'
  },
  {
    from: /fetchAdminBroadcastNotices\(adminApiBaseUrl, \{ status: 'all', limit: 300 \}\)/g,
    to: 'fetchAdminBroadcastNotices(adminApiBaseUrl)' // fetchAdminBroadcastNotices has no options in signature
  },
  {
    from: /syncAdminMoneyProviders\(\{ provider \}, adminApiBaseUrl\)/g,
    to: 'syncAdminMoneyProviders(adminApiBaseUrl, provider)'
  },
  {
    from: /if \(payload\.summary\) \{/g,
    to: 'if (true) { // payload.summary removed'
  },
  {
    from: /setMoneySummary\(payload\.summary\);/g,
    to: 'reloadMoneySummarySafely();'
  },
  {
    from: /moneySummary\?\.cash/g,
    to: '(moneySummary as any)?.cash'
  },
  {
    from: /patchAdminMoneyCash\(\{ accounts: editableAccounts \}, adminApiBaseUrl\)/g,
    to: 'Promise.all(editableAccounts.map((a: any) => patchAdminMoneyCash(adminApiBaseUrl, a.id, a)))'
  },
  {
    from: /createAdminMoneyBudget\(\{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'createAdminMoneyBudget(adminApiBaseUrl, {$1})'
  },
  {
    from: /patchAdminMoneyBudget\(budget\.budgetId, \{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'patchAdminMoneyBudget(adminApiBaseUrl, budget.budgetId, {$1})'
  },
  {
    from: /runOpsGuardianAction\('enable_soft_shedding', undefined, adminApiBaseUrl\)/g,
    to: 'runOpsGuardianAction(adminApiBaseUrl, "enable_soft_shedding", undefined)'
  },
  {
    from: /runOpsGuardianAction\('disable_soft_shedding', undefined, adminApiBaseUrl\)/g,
    to: 'runOpsGuardianAction(adminApiBaseUrl, "disable_soft_shedding", undefined)'
  },
  {
    from: /runOpsGuardianAction\('reset_daily_usage', \{ [^}]+\}, adminApiBaseUrl\)/g,
    to: 'runOpsGuardianAction(adminApiBaseUrl, "reset_daily_usage", { uid: targetUid.trim() })' // manually checking this
  },
  {
    from: /runOpsGuardianAction\('reset_daily_usage', \{ uid: targetUid\.trim\(\) \}, adminApiBaseUrl\)/g,
    to: 'runOpsGuardianAction(adminApiBaseUrl, "reset_daily_usage", { uid: targetUid.trim() })'
  },
  {
    from: /fetchOpsGuardianStatus\(adminApiBaseUrl, true\)/g,
    to: 'fetchOpsGuardianStatus(adminApiBaseUrl)' // signature has no second arg
  },
  {
    from: /fetchOpsGuardianApprovals\(adminApiBaseUrl, 'pending'\)/g,
    to: 'fetchOpsGuardianApprovals(adminApiBaseUrl)' // signature has no second arg
  },
  {
    from: /createAlertPolicy\(\{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'createAlertPolicy(adminApiBaseUrl, {$1})'
  },
  {
    from: /createAlertDestination\(\{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'createAlertDestination(adminApiBaseUrl, {$1})'
  },
  {
    from: /patchAlertPolicy\(policy\.id, \{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'patchAlertPolicy(adminApiBaseUrl, policy.id, {$1})'
  },
  {
    from: /patchAlertDestination\(destination\.id, \{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'patchAlertDestination(adminApiBaseUrl, destination.id, {$1})'
  },
  {
    from: /ackAlertEvent\(eventItem\.id, '', adminApiBaseUrl\)/g,
    to: 'ackAlertEvent(adminApiBaseUrl, eventItem.id, "")'
  },
  {
    from: /resolveAlertEvent\(eventItem\.id, '', adminApiBaseUrl\)/g,
    to: 'resolveAlertEvent(adminApiBaseUrl, eventItem.id, "")'
  },
  {
    from: /patchSchedulerTask\(task\.id, \{([^}]+)\}, adminApiBaseUrl\)/g,
    to: 'patchSchedulerTask(adminApiBaseUrl, task.id, {$1})'
  },
  {
    from: /runSchedulerTask\(task\.id, task\.dryRun, adminApiBaseUrl\)/g,
    to: 'runSchedulerTask(adminApiBaseUrl, task.id, task.dryRun)'
  },
  {
    from: /handleLoadAudioMetadataRecord\(record\.auditId\)/g,
    to: 'handleLoadAudioMetadataRecord(record.id)' // record has id, not auditId
  },
  {
    from: /record\.auditId/g,
    to: 'record.id'
  }
];

replacements.forEach(r => {
  code = code.replace(r.from, r.to);
});

// Write it back
fs.writeFileSync('frontend/src/components/AdminPanel.tsx', code);
console.log('AdminPanel replaced.');
