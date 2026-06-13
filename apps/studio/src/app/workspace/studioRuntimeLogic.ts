import type { GenerationSettings, VfUsageStats } from '@/types';
import { getEngineDisplayName } from '@services/engineDisplay';
import { FALLBACK_RUNTIME_URLS } from './studioTypes';

export const normalizeRuntimeUrl = (url?: string): string => (url || '').trim().replace(/\/+$/, '');

export const getDefaultRuntimeUrlForEngine = (engine: GenerationSettings['engine']): string => {
  return FALLBACK_RUNTIME_URLS[engine] || '';
};

export const getRuntimeUrlForEngine = (
  engine: GenerationSettings['engine'],
  settings: GenerationSettings,
  isGemRuntimeEngineFn: (engine: GenerationSettings['engine']) => boolean
): string => {
  if (isGemRuntimeEngineFn(engine)) {
    const configured = normalizeRuntimeUrl(settings.geminiTtsServiceUrl);
    if (configured) return configured;
  }
  return normalizeRuntimeUrl(getDefaultRuntimeUrlForEngine(engine));
};

export const getEngineLabel = (engine: GenerationSettings['engine']): string => getEngineDisplayName(engine);

export const getEngineSubLabel = (_engine: GenerationSettings['engine']): string => 'Cloud Runtime';

export const getEngineDescription = (engine: GenerationSettings['engine']): string => {
  if (engine === 'VECTOR') return 'Balanced cloud engine for clear narration and dependable multilingual output.';
  if (engine === 'PRIME_V2') return 'Next-gen cloud engine with enhanced expressiveness and faster generation for complex scenes.';
  return 'Premium cloud engine for richer expression, stronger direction follow-through, and complex scenes.';
};

export const getRuntimeOfflineMessage = (engine: GenerationSettings['engine']): string =>
  `${getEngineDisplayName(engine)} runtime is offline. Start services or retry activation.`;

export const getRuntimeNotConfiguredMessage = (engine: GenerationSettings['engine']): string =>
  `${getEngineDisplayName(engine)} runtime is not configured.`;

export const formatCompactRate = (value: number): string => {
  const safe = Math.max(0, Number(value || 0));
  if (!Number.isFinite(safe) || safe <= 0) return '0';
  if (safe < 0.01) {
    return safe.toFixed(3);
  }
  return safe.toFixed(safe < 1 ? 2 : 1).replace(/\.?0+$/, '');
};

export const getEngineVfRate = (engine: GenerationSettings['engine'], stats: VfUsageStats): number =>
  Math.max(0, Number(stats?.rates?.[engine] || 0));

export const getEngineRateLabel = (engine: GenerationSettings['engine'], stats: VfUsageStats): string => {
  const rate = getEngineVfRate(engine, stats);
  if (rate <= 0) return 'VF rate syncing';
  return `${formatCompactRate(rate)} VF / char`;
};

export const getEngineCharsPerVfLabel = (engine: GenerationSettings['engine'], stats: VfUsageStats): string => {
  const rate = getEngineVfRate(engine, stats);
  if (rate <= 0) return 'chars/VF pending';
  return `~${formatCompactRate(1 / rate)} chars / VF`;
};

export const getRuntimeStateLabel = (state: string): string => {
  if (state === 'online') return 'Online';
  if (state === 'offline') return 'Offline';
  if (state === 'standby') return 'Standby';
  if (state === 'starting' || state === 'warming') return 'Starting';
  if (state === 'not_configured') return 'Not Set';
  return 'Checking';
};

export const getRuntimeStateClasses = (state: string, resolvedTheme: string): string => {
  if (resolvedTheme === 'dark') {
    if (state === 'online') return 'bg-emerald-950/45 text-emerald-300 border-emerald-700/60';
    if (state === 'offline') return 'bg-red-950/45 text-red-300 border-red-700/60';
    if (state === 'standby') return 'bg-slate-800 text-slate-300 border-slate-700';
    if (state === 'starting' || state === 'warming') return 'bg-indigo-950/45 text-indigo-200 border-indigo-700/60';
    if (state === 'not_configured') return 'bg-amber-950/45 text-amber-300 border-amber-700/60';
    return 'bg-slate-900 text-slate-300 border-slate-700';
  }
  if (state === 'online') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (state === 'offline') return 'bg-red-50 text-red-700 border-red-200';
  if (state === 'standby') return 'bg-slate-100 text-slate-700 border-slate-200';
  if (state === 'starting' || state === 'warming') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  if (state === 'not_configured') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-gray-50 text-gray-600 border-gray-200';
};