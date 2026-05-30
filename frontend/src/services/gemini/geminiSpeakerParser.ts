import { extractEmotionAndCrewTags, normalizeEmotionTag } from "../emotionTagRules";
import { SFX_LIBRARY } from '@/constants';
import { SoundEffect } from '@/types';

// --- GENDER DETECTION HEURISTICS ---
// Common indicators for gender guessing when AI isn't available
const MALE_INDICATORS = ['mr', 'lord', 'king', 'sir', 'father', 'dad', 'uncle', 'brother', 'boy', 'man', 'he', 'him', 'his', 'john', 'david', 'michael', 'james', 'robert', 'william', 'joseph', 'thomas', 'charles', 'christopher', 'daniel', 'matthew', 'anthony', 'mark', 'donald', 'steven', 'paul', 'andrew', 'joshua', 'kenneth', 'kevin', 'brian', 'george', 'edward', 'ronald', 'timothy', 'jason', 'jeffrey', 'ryan', 'jacob', 'gary', 'nicholas', 'eric', 'jonathan', 'stephen', 'larry', 'justin', 'scott', 'brandon', 'benjamin', 'samuel', 'gregory', 'frank', 'alexander', 'raymond', 'patrick', 'jack', 'dennis', 'jerry', 'tyler', 'aaron', 'jose', 'adam', 'henry', 'nathan', 'douglas', 'zachary', 'peter', 'kyle', 'walter', 'ethan', 'jeremy', 'harold', 'keith', 'christian', 'roger', 'noah', 'gerald', 'terry', 'sean', 'austin', 'carl', 'arthur', 'lawrence', 'dylan', 'jesse', 'jordan', 'bryan', 'billy', 'joe', 'bruce', 'gabriel', 'logan', 'albert', 'willie', 'alan', 'juan', 'wayne', 'elijah', 'randy', 'roy', 'vincent', 'ralph', 'eugene', 'russell', 'bobby', 'mason', 'philip', 'louis', 'detective', 'officer', 'sergeant', 'captain', 'commander', 'chief', 'boss', 'guard', 'soldier'];
const FEMALE_INDICATORS = ['mrs', 'ms', 'miss', 'lady', 'queen', 'madam', 'mother', 'mom', 'aunt', 'sister', 'girl', 'woman', 'she', 'her', 'hers', 'mary', 'patricia', 'jennifer', 'linda', 'elizabeth', 'barbara', 'susan', 'jessica', 'sarah', 'karen', 'nancy', 'lisa', 'betty', 'margaret', 'sandra', 'ashley', 'kimberly', 'emily', 'donna', 'michelle', 'dorothy', 'carol', 'amanda', 'melissa', 'deborah', 'stephanie', 'rebecca', 'sharon', 'laura', 'cynthia', 'kathleen', 'amy', 'shirley', 'angela', 'helen', 'anna', 'brenda', 'pamela', 'nicole', 'samantha', 'katherine', 'emma', 'ruth', 'christine', 'catherine', 'debra', 'rachel', 'carolyn', 'janet', 'virginia', 'maria', 'heather', 'diane', 'julie', 'joyce', 'evelyn', 'joan', 'victoria', 'kelly', 'christina', 'lauren', 'frances', 'martha', 'judith', 'cheryl', 'megan', 'andrea', 'olivia', 'ann', 'alice', 'jean', 'doris', 'jacqueline', 'kathryn', 'hannah', 'julia', 'gloria', 'teresa', 'velma', 'sara', 'janice', 'phyllis', 'marie', 'julia', 'grace', 'judy', 'theresa', 'madison', 'beverly', 'denise', 'marilyn', 'amber', 'danielle', 'rose', 'brittany', 'diana', 'abigail', 'natalie', 'jane', 'lori', 'alexis', 'tiffany', 'kayla', 'witch', 'princess', 'bride', 'nurse', 'waitress', 'actress'];

export function guessGenderFromName(name: string): 'Male' | 'Female' | 'Unknown' {
  const raw = String(name || '').trim();
  const n = raw.toLowerCase().trim();
  const parts = n.split(' ');

  // Hindi + Hinglish kinship/title hints.
  if (/(?:\u092e\u093e\u0901|\u0906\u0902\u091f\u0940|\u0926\u0940\u0926\u0940|\u092c\u0939\u0928|\u092e\u0948\u0921\u092e|\u0936\u094d\u0930\u0940\u092e\u0924\u0940)/u.test(raw)) {
    return 'Female';
  }
  if (/(?:\u092a\u093e\u092a\u093e|\u091a\u093e\u091a\u093e|\u092d\u093e\u0908|\u092d\u0948\u092f\u093e|\u0938\u0930|\u0936\u094d\u0930\u0940\u092e\u093e\u0928)/u.test(raw)) {
    return 'Male';
  }
  if (/\b(mom|mother|mummy|maa|aunty|aunt|didi|sister|madam|mrs|ms)\b/i.test(n)) {
    return 'Female';
  }
  if (/\b(dad|father|papa|uncle|brother|bhai|bhaiya|sir|mr)\b/i.test(n)) {
    return 'Male';
  }
  
  // Check full name parts
  for (const part of parts) {
    if (MALE_INDICATORS.includes(part)) return 'Male';
    if (FEMALE_INDICATORS.includes(part)) return 'Female';
  }
  
  // Suffix checks (rough heuristics for English)
  if (n.endsWith('a') || n.endsWith('ie') || n.endsWith('elle') || n.endsWith('i') || n.endsWith('enne') || n.endsWith('ine')) return 'Female';
  if (n.endsWith('o') || n.endsWith('us') || n.endsWith('er') || n.endsWith('or') || n.endsWith('son') || n.endsWith('an')) return 'Male';
  
  return 'Unknown';
}

export type SpeakerAgeGroup = 'Child' | 'Adult' | 'Elderly' | 'Unknown';

const CHILD_AGE_INDICATORS = [
  'child', 'kid', 'boy', 'girl', 'teen', 'son', 'daughter', 'school', 'student',
  'beta', 'bacha', 'bachi', 'ladka', 'ladki', 'baccha',
];

const ELDER_AGE_INDICATORS = [
  'elder', 'elderly', 'old', 'senior', 'aged', 'grandpa', 'grandma', 'grandfather', 'grandmother',
  'dada', 'dadi', 'nana', 'nani', 'uncle', 'aunty', 'auntie', 'buzurg', 'vridh',
];

const normalizeAgeGroupToken = (value: string): SpeakerAgeGroup => {
  const token = String(value || '').trim().toLowerCase();
  if (!token) return 'Unknown';
  if (token.includes('young') && token.includes('adult')) return 'Adult';
  if (token.includes('adult')) return 'Adult';
  if (CHILD_AGE_INDICATORS.some((item) => token.includes(item))) return 'Child';
  if (ELDER_AGE_INDICATORS.some((item) => token.includes(item))) return 'Elderly';
  return 'Unknown';
};

export function guessAgeGroupFromSpeaker(name: string): SpeakerAgeGroup {
  const raw = String(name || '').trim();
  if (!raw) return 'Unknown';
  const normalized = raw.toLowerCase();

  if (
    /(?:\u092c\u091a\u094d\u091a\u093e|\u092c\u091a\u094d\u091a\u0940|\u0932\u0921\u093c\u0915\u093e|\u0932\u0921\u093c\u0915\u0940|\u0915\u093f\u0936\u094b\u0930)/u.test(raw)
  ) {
    return 'Child';
  }
  if (
    /(?:\u092c\u0941\u091c\u0941\u0930\u094d\u0917|\u0935\u0943\u0926\u094d\u0927|\u0926\u093e\u0926\u093e|\u0926\u093e\u0926\u0940|\u0928\u093e\u0928\u093e|\u0928\u093e\u0928\u0940)/u.test(raw)
  ) {
    return 'Elderly';
  }

  if (CHILD_AGE_INDICATORS.some((item) => normalized.includes(item))) return 'Child';
  if (ELDER_AGE_INDICATORS.some((item) => normalized.includes(item))) return 'Elderly';
  return 'Unknown';
}

const inferVoiceAgeGroup = (voice: { ageGroup?: string; name?: string; id?: string }): SpeakerAgeGroup => {
  const fromAgeGroup = normalizeAgeGroupToken(String(voice?.ageGroup || ''));
  if (fromAgeGroup !== 'Unknown') return fromAgeGroup;
  const fromName = normalizeAgeGroupToken(String(voice?.name || ''));
  if (fromName !== 'Unknown') return fromName;
  return normalizeAgeGroupToken(String(voice?.id || ''));
};

export const filterVoicesByAgeGroup = <T extends { ageGroup?: string; name?: string; id?: string }>(
  voices: T[],
  ageGroup: SpeakerAgeGroup
): T[] => {
  if (ageGroup === 'Unknown') return voices;
  return voices.filter((voice) => inferVoiceAgeGroup(voice) === ageGroup);
};

// --- ROBUST REGEX FOR MULTI-SPEAKER & SFX ---
// Supports multilingual names, mixed punctuation, and multi-tag headers:
// "Mohan (Shouting, Crying): ...", "à¤®à¤¾à¤ (Angry): ...", "Narrator: ..."
export const SPEAKER_REGEX = /^(?:\[[^\]\n]{1,24}\]\s*)?(\*+)?([\p{L}\p{N}][\p{L}\p{M}\p{N}\s.'â€™_-]{0,58}?)(?:\s*[\(\[]([^\)\]]{1,120})[\)\]])?(\*+)?\s*[:ï¼š]\s*(.*)$/su;
export const SFX_REGEX = /^(?:\[|\()(?:SFX|sfx|Sound|SOUND|Music|MUSIC|à¤§à¥à¤µà¤¨à¤¿|à¤¸à¤‚à¤—à¥€à¤¤)[:ï¼š\s]?\s*([^\]\)]+)(?:\]|\))/iu;

const SPEAKER_IGNORE_PREFIXES = [
  'chapter', 'scene', 'part', 'note', 'end', 'sfx',
  'unknown', 'start', 'recap', 'prologue', 'epilogue',
  'act', 'time', 'location', 'title', 'intro', 'outro',
  'credits', 'background', 'camera', 'fade', 'music', 'sound',
  'à¤…à¤§à¥à¤¯à¤¾à¤¯', 'à¤¦à¥ƒà¤¶à¥à¤¯', 'à¤­à¤¾à¤—', 'à¤¸à¤®à¤¾à¤ªà¥à¤¤', 'à¤¶à¥€à¤°à¥à¤·à¤•', 'à¤¸à¤‚à¤—à¥€à¤¤', 'à¤§à¥à¤µà¤¨à¤¿'
];

const normalizeSpeakerName = (raw: string): string => (
  String(raw || '')
    .replace(/^\*+|\*+$/g, '')
    .replace(/[\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
);

export const normalizeSpeakerMapKey = (raw: string): string => (
  normalizeSpeakerName(raw)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
);

const findSpeakerMappingKey = (
  speakerMapping: Record<string, string> | undefined,
  speaker: string,
): string => {
  if (!speakerMapping || typeof speakerMapping !== 'object') return '';
  const rawSpeaker = String(speaker || '');
  if (!rawSpeaker.trim()) return '';
  if (speakerMapping[rawSpeaker]) return rawSpeaker;
  const trimmed = rawSpeaker.trim();
  if (trimmed && speakerMapping[trimmed]) return trimmed;

  const normalizedTarget = normalizeSpeakerMapKey(rawSpeaker);
  if (!normalizedTarget) return '';

  for (const key of Object.keys(speakerMapping)) {
    if (!key) continue;
    if (normalizeSpeakerMapKey(key) === normalizedTarget) {
      return key;
    }
  }
  return '';
};

export const resolveSpeakerMappedVoiceId = (
  speakerMapping: Record<string, string> | undefined,
  speaker: string,
): string => {
  const matchedKey = findSpeakerMappingKey(speakerMapping, speaker);
  if (!matchedKey) return '';
  return String(speakerMapping?.[matchedKey] || '').trim();
};

const isLikelySpeakerName = (name: string): boolean => {
  const normalized = normalizeSpeakerName(name);
  if (!normalized) return false;
  if (normalized.length > 60) return false;
  if (!/[\p{L}]/u.test(normalized)) return false;
  if (/^\d+$/.test(normalized)) return false;

  const lower = normalized.toLowerCase();
  if (SPEAKER_IGNORE_PREFIXES.some((prefix) => lower.startsWith(prefix))) return false;
  if (normalized.split(' ').length > 8) return false;
  return true;
};

const addCrewCueToDialogue = (dialogue: string, crewTags: string[]): string => {
  const cleanedDialogue = String(dialogue || '').trim();
  if (!cleanedDialogue) return '';
  if (!crewTags.length) return cleanedDialogue;
  return `[${crewTags.join(', ')}] ${cleanedDialogue}`;
};

interface ParsedSpeakerLine {
  speaker: string;
  dialogue: string;
  emotion: string;
  emotionTags: string[];
  crewTags: string[];
}

export const parseSpeakerLine = (line: string): ParsedSpeakerLine | null => {
  const match = String(line || '').match(SPEAKER_REGEX);
  if (!match) return null;

  const speaker = normalizeSpeakerName(match[2] || '');
  if (!isLikelySpeakerName(speaker)) return null;

  const dialogue = String(match[5] || '').trim();
  const tags = extractEmotionAndCrewTags(match[3]);
  const normalizedPrimaryEmotion = normalizeEmotionTag(tags.primaryEmotion) || 'Neutral';

  return {
    speaker,
    dialogue,
    emotion: normalizedPrimaryEmotion,
    emotionTags: tags.emotionTags,
    crewTags: tags.crewTags,
  };
};

const INLINE_BRACKET_SPEAKER_REGEX = /\[([^\]\n:]{1,40})\]/g;
const INLINE_BRACKET_SFX_TOKEN_REGEX = /^(sfx|sound|music|bgm|fx|noise|ambient|ambience)\b/i;

const normalizeInlineBracketSpeakerScript = (text: string): string => {
  const source = String(text || '').replace(/\r/g, '');
  if (!source.includes('[') || !source.includes(']')) return source;

  const lines = source.split('\n');
  const normalizedLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = String(rawLine || '').trim();
    if (!trimmed) {
      normalizedLines.push('');
      continue;
    }
    if (SFX_REGEX.test(trimmed) || parseSpeakerLine(trimmed)) {
      normalizedLines.push(trimmed);
      continue;
    }

    const allMarkers = Array.from(trimmed.matchAll(INLINE_BRACKET_SPEAKER_REGEX));
    if (allMarkers.length === 0) {
      normalizedLines.push(trimmed);
      continue;
    }

    const leadingWhitespace = (String(rawLine || '').match(/^\s*/) || [''])[0].length;
    const firstMarker = allMarkers[0];
    if (!firstMarker || (firstMarker.index ?? -1) > leadingWhitespace) {
      normalizedLines.push(trimmed);
      continue;
    }

    const speakerMarkers = allMarkers
      .map((marker) => {
        const label = normalizeSpeakerName(String(marker[1] || ''));
        if (!label || !isLikelySpeakerName(label)) return null;
        if (INLINE_BRACKET_SFX_TOKEN_REGEX.test(label)) return null;
        return {
          speaker: label,
          start: Number(marker.index || 0),
          end: Number((marker.index || 0) + String(marker[0] || '').length),
        };
      })
      .filter((item): item is { speaker: string; start: number; end: number } => Boolean(item));

    if (speakerMarkers.length === 0) {
      normalizedLines.push(trimmed);
      continue;
    }

    const converted: string[] = [];
    for (let i = 0; i < speakerMarkers.length; i += 1) {
      const marker = speakerMarkers[i];
      if (!marker) continue;
      const nextStart = speakerMarkers[i + 1]?.start ?? trimmed.length;
      let dialogue = trimmed.slice(marker.end, nextStart).trim();
      if (dialogue.startsWith(':')) dialogue = dialogue.slice(1).trim();
      if (!dialogue) continue;
      converted.push(`${marker.speaker}: ${dialogue}`);
    }

    if (converted.length === 0) {
      normalizedLines.push(trimmed);
      continue;
    }
    normalizedLines.push(...converted);
  }

  return normalizedLines.join('\n');
};

const ATTRIBUTION_VERB_PATTERN =
  '(?:à¤•à¤¹à¤¾|à¤•à¤¹à¤•à¤°|à¤•à¤¹à¤¤à¥€|à¤•à¤¹à¤¤à¤¾|à¤¬à¥‹à¤²à¤¾|à¤¬à¥‹à¤²à¥€|à¤ªà¥‚à¤›à¤¾|à¤ªà¥‚à¤›à¥€|à¤šà¤¿à¤²à¥à¤²à¤¾à¤¯à¤¾|à¤šà¤¿à¤²à¥à¤²à¤¾à¤ˆ|à¤œà¤µà¤¾à¤¬ à¤¦à¤¿à¤¯à¤¾|à¤‰à¤¤à¥à¤¤à¤° à¤¦à¤¿à¤¯à¤¾|à¤¬à¤¤à¤¾à¤¯à¤¾|à¤¬à¤¤à¤¾à¤ˆ|said|asked|replied|shouted|whispered|told)';

const normalizeAttributionText = (value: string): string => (
  String(value || '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
);

const extractFirstQuotedSegment = (value: string): string => {
  const match = String(value || '').match(/["â€œâ€']([^"â€œâ€']{2,320})["â€œâ€']/u);
  return match ? String(match[1] || '').trim() : '';
};

const buildSpeakerHeader = (speaker: string, parsed: ParsedSpeakerLine): string => {
  const tags = [parsed.emotion || 'Neutral', ...parsed.crewTags].filter(Boolean);
  return `${speaker} (${tags.join(', ')}): ${parsed.dialogue}`;
};

const isWeakSpeakerToken = (speaker: string): boolean => {
  const token = normalizeSpeakerName(speaker).toLowerCase();
  if (!token) return true;
  if (token.length <= 2) return true;
  return new Set([
    'unknown',
    'unknown speaker',
    'speaker',
    'someone',
    'he',
    'she',
    'they',
    'vo',
    'woh',
    'wo',
    'usne',
    'vah',
    '\u0935\u094b',
    '\u0935\u0939',
    '\u0909\u0938\u0928\u0947',
  ]).has(token);
};

const normalizeHeaderKey = (value: string): string => (
  normalizeSpeakerName(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
);

const normalizeScriptTextLine = (line: string): string => (
  String(line || '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, ' ')
    .replace(/[â€œâ€"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
);

const normalizeDirectedTitleMeta = (sourceText: string, directedScript: string): string => {
  const lines = String(directedScript || '').split('\n');
  const firstIndex = lines.findIndex((line) => String(line || '').trim().length > 0);
  if (firstIndex < 0) return directedScript;

  const firstLine = String(lines[firstIndex] || '').trim();
  if (parseSpeakerLine(firstLine) || SFX_REGEX.test(firstLine)) return directedScript;

  const sourceFirstLine = String(sourceText || '')
    .split('\n')
    .map((line) => String(line || '').trim())
    .find((line) => line.length > 0) || '';
  const normalizedFirst = normalizeScriptTextLine(firstLine).toLowerCase();
  const normalizedSourceFirst = normalizeScriptTextLine(sourceFirstLine).toLowerCase();
  const looksLikeTitle =
    normalizedFirst.length > 0 &&
    normalizedFirst.length <= 120 &&
    (
      normalizedFirst === normalizedSourceFirst ||
      /\b(title|story|chapter)\b/i.test(normalizedFirst) ||
      /(?:\u0915\u0939\u093e\u0928\u0940|\u0936\u0940\u0930\u094d\u0937\u0915|\u0905\u0927\u094d\u092f\u093e\u092f)/u.test(firstLine)
    );
  if (!looksLikeTitle) return directedScript;

  lines[firstIndex] = `Narrator (Neutral): ${firstLine.replace(/^["â€œâ€']|["â€œâ€']$/g, '').trim()}`;
  return lines.join('\n');
};

const extractQuoteAttributionsFromSource = (sourceText: string): Map<string, string> => {
  const mapping = new Map<string, string>();
  const source = String(sourceText || '');
  if (!source.trim()) return mapping;

  // Pattern A: Speaker ... said, "quote"
  const patternA = new RegExp(
    `([\\p{L}\\p{M}\\p{N}][\\p{L}\\p{M}\\p{N}\\s.'_-]{0,60}?)\\s*(?:à¤¨à¥‡\\s*)?${ATTRIBUTION_VERB_PATTERN}\\s*[,ï¼Œ:ï¼š-]?\\s*["â€œâ€']([^"â€œâ€']{2,320})["â€œâ€']`,
    'giu'
  );
  for (const match of source.matchAll(patternA)) {
    const speaker = normalizeSpeakerName(String(match[1] || ''));
    const quote = normalizeAttributionText(String(match[2] || ''));
    if (!speaker || !quote || !isLikelySpeakerName(speaker)) continue;
    if (!mapping.has(quote)) mapping.set(quote, speaker);
  }

  // Pattern B: "quote," Speaker said ...
  const patternB = new RegExp(
    `["â€œâ€']([^"â€œâ€']{2,320})["â€œâ€']\\s*[,ï¼Œ]?\\s*([\\p{L}\\p{M}\\p{N}][\\p{L}\\p{M}\\p{N}\\s.'_-]{0,60}?)\\s*(?:à¤¨à¥‡\\s*)?${ATTRIBUTION_VERB_PATTERN}`,
    'giu'
  );
  for (const match of source.matchAll(patternB)) {
    const quote = normalizeAttributionText(String(match[1] || ''));
    const speaker = normalizeSpeakerName(String(match[2] || ''));
    if (!speaker || !quote || !isLikelySpeakerName(speaker)) continue;
    if (!mapping.has(quote)) mapping.set(quote, speaker);
  }

  return mapping;
};

const resolveAttributedSpeaker = (dialogue: string, quoteSpeakerMap: Map<string, string>): string | undefined => {
  const directQuote = normalizeAttributionText(extractFirstQuotedSegment(dialogue));
  if (directQuote && quoteSpeakerMap.has(directQuote)) return quoteSpeakerMap.get(directQuote);

  const normalizedDialogue = normalizeAttributionText(dialogue);
  if (!normalizedDialogue) return undefined;
  if (quoteSpeakerMap.has(normalizedDialogue)) return quoteSpeakerMap.get(normalizedDialogue);
  return undefined;
};

export const enforceAttributionFidelity = (
  sourceText: string,
  directedScript: string
): { script: string; rewrites: number } => {
  const normalizedDirected = normalizeDirectedTitleMeta(sourceText, directedScript);
  const lines = String(normalizedDirected || '').split('\n');
  if (!lines.length) return { script: normalizedDirected, rewrites: 0 };

  const quoteSpeakerMap = extractQuoteAttributionsFromSource(sourceText);
  if (!quoteSpeakerMap.size) return { script: normalizedDirected, rewrites: 0 };

  const aliasMap = new Map<string, string>();
  let rewrites = 0;

  const rewrittenLines = lines.map((line) => {
    const trimmed = String(line || '').trim();
    if (!trimmed || SFX_REGEX.test(trimmed)) return line;

    const parsed = parseSpeakerLine(trimmed);
    if (!parsed) {
      const quoted = extractFirstQuotedSegment(trimmed);
      const attributed = quoted ? resolveAttributedSpeaker(quoted, quoteSpeakerMap) : undefined;
      if (attributed && isLikelySpeakerName(attributed)) {
        rewrites += 1;
        return `${attributed} (Neutral): ${quoted || trimmed}`;
      }
      return line;
    }

    const speakerKey = normalizeHeaderKey(parsed.speaker);
    let nextSpeaker = aliasMap.get(speakerKey) || parsed.speaker;
    const attributedSpeaker = resolveAttributedSpeaker(parsed.dialogue, quoteSpeakerMap);
    if (attributedSpeaker && isLikelySpeakerName(attributedSpeaker)) {
      const normalizedDialogue = normalizeAttributionText(parsed.dialogue);
      const exactDialogueSpeaker = normalizedDialogue ? quoteSpeakerMap.get(normalizedDialogue) : undefined;
      const canRewrite =
        /^narrator$/i.test(parsed.speaker) ||
        isWeakSpeakerToken(parsed.speaker) ||
        normalizeAttributionText(parsed.speaker) === normalizeAttributionText(attributedSpeaker) ||
        exactDialogueSpeaker === attributedSpeaker;
      if (canRewrite && nextSpeaker !== attributedSpeaker) {
        aliasMap.set(speakerKey, attributedSpeaker);
        nextSpeaker = attributedSpeaker;
      }
    } else if (/^narrator$/i.test(parsed.speaker)) {
      const quoted = extractFirstQuotedSegment(parsed.dialogue);
      if (quoted) {
        rewrites += 1;
        return `Unknown Speaker (Neutral): ${quoted}`;
      }
    } else if (aliasMap.has(speakerKey)) {
      const canonical = aliasMap.get(speakerKey) || parsed.speaker;
      if (canonical !== parsed.speaker) {
        rewrites += 1;
        return buildSpeakerHeader(canonical, parsed);
      }
    }

    if (nextSpeaker !== parsed.speaker) {
      rewrites += 1;
      return buildSpeakerHeader(nextSpeaker, parsed);
    }
    return line;
  });

  return { script: rewrittenLines.join('\n'), rewrites };
};

const normalizeSfxToken = (value: string): string => (
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
);

export const estimateSfxDurationSeconds = (label: string): number => {
  const normalized = normalizeSfxToken(label);
  if (!normalized) return 1.0;
  if (/(rain|wind|storm|ambient|ocean|forest)/.test(normalized)) return 4.0;
  if (/(thunder|explosion|boom|crash)/.test(normalized)) return 2.0;
  if (/(door|lock|unlock|knock|click|beep)/.test(normalized)) return 1.0;
  if (/(whoosh|swipe|transition|boost)/.test(normalized)) return 0.8;
  if (/(footstep|walk|running)/.test(normalized)) return 1.8;
  return 1.2;
};

export const resolveSfxItem = (label: string) => {
  const normalized = normalizeSfxToken(label);
  if (!normalized) return null;

  const exact = SFX_LIBRARY.find((item) => (
    normalizeSfxToken(item.id) === normalized ||
    normalizeSfxToken(item.name) === normalized
  ));
  if (exact) return exact;

  const contains = SFX_LIBRARY.find((item) => {
    const id = normalizeSfxToken(item.id);
    const name = normalizeSfxToken(item.name);
    return id.includes(normalized) || normalized.includes(id) || name.includes(normalized) || normalized.includes(name);
  });
  if (contains) return contains;

  return SFX_LIBRARY.find((item) => (
    item.tags.some((tag) => {
      const token = normalizeSfxToken(tag);
      return token.includes(normalized) || normalized.includes(token);
    })
  )) || null;
};

const createNoiseBuffer = (ctx: AudioContext, durationSec: number, gain = 0.4): AudioBuffer => {
  const duration = Math.max(0.2, durationSec);
  const frameCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < frameCount; i += 1) {
    // Brown-ish noise gives softer ambience than pure white noise.
    const white = (Math.random() * 2) - 1;
    prev = (prev + (0.02 * white)) / 1.02;
    const envelope = Math.max(0, 1 - (i / frameCount));
    data[i] = Math.max(-1, Math.min(1, prev * gain * envelope * 3.5));
  }
  return buffer;
};

export const createProceduralSfxBuffer = (ctx: AudioContext, label: string): AudioBuffer => {
  const normalized = normalizeSfxToken(label);
  const duration = estimateSfxDurationSeconds(normalized);

  // Base layer: enveloped noise.
  const buffer = createNoiseBuffer(ctx, duration, /(rain|wind|ambient|ocean|forest)/.test(normalized) ? 0.3 : 0.55);
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;

  if (/(footstep|walk|running|knock|door)/.test(normalized)) {
    const stepEvery = Math.max(0.2, /(running)/.test(normalized) ? 0.28 : 0.45);
    for (let t = 0; t < duration; t += stepEvery) {
      const start = Math.floor(t * sampleRate);
      const end = Math.min(data.length, start + Math.floor(0.06 * sampleRate));
      for (let i = start; i < end; i += 1) {
        const phase = (i - start) / Math.max(1, (end - start));
        const env = Math.exp(-12 * phase);
        data[i] = (data[i] ?? 0) + Math.sin((2 * Math.PI * 180 * (i / sampleRate))) * 0.35 * env;
      }
    }
  }

  if (/(thunder|explosion|boom|crash)/.test(normalized)) {
    for (let i = 0; i < data.length; i += 1) {
      const t = i / sampleRate;
      const sub = Math.sin(2 * Math.PI * 52 * t) * Math.exp(-1.9 * t) * 0.55;
      data[i] = Math.max(-1, Math.min(1, (data[i] ?? 0) + sub));
    }
  }

  if (/(beep|alert|notification|level up)/.test(normalized)) {
    for (let i = 0; i < data.length; i += 1) {
      const t = i / sampleRate;
      const tone = Math.sin(2 * Math.PI * 880 * t) * Math.exp(-8 * t) * 0.45;
      data[i] = Math.max(-1, Math.min(1, ((data[i] ?? 0) * 0.25) + tone));
    }
  }

  return buffer;
};

export function parseMultiSpeakerScript(text: string) {
  const lines = normalizeInlineBracketSpeakerScript(text).split('\n');
  const uniqueSpeakers = new Map<string, string>();
  const crewTags = new Set<string>();

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length < 2) return;
    if (SFX_REGEX.test(trimmed)) return;

    const parsed = parseSpeakerLine(trimmed);
    if (!parsed) return;
    const key = parsed.speaker.toLowerCase();
    if (!uniqueSpeakers.has(key)) uniqueSpeakers.set(key, parsed.speaker);
    parsed.crewTags.forEach((tag) => crewTags.add(tag));
  });

  const speakersList = Array.from(uniqueSpeakers.values());
  return {
    isMultiSpeaker: speakersList.length > 0,
    speakersList,
    crewTagsList: Array.from(crewTags),
  };
}

export const parseStudioDialogue = (text: string): {
  speaker?: string;
  text: string;
  isSfx?: boolean;
  emotion?: string;
  crewTags?: string[];
  emotionTags?: string[];
}[] => {
  const lines = normalizeInlineBracketSpeakerScript(text).split('\n');
  const segments: {
    speaker?: string;
    text: string;
    isSfx?: boolean;
    emotion?: string;
    crewTags?: string[];
    emotionTags?: string[];
  }[] = [];

  let currentSpeaker = 'Narrator';
  let currentEmotion = 'Neutral';
  let currentCrewTags: string[] = [];
  let currentEmotionTags: string[] = [];

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Check for SFX first
    const sfxMatch = trimmed.match(SFX_REGEX);
    if (sfxMatch) {
      segments.push({ speaker: 'SFX', text: String(sfxMatch[1] || '').trim(), isSfx: true });
      return;
    }

    const parsed = parseSpeakerLine(trimmed);
    if (parsed) {
      currentSpeaker = parsed.speaker;
      currentEmotion = parsed.emotion || 'Neutral';
      currentCrewTags = parsed.crewTags;
      currentEmotionTags = parsed.emotionTags;
      const dialogueWithCue = addCrewCueToDialogue(parsed.dialogue, parsed.crewTags);

      if (dialogueWithCue) {
        segments.push({
          speaker: currentSpeaker,
          text: dialogueWithCue,
          emotion: currentEmotion,
          crewTags: currentCrewTags,
          emotionTags: currentEmotionTags,
        });
      }
    } else {
      // Continuation line or direction line.
      if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
          const direction = trimmed.slice(1, -1).trim();
          segments.push({
            speaker: 'Narrator',
            text: addCrewCueToDialogue(direction || trimmed, direction ? [direction] : []),
            emotion: 'Neutral',
            crewTags: direction ? [direction] : [],
            emotionTags: [],
          });
      } else {
          segments.push({
            speaker: currentSpeaker,
            text: addCrewCueToDialogue(trimmed, currentCrewTags),
            emotion: currentEmotion,
            crewTags: currentCrewTags,
            emotionTags: currentEmotionTags,
          });
      }
    }
  });

  return segments;
};

export const parseScriptToSegments = (text: string): {
  startTime: number;
  endTime?: number | undefined;
  speaker: string;
  text: string;
  emotion?: string | undefined;
  crewTags?: string[] | undefined;
  emotionTags?: string[] | undefined;
}[] => {
  const lines = normalizeInlineBracketSpeakerScript(text).split('\n');
  const segments: {
    startTime: number;
    endTime?: number | undefined;
    speaker: string;
    text: string;
    emotion?: string | undefined;
    crewTags?: string[] | undefined;
    emotionTags?: string[] | undefined;
  }[] = [];
  let fallbackCursor = 0;
  let currentSpeaker = 'Narrator';
  let currentEmotion = 'Neutral';
  let currentCrewTags: string[] = [];
  let currentEmotionTags: string[] = [];

  const timeToSeconds = (timestamp: string) => {
    const parts = String(timestamp || '').split(':').map((part) => Number(part));
    if (parts.length === 2) return ((parts[0] ?? 0) * 60) + (parts[1] ?? 0);
    if (parts.length === 3) return ((parts[0] ?? 0) * 3600) + ((parts[1] ?? 0) * 60) + (parts[2] ?? 0);
    return 0;
  };

  const estimateSpeechDuration = (dialogue: string) => {
    const words = dialogue.trim().split(/\s+/).filter(Boolean).length;
    const punctuation = (dialogue.match(/[,.!?;:]/g) || []).length;
    const base = Math.max(1, words) / 2.6;
    return Math.max(0.7, Math.min(12, base + (punctuation * 0.08)));
  };
  
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let working = trimmed;
    let explicitStart: number | undefined;
    let explicitEnd: number | undefined;

    // Accept [00:00], (00:00), bare 00:00, and range formats like (00:01.20-00:03.85).
    const timestampMatch = working.match(
      /^[\[(]?\s*(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d{1,3})?)(?:\s*[-â€“]\s*(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d{1,3})?))?\s*[\])]?\s*(.*)$/
    );
    if (timestampMatch) {
      explicitStart = timeToSeconds(String(timestampMatch[1] || '0:00'));
      if (timestampMatch[2]) {
        const parsedEnd = timeToSeconds(String(timestampMatch[2] || '0:00'));
        if (parsedEnd > explicitStart) explicitEnd = parsedEnd;
      }
      working = (timestampMatch[3] || '').trim();
    }

    if (!working) return;

    const sfxMatch = working.match(SFX_REGEX);
    if (sfxMatch) {
      const label = String(sfxMatch[1] || '').trim();
      const start = explicitStart ?? fallbackCursor;
      const dur = estimateSfxDurationSeconds(label);
      segments.push({
        startTime: start,
        endTime: explicitEnd,
        speaker: 'SFX',
        text: label,
        emotion: 'Neutral',
      });
      fallbackCursor = explicitEnd && explicitEnd > start ? explicitEnd : start + dur;
      return;
    }

    const parsed = parseSpeakerLine(working);
    if (parsed) {
      currentSpeaker = parsed.speaker;
      currentEmotion = parsed.emotion || 'Neutral';
      currentCrewTags = parsed.crewTags;
      currentEmotionTags = parsed.emotionTags;

      const dialogue = addCrewCueToDialogue(parsed.dialogue, parsed.crewTags);
      if (!dialogue) return;

      const start = explicitStart ?? fallbackCursor;
      segments.push({
        startTime: start,
        endTime: explicitEnd,
        speaker: currentSpeaker,
        text: dialogue,
        emotion: currentEmotion,
        crewTags: currentCrewTags,
        emotionTags: currentEmotionTags,
      });
      fallbackCursor = explicitEnd && explicitEnd > start ? explicitEnd : start + estimateSpeechDuration(dialogue);
      return;
    }

    const fallbackDialogue = addCrewCueToDialogue(working, currentCrewTags);
    if (!fallbackDialogue) return;

    const start = explicitStart ?? fallbackCursor;
    segments.push({
      startTime: start,
      endTime: explicitEnd,
      speaker: currentSpeaker,
      text: fallbackDialogue,
      emotion: currentEmotion,
      crewTags: currentCrewTags,
      emotionTags: currentEmotionTags,
    });
    fallbackCursor = explicitEnd && explicitEnd > start ? explicitEnd : start + estimateSpeechDuration(fallbackDialogue);
  });

  return segments;
};