import { GenerationSettings, VoiceOption, ClonedVoice, CharacterProfile } from '@/types';
import { ActiveTtsEngineKey } from '@/types';
import { normalizeSpeakerMapKey, resolveSpeakerMappedVoiceId, getStaticVoiceFallback, COUNTRY_TAG_BY_NAME } from './mainAppHelpers';
import { resolveEngineToken } from '@/shared/workspace/mainAppHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { FREE_TIER_ALLOWED_VOICE_IDS, ENGINE_ORDER, DEFAULT_SETTINGS } from './studioTypes';
import { resolvePublicVoiceLabel } from '@/shared/voices/voicePublicName';
import { VOICES, LANGUAGES } from '@/constants';
import { type VoiceLanguageBucket } from './studioTypes';

export const resolveVoiceAccessTier = (
  engine: GenerationSettings['engine'],
  voice: VoiceOption
): 'free' | 'pro' => {
  const explicit = String(voice.accessTier || '').trim().toLowerCase();
  if (explicit === 'free' || explicit === 'pro') return explicit as 'free' | 'pro';
  const allowlist = FREE_TIER_ALLOWED_VOICE_IDS[engine] || [];
  const allowed = new Set(allowlist.map((token) => String(token || '').trim().toLowerCase()));
  return allowed.has(String(voice.id || '').trim().toLowerCase()) ? 'free' : 'pro';
};

export const isVoiceLockedForFreeTier = (
  isFreeTierUser: boolean,
  engine: GenerationSettings['engine'],
  voice: VoiceOption
): boolean => {
  if (!isFreeTierUser) return false;
  return resolveVoiceAccessTier(engine, voice) === 'pro';
};

export const findSpeakerMappingKey = (
  mapping: Record<string, string> | undefined,
  speaker: string
): string => {
  if (!mapping || typeof mapping !== 'object') return '';
  const rawSpeaker = String(speaker || '');
  if (!rawSpeaker.trim()) return '';
  if (mapping[rawSpeaker]) return rawSpeaker;
  const trimmed = rawSpeaker.trim();
  if (trimmed && mapping[trimmed]) return trimmed;
  const normalizedTarget = normalizeSpeakerMapKey(rawSpeaker);
  if (!normalizedTarget) return '';
  for (const key of Object.keys(mapping)) {
    if (!key) continue;
    if (normalizeSpeakerMapKey(key) === normalizedTarget) return key;
  }
  return '';
};

export const resolveMappedVoiceForSpeaker = (
  speaker: string,
  mapping?: Record<string, string>
): string => (
  resolveSpeakerMappedVoiceId(mapping || {}, speaker)
);

export const upsertSpeakerVoiceMapping = (
  speaker: string,
  voiceId: string,
  mapping?: Record<string, string>
): Record<string, string> => {
  const nextMapping = { ...(mapping || {}) };
  const canonical = String(speaker || '').trim();
  if (!canonical) return nextMapping;
  const matchedKey = findSpeakerMappingKey(nextMapping, canonical);
  if (matchedKey && matchedKey !== canonical) delete nextMapping[matchedKey];
  nextMapping[canonical] = String(voiceId || '').trim();
  return nextMapping;
};

export const applyFreeTierVoiceGate = (
  resolveVoiceAccessTierFn: (engine: GenerationSettings['engine'], voice: VoiceOption) => 'free' | 'pro',
  engine: GenerationSettings['engine'],
  voices: VoiceOption[]
): VoiceOption[] => {
  return voices.map((voice) => {
    const tier = resolveVoiceAccessTierFn(engine, voice);
    return {
      ...voice,
      accessTier: tier,
      isPlanRestricted: typeof voice.isPlanRestricted === 'boolean' ? voice.isPlanRestricted : tier === 'pro',
    };
  });
};

export const resolveVoiceCountry = (voice: VoiceOption): string => {
  if (voice.country && voice.country.trim()) return voice.country.trim();
  const accent = (voice.accent || '').toLowerCase();
  if (accent.includes('india')) return 'India';
  if (accent.includes('united states') || accent.includes('american')) return 'United States';
  if (
    accent.includes('england') ||
    accent.includes('british') ||
    accent.includes('scottish') ||
    accent.includes('northern irish') ||
    accent.includes('united kingdom')
  ) {
    return 'United Kingdom';
  }
  if (accent.includes('canadian') || accent.includes('canada')) return 'Canada';
  if (accent.includes('australian') || accent.includes('australia')) return 'Australia';
  if (accent.includes('irish') || accent.includes('ireland')) return 'Ireland';
  return 'Unknown';
};

export const resolveVoiceAgeGroup = (voice: VoiceOption): string => {
  return (voice.ageGroup || 'Unknown').trim() || 'Unknown';
};

export const resolveVoicePersonaLabel = (voice: VoiceOption): string => {
  const gender = String(voice.gender || 'Unknown').trim();
  const ageGroup = resolveVoiceAgeGroup(voice).toLowerCase();
  const meta = `${voice.name || ''} ${voice.id || ''} ${voice.ageGroup || ''}`.toLowerCase();

  const isChild = /\b(child|kid|boy|girl|teen)\b/.test(`${ageGroup} ${meta}`);
  const isElder = /\b(elder|elderly|old|senior|aged|grand)\b/.test(`${ageGroup} ${meta}`);

  if (isChild) {
    if (gender === 'Female' || /\bgirl\b/.test(meta)) return 'Girl';
    if (gender === 'Male' || /\bboy\b/.test(meta)) return 'Boy';
    return 'Child';
  }
  if (isElder) {
    if (gender === 'Female' || /\b(lady|woman|female)\b/.test(meta)) return 'Old Lady';
    if (gender === 'Male' || /\b(man|male)\b/.test(meta)) return 'Old Man';
    return 'Elderly';
  }
  if (gender === 'Female') return 'Female Adult';
  if (gender === 'Male') return 'Male Adult';
  return 'Adult';
};

export const resolveVoiceCountryTag = (voice: VoiceOption): string => {
  const rawName = String(voice.name || '').trim();
  const trailingToken = rawName.split(/\s+/).filter(Boolean).pop() || '';
  if (/^[A-Za-z]{2,3}$/.test(trailingToken)) return trailingToken.toUpperCase();
  const normalizedCountry = resolveVoiceCountry(voice).trim().toLowerCase();
  if (!normalizedCountry || normalizedCountry === 'unknown') return '';
  return COUNTRY_TAG_BY_NAME[normalizedCountry] || normalizedCountry.slice(0, 3).toUpperCase();
};

export const resolveVoiceDisplayMeta = (voice: VoiceOption): { name: string; countryTag: string } => {
  const countryTag = resolveVoiceCountryTag(voice);
  const rawName = String(
    resolvePublicVoiceLabel(voice.name, voice.geminiVoiceName, voice.id)
    || voice.name
    || voice.geminiVoiceName
    || voice.id
    || ''
  ).trim();
  if (!rawName) return { name: 'Voice', countryTag };

  const tokens = rawName.split(/\s+/).filter(Boolean);
  const trailingToken = tokens[tokens.length - 1] || '';
  if (countryTag && trailingToken.toUpperCase() === countryTag) {
    const strippedName = tokens.slice(0, -1).join(' ').trim();
    if (strippedName) return { name: strippedName, countryTag };
  }

  const countryName = resolveVoiceCountry(voice);
  if (countryTag && countryName && countryName !== 'Unknown') {
    const loweredRaw = rawName.toLowerCase();
    const loweredCountry = countryName.toLowerCase();
    if (loweredRaw.endsWith(` ${loweredCountry}`)) {
      const strippedName = rawName.slice(0, rawName.length - loweredCountry.length - 1).trim();
      if (strippedName) return { name: strippedName, countryTag };
    }
  }
  return { name: rawName, countryTag };
};

export const resolveVoiceDisplayLabel = (voice: VoiceOption): string => {
  const meta = resolveVoiceDisplayMeta(voice);
  return meta.countryTag ? `${meta.name} [${meta.countryTag}]` : meta.name;
};

export const withVoiceMeta = (
  voice: VoiceOption,
  engine: GenerationSettings['engine']
): VoiceOption => {
  const tier = resolveVoiceAccessTier(engine, voice);
  const publicName = resolvePublicVoiceLabel(voice.name, voice.geminiVoiceName, voice.id)
    || String(voice.name || '').trim()
    || String(voice.geminiVoiceName || '').trim()
    || String(voice.id || '').trim()
    || 'Voice';
  return {
    ...voice,
    name: publicName,
    engine,
    country: resolveVoiceCountry(voice),
    ageGroup: resolveVoiceAgeGroup(voice),
    accessTier: tier,
    isPlanRestricted: typeof voice.isPlanRestricted === 'boolean' ? voice.isPlanRestricted : tier === 'pro',
  };
};

export const getStaticVoicesForEngine = (
  engine: GenerationSettings['engine'],
  clonedVoices: ClonedVoice[],
  withVoiceMetaFn: (voice: VoiceOption, engine: GenerationSettings['engine']) => VoiceOption
): VoiceOption[] => {
  const clonedCatalog = clonedVoices.filter((voice) => {
    const sourceEngine = String(voice.sourceVoiceEngine || '').trim();
    if (!sourceEngine) return true;
    return resolveEngineToken(sourceEngine) === engine;
  });
  return [
    ...getStaticVoiceFallback(engine).map((voice) => withVoiceMetaFn(voice, engine)),
    ...clonedCatalog.map((voice) =>
      withVoiceMetaFn(
        {
          ...voice,
          country: voice.country || 'Unknown',
          ageGroup: voice.ageGroup || 'Unknown',
        },
        engine
      )
    ),
  ];
};

export const mergeVoiceCatalogs = (primary: VoiceOption[], fallback: VoiceOption[]): VoiceOption[] => {
  const out: VoiceOption[] = [];
  const seen = new Set<string>();
  const push = (voice: VoiceOption) => {
    const key = String(voice.id || '').trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(voice);
  };
  primary.forEach(push);
  fallback.forEach(push);
  return out;
};

export const getEngineVoiceCatalog = (
  engine: GenerationSettings['engine'],
  runtimeVoiceCatalogs: Record<ActiveTtsEngineKey, VoiceOption[]>,
  clonedVoices: ClonedVoice[],
  withVoiceMetaFn: (voice: VoiceOption, engine: GenerationSettings['engine']) => VoiceOption,
  isGemRuntimeEngineFn: (engine: GenerationSettings['engine']) => boolean,
  applyFreeTierVoiceGateFn: (
    resolveFn: (engine: GenerationSettings['engine'], voice: VoiceOption) => 'free' | 'pro',
    engine: GenerationSettings['engine'],
    voices: VoiceOption[]
  ) => VoiceOption[]
): VoiceOption[] => {
  const runtimeVoices = runtimeVoiceCatalogs[engine] || [];
  if (isGemRuntimeEngineFn(engine)) {
    const runtimeBase = runtimeVoices.map((voice) => withVoiceMetaFn(voice, engine));
    const staticBase = getStaticVoiceFallback(engine).map((voice) => withVoiceMetaFn(voice, engine));
    const baseVoices = mergeVoiceCatalogs(runtimeBase, staticBase);
    const cloneVoices = clonedVoices.filter((voice) => {
      const sourceEngine = String(voice.sourceVoiceEngine || '').trim();
      if (!sourceEngine) return true;
      return resolveEngineToken(sourceEngine) === engine;
    }).map((voice) =>
      withVoiceMetaFn(
        {
          ...voice,
          country: voice.country || 'Unknown',
          ageGroup: voice.ageGroup || 'Unknown',
        },
        engine
      )
    );
    return applyFreeTierVoiceGateFn(resolveVoiceAccessTier, engine, [...baseVoices, ...cloneVoices]);
  }
  const runtimeCatalog = runtimeVoices.map((voice) => withVoiceMetaFn(voice, engine));
  const staticCatalog = getStaticVoicesForEngine(engine, clonedVoices, withVoiceMetaFn);
  return applyFreeTierVoiceGateFn(resolveVoiceAccessTier, engine, mergeVoiceCatalogs(runtimeCatalog, staticCatalog));
};

export const getVoiceById = (
  voiceId: string,
  getEngineVoiceCatalogFn: (engine: GenerationSettings['engine']) => VoiceOption[]
): VoiceOption | undefined => {
  if (!voiceId) return undefined;
  for (const engine of ENGINE_ORDER) {
    const found = getEngineVoiceCatalogFn(engine).find((voice) => voice.id === voiceId);
    if (found) return found;
  }
  return undefined;
};

export const getValidVoiceIdForEngine = (
  engine: GenerationSettings['engine'],
  candidateId: string,
  getEngineVoiceCatalogFn: (engine: GenerationSettings['engine']) => VoiceOption[],
  isFreeTierUser: boolean
): string => {
  const catalog = getEngineVoiceCatalogFn(engine);
  if (!catalog.length) return candidateId;
  const validIds = new Set(catalog.map((voice) => voice.id));
  const freeVoiceId = catalog.find((voice) => resolveVoiceAccessTier(engine, voice) === 'free')?.id || '';
  const fallbackVoiceId = freeVoiceId || catalog[0]?.id || candidateId;
  const resolvedId = validIds.has(candidateId) ? candidateId : fallbackVoiceId;
  if (!isFreeTierUser) return resolvedId;
  const resolvedVoice = catalog.find((voice) => voice.id === resolvedId);
  if (resolvedVoice && resolveVoiceAccessTier(engine, resolvedVoice) === 'pro') {
    return fallbackVoiceId;
  }
  return resolvedId;
};

export const selectVoiceIdFromCatalog = (
  engine: GenerationSettings['engine'],
  catalog: VoiceOption[],
  candidateId: string,
  isFreeTierUser: boolean
): string => {
  if (!catalog.length) return candidateId;
  const validIds = new Set(catalog.map((voice) => voice.id));
  const freeVoiceId = catalog.find((voice) => resolveVoiceAccessTier(engine, voice) === 'free')?.id || '';
  const fallbackVoiceId = freeVoiceId || catalog[0]?.id || candidateId;
  const resolvedId = validIds.has(candidateId) ? candidateId : fallbackVoiceId;
  if (!isFreeTierUser) return resolvedId;
  const resolvedVoice = catalog.find((voice) => voice.id === resolvedId);
  if (resolvedVoice && resolveVoiceAccessTier(engine, resolvedVoice) === 'pro') {
    return fallbackVoiceId;
  }
  return resolvedId;
};

export const normalizeLanguageCode = (value?: string | null): string => {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return 'en';
  if (raw === 'auto') return 'en';
  return raw.split(/[-_]/)[0] || 'en';
};

export const inferLanguageFromSample = (sample: string): string => {
  const value = String(sample || '');
  if (!value.trim()) return 'unknown';
  if (/[\u0900-\u097F]/.test(value)) return 'hi';
  if (/\b(kya|kyu|kaise|main|tum|aap|hai|hain|tha|thi|kar|mera|meri|nahi|acha|accha)\b/i.test(value)) return 'hi';
  if (/[\u4e00-\u9fff]/.test(value)) return 'zh';
  if (/[\u3040-\u309f\u30a0-\u30ff]/.test(value)) return 'ja';
  if (/[\uac00-\ud7af]/.test(value)) return 'ko';
  return 'en';
};

export const resolveTextLanguageCode = (
  sample: string,
  settings: GenerationSettings,
  detectedLang: string | null,
  inferLanguageFromSampleFn: (sample: string) => string,
  normalizeLanguageCodeFn: (value?: string | null) => string
): string => {
  if (settings.language && settings.language !== 'Auto') {
    const configured = LANGUAGES.find(
      (entry) => entry.name === settings.language || entry.code.toLowerCase() === settings.language.toLowerCase()
    );
    return normalizeLanguageCodeFn(configured?.code || settings.language);
  }
  const inferred = inferLanguageFromSampleFn(sample);
  if (inferred !== 'unknown') return normalizeLanguageCodeFn(inferred);
  if (detectedLang) return normalizeLanguageCodeFn(detectedLang);
  if (settings.engine === 'VECTOR') return 'auto';
  return 'en';
};

export const isHindiFamilyLanguage = (code: string): boolean => {
  return new Set(['hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'ur', 'ne', 'si']).has(code);
};

export const resolveVoiceLanguageBucket = (voice: VoiceOption): VoiceLanguageBucket => {
  const id = String(voice.id || '').toLowerCase();
  const accentMeta = String(voice.accent || '').toLowerCase();
  const nameMeta = String(voice.name || '').toLowerCase();
  const meta = `${nameMeta} ${accentMeta} ${voice.country || ''}`.toLowerCase();
  if (meta.includes('multilingual') || id.includes('multilingual')) return 'multi';

  const hindiLike =
    accentMeta.includes('hindi') ||
    accentMeta.includes('hinglish') ||
    nameMeta.includes('hindi') ||
    nameMeta.includes('devanagari') ||
    id.startsWith('hf_') ||
    id.startsWith('hm_') ||
    id.includes('_hi_');
  if (hindiLike) return 'hi';

  const englishLike =
    meta.includes('english') ||
    meta.includes('american') ||
    meta.includes('british') ||
    meta.includes('australian') ||
    meta.includes('canadian') ||
    meta.includes('irish') ||
    meta.includes('scottish') ||
    id.startsWith('af_') ||
    id.startsWith('am_') ||
    id.startsWith('bf_') ||
    id.startsWith('bm_') ||
    /^v\d+$/.test(id);
  if (englishLike) return 'en';
  return 'other';
};

export const voiceMatchesLanguage = (
  voice: VoiceOption,
  engine: GenerationSettings['engine'],
  languageCode: string,
  isGemRuntimeEngineFn: (engine: GenerationSettings['engine']) => boolean
): boolean => {
  if (isGemRuntimeEngineFn(engine)) return true;
  const normalized = normalizeLanguageCode(languageCode);
  const bucket = resolveVoiceLanguageBucket(voice);
  if (bucket === 'multi') return true;
  if (isHindiFamilyLanguage(normalized)) return bucket === 'hi';
  if (normalized === 'en') return bucket === 'en';
  return bucket === 'en' || bucket === 'other';
};

export const getLanguageScopedVoiceCatalog = (
  engine: GenerationSettings['engine'],
  languageCode: string,
  getEngineVoiceCatalogFn: (engine: GenerationSettings['engine']) => VoiceOption[],
  isGemRuntimeEngineFn: (engine: GenerationSettings['engine']) => boolean,
  preserveVoiceIds: string[] = []
): VoiceOption[] => {
  const catalog = getEngineVoiceCatalogFn(engine);
  if (!catalog.length) return [];
  const filtered =
    isGemRuntimeEngineFn(engine)
      ? catalog
      : catalog.filter((voice) => voiceMatchesLanguage(voice, engine, languageCode, isGemRuntimeEngineFn));
  let scoped: VoiceOption[] = [];
  if (isGemRuntimeEngineFn(engine)) {
    scoped = catalog;
  } else if (filtered.length > 0 && filtered.length < catalog.length) {
    const preferred = new Set(filtered.map((voice) => voice.id));
    const fallback = catalog.filter((voice) => !preferred.has(voice.id));
    scoped = [...filtered, ...fallback];
  } else {
    scoped = filtered.length > 0 ? filtered : catalog;
  }
  if (!preserveVoiceIds.length) return scoped;

  const seen = new Set(scoped.map((voice) => voice.id));
  const preserved = preserveVoiceIds
    .map((id) => catalog.find((voice) => voice.id === id))
    .filter((voice): voice is VoiceOption => {
      if (!voice) return false;
      return !seen.has(voice.id);
    });
  return [...preserved, ...scoped];
};

export const normalizeStudioSpeakerHeaders = (source: string): string => {
  const { normalizeSpeakerHeaderScript } = require('./mainAppHelpers');
  return normalizeSpeakerHeaderScript(String(source || ''));
};

export const getStudioRailTabDotClassName = (
  isActive: boolean,
  isDisabled: boolean,
  isDarkUi: boolean
): string => {
  if (isActive) {
    return isDarkUi ? 'bg-cyan-300' : 'bg-cyan-500';
  }
  if (isDisabled) {
    return isDarkUi ? 'bg-slate-700/90' : 'bg-gray-300';
  }
  return isDarkUi ? 'bg-slate-500/80' : 'bg-slate-400';
};