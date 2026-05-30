import { GenerationSettings, CharacterProfile } from '@/types';
import { generateText } from "./geminiGenerationService";
import { cleanErrorMessage, extractJSON } from "./geminiAudioUtils";
import { parseMultiSpeakerScript, guessGenderFromName, enforceAttributionFidelity } from "./geminiSpeakerParser";

const normalizeSpeakerName = (raw: string): string => (
  String(raw || '')
    .replace(/^\*+|\*+$/g, '')
    .replace(/[\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
);

const isLikelySpeakerName = (name: string): boolean => {
  const normalized = normalizeSpeakerName(name);
  if (!normalized) return false;
  if (normalized.length > 60) return false;
  if (!/[\p{L}]/u.test(normalized)) return false;
  if (/^\d+$/.test(normalized)) return false;
  const lower = normalized.toLowerCase();
  const SPEAKER_IGNORE_PREFIXES = [
    'chapter', 'scene', 'part', 'note', 'end', 'sfx',
    'unknown', 'start', 'recap', 'prologue', 'epilogue',
    'act', 'time', 'location', 'title', 'intro', 'outro',
    'credits', 'background', 'camera', 'fade', 'music', 'sound',
    'à¤…à¤§à¥à¤¯à¤¾à¤¯', 'à¤¦à¥ƒà¤¶à¥à¤¯', 'à¤­à¤¾à¤—', 'à¤¸à¤®à¤¾à¤ªà¥à¤¤', 'à¤¶à¥€à¤°à¥à¤·à¤•', 'à¤¸à¤‚à¤—à¥€à¤¤', 'à¤§à¥à¤µà¤¨à¤¿'
  ];
  if (SPEAKER_IGNORE_PREFIXES.some((prefix) => lower.startsWith(prefix))) return false;
  if (normalized.split(' ').length > 8) return false;
  return true;
};

// --- AI DIRECTOR SERVICES ---
export const autoCorrectText = async (text: string, settings: GenerationSettings): Promise<string> => {
  const systemPrompt = `You are an expert Audio Script Editor.
Transform the input text into a production-ready Audio Script.

RULES:
1. EVERY line must start with "Speaker Name (PrimaryEmotion[, CueTag...]): ".
2. Use "Narrator (Neutral): " for descriptive text.
3. Keep performance cues that are not emotions as extra tags (example: "Mohan (Shouting, Crying): ...", "Mohan (Neutral, Wearing earphones): ...").
4. Fix grammar/spelling.
5. Preserve original meaning and structure.

Output ONLY the script with NO additional commentary.`;
  
  const userPrompt = `Format this text:\n"${text}"`;
  
  try {
    const result = await generateText(systemPrompt, userPrompt, settings, false);
    return result.replace(/^Here is the.*?:\s*/i, '').trim();
  } catch (e: any) {
    throw new Error(cleanErrorMessage(e));
  }
};

export const proofreadScript = async (
  text: string, 
  settings: GenerationSettings,
  mode: 'grammar' | 'flow' | 'creative' | 'novel' = 'flow',
  _options?: { languageCode?: string }
): Promise<string> => {
  let systemPrompt = `You are an Expert Audio Script Editor and Proofreader.
Your goal is to prepare text for Ultra-Realistic Text-to-Speech synthesis.

MODES:
1. GRAMMAR: Fix spelling, punctuation, and capitalization errors only. Keep phrasing exact.
2. FLOW (Default): Fix grammar AND improve sentence rhythm for natural speech. Use contractions (it is -> it's). Add commas for breathing pauses.
3. CREATIVE: Enhance vocabulary and emotion. Make dialogue punchy, dramatic, and natural.

CRITICAL RULES for REALISM:
1. NEVER remove or alter "Speaker Name:" or "(PrimaryEmotion[, CueTag...])" tags.
2. Convert difficult symbols to spoken text (e.g., "%" -> "percent", "&" -> "and").
3. Keep timestamps [00:00] intact if present.
4. Expand numbers to text (e.g., "1995" -> "nineteen ninety-five", "$50" -> "fifty dollars").
5. Add pauses explicitly using commas or ellipses (...) where a speaker would naturally breathe.
6. Use phonetic spelling for difficult names if possible (e.g., "Siobhan" -> "Shi-vawn") in parenthesis or just fix spacing.

Output ONLY the corrected text. Do not add "Here is the corrected version".`;

  if (mode === 'novel') {
      systemPrompt = `You are a World-Class Audio Drama Director and Novelist.
      
      GOAL: Transform the input text into an immersive "Audio Novel" script.
      
      INSTRUCTIONS:
      1. **Unified Advanced Flow**: Merge creative writing with natural speech rhythm.
      2. **Advanced Tags**: Use speaker tags in this format: (PrimaryEmotion[, CueTag...]). Example: (Shouting, Crying), (Neutral, Wearing earphones), (Angry), (Laughing).
      3. **Sound Effects**: Detect context and insert [SFX: Sound Description] tags where appropriate (e.g. footsteps, door slams, rain).
      4. **Hinglish Support**: If the text seems to be in an Indian context, ensure "Hinglish" (Hindi + English) phrasing is natural and urban.
      5. **Attribution Fidelity (Highest Priority)**: Keep original story flow and event order. If source says X said "Y", output MUST include 'X (...): Y'.
      6. **Dialogue Conversion Rule**: Convert to character dialogue ONLY when source indicates someone is speaking. Do not over-convert narrative prose into fake conversations.
      7. **Narrator Usage**: Use "Narrator (Neutral):" only for non-spoken prose.
      8. **Name Script Consistency**: Keep character names in the same script style as source text across all lines.
      9. **Pacing**: Use ellipses (...) for suspense and hesitation.
      
      EXAMPLE OUTPUT:
      [SFX: Rain tapping on window]
      Rahul (Sighing): Yaar, I don't know what to do anymore.
      Priya (Taunting): Oh really? Ab yaad aaya?
      [SFX: Thunder clap]
      Narrator (Neutral): The lights flickered and died.
      
      Output ONLY the script.
      `;
  }

  const userPrompt = `Mode: ${mode.toUpperCase()}\n\nText to Proofread:\n"${text}"`;

  try {
    const result = await generateText(systemPrompt, userPrompt, settings, false);
    return result.replace(/^Here is.*?:\s*/i, '').trim();
  } catch (e: any) {
    throw new Error(cleanErrorMessage(e));
  }
};

export interface DirectorOptions {
  style: 'lip_sync' | 'natural' | 'summary';
  tone: 'neutral' | 'dramatic' | 'funny' | 'professional' | 'hype';
}

const suggestMusicTrackFromMood = (rawMood: unknown): string | undefined => {
  const mood = String(rawMood || '').trim().toLowerCase();
  if (!mood) return undefined;
  if (/(romance|romantic|love|tender|warm)/.test(mood)) return 'm_novel_romance_glow';
  if (/(mystery|suspense|thrill|tense|dark|horror|fear)/.test(mood)) return 'm_novel_tension_dark';
  if (/(fun|funny|comedy|comic|light|playful)/.test(mood)) return 'm_novel_comedy_bounce';
  if (/(adventure|epic|heroic|cinematic|grand|dramatic)/.test(mood)) return 'm_novel_cinematic_arc';
  if (/(calm|peaceful|soft|ambient|nostalgic|melancholic|sad)/.test(mood)) return 'm_novel_ambient_pages';
  return 'm_novel_mystery_night';
};

const normalizeTitleHeadingLinesInner = (sourceText: string, scriptText: string): string => {
  const sourceLines = String(sourceText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const firstSourceLine = sourceLines[0];
  if (!firstSourceLine || firstSourceLine.includes(':')) {
    return scriptText;
  }

  const lines = String(scriptText || '').split(/\r?\n/);
  const firstScriptLine = String(lines[0] || '').trim();
  const malformedHeadingMatch = firstScriptLine.match(/^([^:\n]+?)\s*\(([^)]+)\):\s*(.+)$/);
  if (!malformedHeadingMatch) {
    return scriptText;
  }

  const malformedHeadingLabel = normalizeSpeakerName(malformedHeadingMatch[1] || '');
  const normalizedSourceHeading = normalizeSpeakerName(firstSourceLine);
  if (!malformedHeadingLabel || malformedHeadingLabel.toLowerCase() !== normalizedSourceHeading.toLowerCase()) {
    return scriptText;
  }

  lines[0] = `Narrator (Neutral): ${firstSourceLine}`;
  return lines.join('\n');
};

export const autoFormatScript = async (
  text: string,
  settings: GenerationSettings,
  mode: 'audio_drama' = 'audio_drama',
  options?: DirectorOptions,
  existingCharacters: CharacterProfile[] = []
): Promise<{
  formattedText: string,
  cast: {
    name: string,
    gender: 'Male' | 'Female' | 'Unknown',
    age?: 'Child' | 'Young Adult' | 'Adult' | 'Elderly' | undefined
  }[],
  crewTags?: string[] | undefined,
  mood?: string | undefined,
  suggestedMusicTrackId?: string | undefined
}> => {
  const castContext = existingCharacters.length > 0
    ? `**EXISTING CAST:** ${existingCharacters.map(c => `${c.name} (${c.gender})`).join(', ')}. Reuse these if applicable.`
    : "Detect characters.";
  const requestedMode = 'audio drama';
  const requestedStyle = options?.style || 'natural';
  const requestedTone = options?.tone || 'neutral';
  
  const systemPrompt = `You are a World-Class Audio Drama Director.
Transform input text into a strict audio script format.

${castContext}
Target mode: ${requestedMode}
Preferred style: ${requestedStyle}
Preferred tone: ${requestedTone}

**TASK:**
1. Identify speakers. Detect Gender (Male/Female) and Age (Child/Young Adult/Adult/Elderly).
2. Preserve original narrative sequence and meaning.
3. Convert prose to dialogue format only where source indicates speech: "Character (PrimaryEmotion[, CueTag...]): Dialogue".
4. ADVANCED TAG RULES:
   - First tag must be an emotion (e.g., Neutral, Angry, Calm, Sad, Happy, Shouting, Crying).
   - Additional comma-separated tags are crew/performance cues (e.g., Wearing earphones, Whispering to self, Smiling).
   - Keep emotion and cue tags concise.
5. For quoted/direct speech in source, always emit an explicit speaker line. Do not swallow attributed speech inside narrator lines.
6. Keep narrator lines only for non-spoken prose.
7. Speaker names must remain in source script consistently across all lines.
8. If speaker is unknown, use "Unknown Speaker (Neutral): ...".
9. Preserve capitalization for character names.
10. Never invent new conversations that are not implied by the source text.
11. Language Fidelity: Keep output in the same language(s), script(s), and code-switch pattern as the source text. Do not translate, normalize, or romanize unless already present in the source.
12. Titles, chapter headings, scene headings, and standalone labels are narration context, not speakers.
13. Keep narrator lines only for non-spoken prose, titles, headings, and scene labels.

Bad example (do not do this):
Narrator (Neutral): Mother told him to buy vegetables.

Good example:
माँ (Neutral): मोहन, ज़रा सब्ज़ी लेने चले जाओ।

**Output JSON Schema:**
{
  "cast": [
    { "name": "string", "gender": "Male|Female|Unknown", "age": "string" }
  ],
  "script": "string (The full formatted script text. NO MARKDOWN.)",
  "mood": "string"
}

Language Lock: Preserve source-language output exactly; no cross-language conversion.

IMPORTANT: Return ONLY valid JSON with NO additional text.`;
  
  const userPrompt = `Direct this text (preserve its original language/script exactly):\n"${text.substring(0, 50000)}"`;
  
  try {
    const resultText = await generateText(systemPrompt, userPrompt, settings, true);
    const json = extractJSON(resultText) as any;
    
    if (!json || !json.script) {
      const fallbackParse = parseMultiSpeakerScript(text);
      return {
        formattedText: text,
        cast: fallbackParse.speakersList.map((name) => ({
          name,
          gender: guessGenderFromName(name),
        })),
        crewTags: fallbackParse.crewTagsList || [],
      };
    }

    const scriptText = String(json.script || text);
    const attributionGuard = enforceAttributionFidelity(text, scriptText);
    const finalScriptText = normalizeTitleHeadingLinesInner(text, attributionGuard.script);
    if (attributionGuard.rewrites > 0) {
      console.warn(`[ai-director] attribution_guard_rewrites=${attributionGuard.rewrites}`);
    }
    const parsedFromScript = parseMultiSpeakerScript(finalScriptText);
    const castMap = new Map<string, {
      name: string;
      gender: 'Male' | 'Female' | 'Unknown';
      age?: 'Child' | 'Young Adult' | 'Adult' | 'Elderly' | undefined;
    }>();

    const rawCast = Array.isArray(json.cast) ? json.cast : [];
    rawCast.forEach((entry: any) => {
      const name = normalizeSpeakerName(String(entry?.name || ''));
      if (!name) return;
      if (!isLikelySpeakerName(name)) return;
      const genderRaw = String(entry?.gender || '').trim().toLowerCase();
      const ageRaw = String(entry?.age || '').trim();
      const key = name.toLowerCase();
      castMap.set(key, {
        name,
        gender: genderRaw === 'male' ? 'Male' : genderRaw === 'female' ? 'Female' : 'Unknown',
        age: ageRaw === 'Child' || ageRaw === 'Young Adult' || ageRaw === 'Adult' || ageRaw === 'Elderly'
          ? ageRaw
          : undefined,
      });
    });

    parsedFromScript.speakersList.forEach((speaker) => {
      const key = speaker.toLowerCase();
      if (castMap.has(key)) return;
      castMap.set(key, {
        name: speaker,
        gender: guessGenderFromName(speaker),
      });
    });

    return {
      formattedText: finalScriptText,
      cast: Array.from(castMap.values()),
      crewTags: parsedFromScript.crewTagsList || [],
      mood: json.mood,
      suggestedMusicTrackId: suggestMusicTrackFromMood(json.mood),
    };
  } catch (e: any) {
    throw new Error(cleanErrorMessage(e));
  }
};

export const autoDirectStudioScript = async (
  text: string,
  settings: GenerationSettings,
  options?: DirectorOptions,
  existingCharacters: CharacterProfile[] = []
): Promise<{
  directedText: string;
  cast: {
    name: string;
    gender: 'Male' | 'Female' | 'Unknown';
    age?: 'Child' | 'Young Adult' | 'Adult' | 'Elderly' | undefined;
  }[];
  mood?: string | undefined;
  crewTags?: string[] | undefined;
  suggestedMusicTrackId?: string | undefined;
}> => {
  const result = await autoFormatScript(text, settings, 'audio_drama', options, existingCharacters);
  return {
    directedText: result.formattedText,
    cast: result.cast,
    mood: result.mood,
    crewTags: result.crewTags,
    suggestedMusicTrackId: result.suggestedMusicTrackId,
  };
};

export const inferSpeakerTraitHintsWithAi = async (
  text: string,
  _settings: GenerationSettings,
  knownSpeakers: string[] = []
): Promise<{
  speakers: string[];
  traitHints: Record<string, {
    gender?: 'Male' | 'Female' | 'Unknown';
    ageGroup?: 'Child' | 'Adult' | 'Elderly' | 'Unknown';
    tone?: 'calm' | 'energetic' | 'serious';
  }>;
}> => {
  const parsed = parseMultiSpeakerScript(text);
  const speakers = Array.from(
    new Set([...knownSpeakers, ...parsed.speakersList].map((speaker) => String(speaker || '').trim()).filter(Boolean))
  );
  return {
    speakers,
    traitHints: {},
  };
};