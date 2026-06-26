export type AdminMainTab = 'today' | 'users' | 'runtime' | 'money' | 'coupons' | 'safety' | 'billing' | 'gst' | 'support' | 'audit-log' | 'system-health' | 'feature-flags';

export const ADMIN_MAIN_TAB_ORDER: readonly AdminMainTab[] = [
  'today',
  'users',
  'runtime',
  'money',
  'billing',
  'coupons',
  'gst',
  'support',
  'safety',
  'audit-log',
  'system-health',
  'feature-flags',
] as const;

export const DEFAULT_ADMIN_MAIN_TAB: AdminMainTab = 'today';

export const resolveAdminMainTab = (
  value: unknown,
  fallback: AdminMainTab = DEFAULT_ADMIN_MAIN_TAB
): AdminMainTab => {
  const token = String(value || '').trim().toLowerCase();
  if (token === 'today' || token === 'home' || token === 'dashboard') return 'today';
  if (token === 'users' || token === 'user') return 'users';
  if (token === 'runtime' || token === 'ops' || token === 'operations' || token === 'pool' || token === 'pools') return 'runtime';
  if (token === 'money' || token === 'finance' || token === 'accounting') return 'money';
  if (token === 'billing' || token === 'bills' || token === 'subscriptions' || token === 'invoices') return 'billing';
  if (token === 'coupons' || token === 'coupon' || token === 'promotions' || token === 'promo') return 'coupons';
  if (token === 'safety' || token === 'messages' || token === 'unlock') return 'safety';
  if (token === 'gst' || token === 'tax' || token === 'gst-compliance') return 'gst';
  if (token === 'support' || token === 'tickets' || token === 'helpdesk') return 'support';
  if (token === 'audit-log' || token === 'audit' || token === 'logs') return 'audit-log';
  if (token === 'system-health' || token === 'health' || token === 'status') return 'system-health';
  if (token === 'feature-flags' || token === 'flags' || token === 'features') return 'feature-flags';
  return fallback;
};

