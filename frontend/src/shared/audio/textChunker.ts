/**
 * Shared text chunking utilities for TTS.
 *
 * PURE computation — no browser APIs, no server I/O.
 * Can be imported by both client and server.
 * Tree-shakable — only import what you need.
 */

import { ENGINE_CHUNK_PROFILES } from '@/shared/tts/ttsConstants';

// ── Types ────────────────────────────────────────────────────────────

export type PrimaryTtsEngine = 'PRIME' | 'VECTOR' | 'NOVA';

export interface ChunkingProfile {
  hardCharCap: number;
  targetCharCap: number;
  minWordsPerChunk: number;
  targetWordsPerChunk: number;
  maxWordsPerChunk: number;
  joinCrossfadeMs: number;
}

export interface LongTextChunk {
  index: number;
  text: string;
  charCount: number;
  wordCount: number;
}

export interface LongTextPreflightResult {
  ok: boolean;
  wordCount: number;
  maxWords: number;
  reason?: string;
}

export interface LiveChunkRequestProfile {
  liveChunkChars: number;
  liveChunkWords: number;
  firstChunkChars: number;
  firstChunkWords: number;
  fastStartChunkCount: number;
  fastStartChunkChars: number;
  fastStartChunkWords: number;
  liveChunkStageChars: number[];
  liveChunkStageWords: number[];
}

// ── Constants ────────────────────────────────────────────────────────

export const MAX_WORDS_PER_REQUEST = 5000;
export const MAX_WORDS_PER_WINDOW = 400;
export const RETRY_ATTEMPTS_PER_CHUNK = 3;
export const RETRY_BACKOFF_MS: readonly [number, number] = [500, 1200];

const GEMINI_POLICY_CHUNK_CHARS = 4000;             // Uniform 4K across all engines
const GEMINI_POLICY_TARGET_CHUNK_CHARS = 3500;
const GEMINI_POLICY_MIN_CHUNK_WORDS = 400;
const GEMINI_POLICY_TARGET_CHUNK_WORDS = 500;
const GEMINI_POLICY_CHUNK_WORDS = 600;
const GEMINI_POLICY_JOIN_CROSSFADE_MS = 30;
const GEMINI_LIVE_POLICY_STAGE_CHARS = [24, 48, 96, 130, 260, 520] as const;
const GEMINI_LIVE_POLICY_STAGE_WORDS = [5, 10, 20, 22, 44, 88] as const;
const GEMINI_LIVE_POLICY_CHUNK_CHARS = 130;
const GEMINI_LIVE_POLICY_CHUNK_WORDS = 22;
const GEMINI_LIVE_POLICY_FIRST_CHUNK_CHARS = 24;
const GEMINI_LIVE_POLICY_FIRST_CHUNK_WORDS = 5;
const GEMINI_LIVE_POLICY_FAST_START_CHUNK_COUNT = 2;

const SENTENCE_OVERFLOW_RATIO = 1.35;
const SENTENCE_OVERFLOW_CHAR_GRACE = 96;
const SENTENCE_OVERFLOW_WORD_GRACE = 18;

const SENTENCE_PATTERN = /[^.!?\n\u0964\u0965]+[.!?\u0964\u0965]?/g;
const PHRASE_PATTERN = /[^,;:\n]+[,;:]?/g;

const QUALITY_CHUNK_PROFILES: Record<
  PrimaryTtsEngine,
  { hi: ChunkingProfile; default: ChunkingProfile }
> = {
  VECTOR: {
    hi: {
      hardCharCap: ENGINE_CHUNK_PROFILES.VECTOR.hardCharCap,
      targetCharCap: ENGINE_CHUNK_PROFILES.VECTOR.targetCharCap,
      minWordsPerChunk: GEMINI_POLICY_MIN_CHUNK_WORDS,
      targetWordsPerChunk: GEMINI_POLICY_TARGET_CHUNK_WORDS,
      maxWordsPerChunk: ENGINE_CHUNK_PROFILES.VECTOR.maxWordsPerChunk,
      joinCrossfadeMs: GEMINI_POLICY_JOIN_CROSSFADE_MS,
    },
    default: {
      hardCharCap: ENGINE_CHUNK_PROFILES.VECTOR.hardCharCap,
      targetCharCap: ENGINE_CHUNK_PROFILES.VECTOR.targetCharCap,
      minWordsPerChunk: GEMINI_POLICY_MIN_CHUNK_WORDS,
      targetWordsPerChunk: GEMINI_POLICY_TARGET_CHUNK_WORDS,
      maxWordsPerChunk: ENGINE_CHUNK_PROFILES.VECTOR.maxWordsPerChunk,
      joinCrossfadeMs: GEMINI_POLICY_JOIN_CROSSFADE_MS,
    },
  },
  PRIME: {
    hi: {
      hardCharCap: ENGINE_CHUNK_PROFILES.PRIME.hardCharCap,
      targetCharCap: ENGINE_CHUNK_PROFILES.PRIME.targetCharCap,
      minWordsPerChunk: GEMINI_POLICY_MIN_CHUNK_WORDS,
      targetWordsPerChunk: GEMINI_POLICY_TARGET_CHUNK_WORDS,
      maxWordsPerChunk: ENGINE_CHUNK_PROFILES.PRIME.maxWordsPerChunk,
      joinCrossfadeMs: GEMINI_POLICY_JOIN_CROSSFADE_MS,
    },
    default: {
      hardCharCap: ENGINE_CHUNK_PROFILES.PRIME.hardCharCap,
      targetCharCap: ENGINE_CHUNK_PROFILES.PRIME.targetCharCap,
      minWordsPerChunk: GEMINI_POLICY_MIN_CHUNK_WORDS,
      targetWordsPerChunk: GEMINI_POLICY_TARGET_CHUNK_WORDS,
      maxWordsPerChunk: ENGINE_CHUNK_PROFILES.PRIME.maxWordsPerChunk,
      joinCrossfadeMs: GEMINI_POLICY_JOIN_CROSSFADE_MS,
    },
  },
  NOVA: {
    hi: {
      hardCharCap: ENGINE_CHUNK_PROFILES.NOVA.hardCharCap,
      targetCharCap: ENGINE_CHUNK_PROFILES.NOVA.targetCharCap,
      minWordsPerChunk: GEMINI_POLICY_MIN_CHUNK_WORDS,
      targetWordsPerChunk: GEMINI_POLICY_TARGET_CHUNK_WORDS,
      maxWordsPerChunk: ENGINE_CHUNK_PROFILES.NOVA.maxWordsPerChunk,
      joinCrossfadeMs: GEMINI_POLICY_JOIN_CROSSFADE_MS,
    },
    default: {
      hardCharCap: ENGINE_CHUNK_PROFILES.NOVA.hardCharCap,
      targetCharCap: ENGINE_CHUNK_PROFILES.NOVA.targetCharCap,
      minWordsPerChunk: GEMINI_POLICY_MIN_CHUNK_WORDS,
      targetWordsPerChunk: GEMINI_POLICY_TARGET_CHUNK_WORDS,
      maxWordsPerChunk: ENGINE_CHUNK_PROFILES.NOVA.maxWordsPerChunk,
      joinCrossfadeMs: GEMINI_POLICY_JOIN_CROSSFADE_MS,
    },
  },
};

// ── Helpers ──────────────────────────────────────────────────────────

const toLanguage = (value?: string): string => {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return 'en';
  const base = raw.split(/[-_]/)[0] || 'en';
  return base;
};

const resolveOverflowCharCap = (limit: number): number => (
  Math.max(limit, Math.round(limit * SENTENCE_OVERFLOW_RATIO), limit + SENTENCE_OVERFLOW_CHAR_GRACE)
);

const resolveOverflowWordCap = (limit: number): number => (
  Math.max(limit, Math.round(limit * SENTENCE_OVERFLOW_RATIO), limit + SENTENCE_OVERFLOW_WORD_GRACE)
);

const canKeepUnitIntact = (
  charCount: number,
  wordCount: number,
  charLimit: number,
  wordLimit: number,
): boolean => (
  charCount <= resolveOverflowCharCap(charLimit)
  && wordCount <= resolveOverflowWordCap(wordLimit)
);

// ── Core utilities ───────────────────────────────────────────────────

export const normalizeForSegmentation = (text: string): string => {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/\s+/g, ' ')
    .replace(/[ ]+\n/g, '\n')
    .replace(/\n[ ]+/g, '\n')
    .trim();
};

export const countWords = (text: string): number => {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
};

export const preflightWordLimit = (text: string, maxWords = MAX_WORDS_PER_REQUEST): LongTextPreflightResult => {
  const normalized = normalizeForSegmentation(text);
  const words = countWords(normalized);
  if (words > maxWords) {
    return {
      ok: false,
      wordCount: words,
      maxWords,
      reason: `Word limit exceeded: ${words}/${maxWords}`,
    };
  }
  return {
    ok: true,
    wordCount: words,
    maxWords,
  };
};

export const isPrimaryTtsEngine = (value: string): value is PrimaryTtsEngine => {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'PRIME' || normalized === 'VECTOR' || normalized === 'NOVA';
};

export const getChunkProfile = (engine: PrimaryTtsEngine, language?: string): ChunkingProfile => {
  const lang = toLanguage(language);
  const base = QUALITY_CHUNK_PROFILES[engine] || QUALITY_CHUNK_PROFILES.PRIME;
  return lang === 'hi' ? base.hi : base.default;
};

const splitWithPattern = (text: string, pattern: RegExp): string[] => {
  const matches = String(text || '').match(pattern);
  if (!matches || matches.length === 0) {
    const trimmed = String(text || '').trim();
    return trimmed ? [trimmed] : [];
  }
  return matches.map((item) => item.trim()).filter(Boolean);
};

const splitOversizedByWords = (
  unit: string,
  hardCharCap: number,
  maxWordsPerChunk: number
): string[] => {
  const words = String(unit || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const result: string[] = [];
  let current = '';
  let currentWords = 0;

  for (const word of words) {
    const safeWord = word.trim();
    if (!safeWord) continue;
    if (safeWord.length > hardCharCap) {
      if (current) {
        result.push(current);
        current = '';
        currentWords = 0;
      }
      result.push(safeWord);
      continue;
    }

    const candidate = current ? `${current} ${safeWord}` : safeWord;
    const candidateWords = currentWords + 1;
    if (candidate.length <= hardCharCap && candidateWords <= maxWordsPerChunk) {
      current = candidate;
      currentWords = candidateWords;
    } else {
      if (current) result.push(current);
      current = safeWord;
      currentWords = 1;
    }
  }

  if (current) result.push(current);
  return result;
};

const mergeSmallChunks = (
  chunks: LongTextChunk[],
  profile: ChunkingProfile
): LongTextChunk[] => {
  if (chunks.length <= 1 || profile.minWordsPerChunk <= 1) {
    return chunks.map((chunk, index) => ({ ...chunk, index }));
  }

  const merged: LongTextChunk[] = [];
  let index = 0;

  while (index < chunks.length) {
    let current = { ...chunks[index]! };

    while (
      current.wordCount < profile.minWordsPerChunk
      && index + 1 < chunks.length
    ) {
      const next = chunks[index + 1];
      if (!next) break;
      const candidateText = `${current.text} ${next.text}`.trim();
      const candidateWordCount = countWords(candidateText);
      if (
        candidateText.length > profile.hardCharCap
        || candidateWordCount > profile.maxWordsPerChunk
      ) {
        break;
      }
      current = {
        index: current.index,
        text: candidateText,
        charCount: candidateText.length,
        wordCount: candidateWordCount,
      };
      index += 1;
    }

    merged.push(current);
    index += 1;
  }

  if (merged.length >= 2) {
    const tail = merged[merged.length - 1];
    const previous = merged[merged.length - 2];
    if (tail && previous && tail.wordCount < profile.minWordsPerChunk) {
      const candidateText = `${previous.text} ${tail.text}`.trim();
      const candidateWordCount = countWords(candidateText);
      if (
        candidateText.length <= profile.hardCharCap
        && candidateWordCount <= profile.maxWordsPerChunk
      ) {
        merged[merged.length - 2] = {
          index: previous.index,
          text: candidateText,
          charCount: candidateText.length,
          wordCount: candidateWordCount,
        };
        merged.pop();
      }
    }
  }

  return merged.map((chunk, nextIndex) => ({ ...chunk, index: nextIndex }));
};

// ── Public chunking functions ────────────────────────────────────────

export const buildLongTextChunks = (input: {
  engine: PrimaryTtsEngine;
  language?: string;
  text: string;
}): LongTextChunk[] => {
  const profile = getChunkProfile(input.engine, input.language);
  const normalized = normalizeForSegmentation(input.text);
  if (!normalized) return [];

  const sentenceUnits = splitWithPattern(normalized, SENTENCE_PATTERN);
  const granularUnits: string[] = [];

  for (const sentence of sentenceUnits) {
    const sentenceWords = countWords(sentence);
    if (sentence.length <= profile.hardCharCap && sentenceWords <= profile.maxWordsPerChunk) {
      granularUnits.push(sentence);
      continue;
    }
    if (canKeepUnitIntact(sentence.length, sentenceWords, profile.hardCharCap, profile.maxWordsPerChunk)) {
      granularUnits.push(sentence);
      continue;
    }

    const phraseUnits = splitWithPattern(sentence, PHRASE_PATTERN);
    for (const phrase of phraseUnits) {
      const phraseWords = countWords(phrase);
      if (phrase.length <= profile.hardCharCap && phraseWords <= profile.maxWordsPerChunk) {
        granularUnits.push(phrase);
      } else if (canKeepUnitIntact(phrase.length, phraseWords, profile.hardCharCap, profile.maxWordsPerChunk)) {
        granularUnits.push(phrase);
      } else {
        granularUnits.push(
          ...splitOversizedByWords(phrase, profile.hardCharCap, profile.maxWordsPerChunk)
        );
      }
    }
  }

  const chunks: LongTextChunk[] = [];
  let current = '';
  let currentWords = 0;

  const flushCurrent = () => {
    const text = current.trim();
    if (!text) return;
    chunks.push({
      index: chunks.length,
      text,
      charCount: text.length,
      wordCount: countWords(text),
    });
    current = '';
    currentWords = 0;
  };

  for (const unit of granularUnits) {
    const text = unit.trim();
    if (!text) continue;
    const unitWords = countWords(text);
    if (
      (unit.length > profile.hardCharCap || unitWords > profile.maxWordsPerChunk)
      && !canKeepUnitIntact(unit.length, unitWords, profile.hardCharCap, profile.maxWordsPerChunk)
    ) {
      flushCurrent();
      const splitUnits = splitOversizedByWords(text, profile.hardCharCap, profile.maxWordsPerChunk);
      for (const splitText of splitUnits) {
        chunks.push({
          index: chunks.length,
          text: splitText,
          charCount: splitText.length,
          wordCount: countWords(splitText),
        });
      }
      continue;
    }

    const candidate = current ? `${current} ${text}` : text;
    const candidateWords = currentWords + unitWords;
    if (candidate.length <= profile.targetCharCap && candidateWords <= profile.targetWordsPerChunk) {
      current = candidate;
      currentWords = candidateWords;
    } else {
      flushCurrent();
      current = text;
      currentWords = unitWords;
    }
  }

  flushCurrent();
  return mergeSmallChunks(chunks, profile);
};

const splitOversizedByWordLimit = (unit: string, maxWords: number): string[] => {
  const words = String(unit || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const windows: string[] = [];
  for (let i = 0; i < words.length;) {
    const remaining = words.length - i;
    const take = Math.min(maxWords, remaining);
    windows.push(words.slice(i, i + take).join(' '));
    i += take;
  }
  return windows;
};

const splitOversizedByCharLimit = (unit: string, maxChars: number): string[] => {
  const words = String(unit || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const windows: string[] = [];
  let current = '';

  for (const word of words) {
    const safeWord = String(word || '').trim();
    if (!safeWord) continue;
    if (safeWord.length > maxChars) {
      if (current) {
        windows.push(current);
        current = '';
      }
      windows.push(safeWord);
      continue;
    }

    const candidate = current ? `${current} ${safeWord}` : safeWord;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) windows.push(current);
      current = safeWord;
    }
  }

  if (current) windows.push(current);
  return windows;
};

export const buildSentenceAlignedWordWindows = (
  text: string,
  maxWordsPerWindow: number = MAX_WORDS_PER_WINDOW
): LongTextChunk[] => {
  const safeMaxWords = Math.max(1, Number(maxWordsPerWindow) || MAX_WORDS_PER_WINDOW);
  const normalized = normalizeForSegmentation(text);
  if (!normalized) return [];

  const totalWords = countWords(normalized);
  if (totalWords <= safeMaxWords) {
    return [
      {
        index: 0,
        text: normalized,
        charCount: normalized.length,
        wordCount: totalWords,
      },
    ];
  }

  const sentenceUnits = splitWithPattern(normalized, SENTENCE_PATTERN);
  const granularUnits: string[] = [];

  for (const sentence of sentenceUnits) {
    const sentenceWords = countWords(sentence);
    if (sentenceWords <= safeMaxWords) {
      granularUnits.push(sentence);
      continue;
    }
    if (canKeepUnitIntact(sentence.length, sentenceWords, Number.MAX_SAFE_INTEGER, safeMaxWords)) {
      granularUnits.push(sentence);
      continue;
    }
    const phraseUnits = splitWithPattern(sentence, PHRASE_PATTERN);
    for (const phrase of phraseUnits) {
      const phraseWords = countWords(phrase);
      if (phraseWords <= safeMaxWords) {
        granularUnits.push(phrase);
      } else if (canKeepUnitIntact(phrase.length, phraseWords, Number.MAX_SAFE_INTEGER, safeMaxWords)) {
        granularUnits.push(phrase);
      } else {
        granularUnits.push(...splitOversizedByWordLimit(phrase, safeMaxWords));
      }
    }
  }

  const windows: LongTextChunk[] = [];
  let current = '';
  let currentWords = 0;

  const flushCurrent = () => {
    const value = current.trim();
    if (!value) return;
    windows.push({
      index: windows.length,
      text: value,
      charCount: value.length,
      wordCount: countWords(value),
    });
    current = '';
    currentWords = 0;
  };

  for (const unit of granularUnits) {
    const safe = unit.trim();
    if (!safe) continue;
    const unitWords = countWords(safe);
    if (
      unitWords > safeMaxWords
      && !canKeepUnitIntact(safe.length, unitWords, Number.MAX_SAFE_INTEGER, safeMaxWords)
    ) {
      flushCurrent();
      for (const split of splitOversizedByWordLimit(safe, safeMaxWords)) {
        windows.push({
          index: windows.length,
          text: split,
          charCount: split.length,
          wordCount: countWords(split),
        });
      }
      continue;
    }

    const candidate = current ? `${current} ${safe}` : safe;
    const candidateWords = currentWords + unitWords;
    if (candidateWords <= safeMaxWords) {
      current = candidate;
      currentWords = candidateWords;
    } else {
      flushCurrent();
      current = safe;
      currentWords = unitWords;
    }
  }

  flushCurrent();
  return windows;
};

export const buildSentenceAlignedCharWindows = (
  text: string,
  maxCharsPerWindow: number,
  strictCap: boolean = false,
): LongTextChunk[] => {
  const safeMaxChars = Math.max(1, Number(maxCharsPerWindow) || 1);
  const normalized = normalizeForSegmentation(text);
  if (!normalized) return [];

  if (normalized.length <= safeMaxChars) {
    return [
      {
        index: 0,
        text: normalized,
        charCount: normalized.length,
        wordCount: countWords(normalized),
      },
    ];
  }

  const sentenceUnits = splitWithPattern(normalized, SENTENCE_PATTERN);
  const granularUnits: string[] = [];

  for (const sentence of sentenceUnits) {
    const sentenceWords = countWords(sentence);
    if (
      sentence.length <= safeMaxChars
      || (!strictCap && canKeepUnitIntact(sentence.length, sentenceWords, safeMaxChars, Number.MAX_SAFE_INTEGER))
    ) {
      granularUnits.push(sentence);
      continue;
    }

    const phraseUnits = splitWithPattern(sentence, PHRASE_PATTERN);
    for (const phrase of phraseUnits) {
      const phraseWords = countWords(phrase);
      if (
        phrase.length <= safeMaxChars
        || (!strictCap && canKeepUnitIntact(phrase.length, phraseWords, safeMaxChars, Number.MAX_SAFE_INTEGER))
      ) {
        granularUnits.push(phrase);
      } else {
        granularUnits.push(...splitOversizedByCharLimit(phrase, safeMaxChars));
      }
    }
  }

  const windows: LongTextChunk[] = [];
  let current = '';

  const flushCurrent = () => {
    const value = current.trim();
    if (!value) return;
    windows.push({
      index: windows.length,
      text: value,
      charCount: value.length,
      wordCount: countWords(value),
    });
    current = '';
  };

  for (const unit of granularUnits) {
    const safe = unit.trim();
    if (!safe) continue;
    if (
      safe.length > safeMaxChars
      && (strictCap || !canKeepUnitIntact(safe.length, countWords(safe), safeMaxChars, Number.MAX_SAFE_INTEGER))
    ) {
      flushCurrent();
      for (const split of splitOversizedByCharLimit(safe, safeMaxChars)) {
        windows.push({
          index: windows.length,
          text: split,
          charCount: split.length,
          wordCount: countWords(split),
        });
      }
      continue;
    }

    const candidate = current ? `${current} ${safe}` : safe;
    if (candidate.length <= safeMaxChars) {
      current = candidate;
    } else {
      flushCurrent();
      current = safe;
    }
  }

  flushCurrent();
  return windows;
};

export const resolveLiveChunkRequest = (
  engine: PrimaryTtsEngine,
  language?: string,
): LiveChunkRequestProfile => {
  if (engine === 'PRIME' || engine === 'VECTOR' || engine === 'NOVA') {
    return {
      liveChunkChars: GEMINI_LIVE_POLICY_CHUNK_CHARS,
      liveChunkWords: GEMINI_LIVE_POLICY_CHUNK_WORDS,
      firstChunkChars: GEMINI_LIVE_POLICY_FIRST_CHUNK_CHARS,
      firstChunkWords: GEMINI_LIVE_POLICY_FIRST_CHUNK_WORDS,
      fastStartChunkCount: GEMINI_LIVE_POLICY_FAST_START_CHUNK_COUNT,
      fastStartChunkChars: GEMINI_LIVE_POLICY_FIRST_CHUNK_CHARS,
      fastStartChunkWords: GEMINI_LIVE_POLICY_FIRST_CHUNK_WORDS,
      liveChunkStageChars: [...GEMINI_LIVE_POLICY_STAGE_CHARS],
      liveChunkStageWords: [...GEMINI_LIVE_POLICY_STAGE_WORDS],
    };
  }

  const profile = getChunkProfile(engine, language);
  const LIVE_CHUNK_CHARS_MIN = 64;
  const LIVE_CHUNK_CHARS_TARGET = 130;
  const LIVE_CHUNK_WORDS_MIN = 10;
  const LIVE_CHUNK_WORDS_TARGET = 22;
  const LIVE_FIRST_CHUNK_CHARS_TARGET = 90;
  const LIVE_FIRST_CHUNK_WORDS_TARGET = 14;
  const liveChunkChars = Math.max(
    LIVE_CHUNK_CHARS_MIN,
    Math.min(profile.hardCharCap, LIVE_CHUNK_CHARS_TARGET),
  );
  const liveChunkWords = Math.max(
    LIVE_CHUNK_WORDS_MIN,
    Math.min(profile.maxWordsPerChunk, LIVE_CHUNK_WORDS_TARGET),
  );
  const firstChunkChars = Math.max(
    LIVE_CHUNK_CHARS_MIN,
    Math.min(liveChunkChars, LIVE_FIRST_CHUNK_CHARS_TARGET),
  );
  const firstChunkWords = Math.max(
    LIVE_CHUNK_WORDS_MIN,
    Math.min(liveChunkWords, LIVE_FIRST_CHUNK_WORDS_TARGET),
  );
  return {
    liveChunkChars,
    liveChunkWords,
    firstChunkChars,
    firstChunkWords,
    fastStartChunkCount: 0,
    fastStartChunkChars: liveChunkChars,
    fastStartChunkWords: liveChunkWords,
    liveChunkStageChars: [liveChunkChars],
    liveChunkStageWords: [liveChunkWords],
  };
};

// ── NEW: Convenience functions for client-side chunking ──────────────

/**
 * Split text at sentence boundaries, respecting a maximum character count per chunk.
 * Pure function — no side effects, no browser APIs.
 */
export const splitTextAtSentences = (text: string, maxChars: number): string[] => {
  const chunks = buildSentenceAlignedCharWindows(text, maxChars, true);
  return chunks.map((chunk) => chunk.text);
};

/**
 * Estimate how many chunks a text will produce for a given engine.
 * Pure function — no side effects, no browser APIs.
 */
export const estimateChunkCount = (text: string, engine: string): number => {
  const normalized = normalizeForSegmentation(text);
  if (!normalized) return 0;

  const safeEngine = isPrimaryTtsEngine(engine) ? engine : 'PRIME';
  const profile = getChunkProfile(safeEngine);
  const totalChars = normalized.length;

  if (totalChars <= profile.hardCharCap) return 1;
  return Math.ceil(totalChars / profile.targetCharCap);
};

/**
 * Get optimal chunk size for a given engine and language.
 * Returns the target character cap for chunking.
 * Pure function — no side effects, no browser APIs.
 */
export const getOptimalChunkSize = (text: string, engine: string, language: string): number => {
  const safeEngine = isPrimaryTtsEngine(engine) ? engine : 'PRIME';
  const profile = getChunkProfile(safeEngine, language);
  return profile.targetCharCap;
};
