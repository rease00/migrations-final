import { GenerationSettings, VoiceSampleAnalysis, RemoteSpeaker } from '@/types';
import { generateText } from "./geminiGenerationService";
import { callGeminiWithFallback } from "./geminiGenerationService";
import { cleanErrorMessage, blobToBase64, extractJSON } from "./geminiAudioUtils";
import { extractAudioFromVideo } from "./geminiAudioUtils";
import { normalizeEmotionTag } from "../emotionTagRules";

const resolveGeminiApiKey = (settings: Pick<GenerationSettings, 'geminiApiKey'>): string => {
  return String(settings.geminiApiKey || '').trim();
};

// --- DETECTION SERVICES ---
export const detectLanguage = async (text: string, _settings: GenerationSettings): Promise<string> => {
  if (!text || text.trim().length < 3) return 'en';
  if (/\b(kya|kyu|kaise|main|tum|aap|hai|hain|tha)\b/i.test(text)) return 'hi-latn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  if (/[\u3040-\u309f]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  return 'en';
};

export const generateTextContent = async (prompt: string, currentText: string | undefined, settings: GenerationSettings): Promise<string> => {
  const systemPrompt = "You are a creative writing assistant. Output ONLY the requested text with NO additional commentary.";
  const userPrompt = currentText ? `Original Text: "${currentText}"\n\nTask: ${prompt}` : `Task: ${prompt}`;
  return await generateText(systemPrompt, userPrompt, settings, false);
};

export const translateText = async (text: string, targetLanguage: string, settings: GenerationSettings): Promise<string> => {
  let promptLang = targetLanguage;
  
  let additionalInstruction = "";

  if (targetLanguage === 'Hinglish') {
    promptLang = "Hinglish (Urban Indian English)";
    additionalInstruction = `
    SPECIFIC INSTRUCTIONS FOR HINGLISH:
    1. Code-mix Hindi and English naturally (like urban Indians speak).
    2. Use English for nouns, technical terms, and impactful adjectives (e.g. "Problem create mat karo", "Situation intense hai").
    3. Use Hindi (Roman script) for grammar, connective words, and core emotions.
    4. Keep it conversational and informal where appropriate.
    5. STRICTLY use Roman characters (Latin script). No Devanagari.
    `;
  }
  
  // Check if it looks like a script with timestamps
  const isScript = /^(?:\s*[\[\(]?(\d{1,2}:\d{2}))/m.test(text);
  
  let systemPrompt = `Translate the following text to ${promptLang}. ${additionalInstruction}`;
  
  if (isScript) {
    systemPrompt += `

IMPORTANT RULES:
1. Preserve all timestamps exactly, including ranges like (00:00.00-00:03.50).
2. Preserve Speaker names and Emotions in parenthesis.
3. Only translate the dialogue text.
4. Maintain the original line structure.
`;
  } else {
    systemPrompt += ` Preserve "Speaker: " format if present.`;
  }
  
  return await generateText(systemPrompt, text, settings, false);
};

export const translateVideoContent = async (videoFile: File, targetLanguage: string, settings: GenerationSettings): Promise<string> => {
  const audioBlob = await extractAudioFromVideo(videoFile);
  const geminiKey = resolveGeminiApiKey(settings);
  if (!geminiKey) throw new Error("API Key missing");
  const base64Audio = await blobToBase64(audioBlob);
  
  let userPrompt = "";
  if (targetLanguage === 'Original' || targetLanguage === 'Auto' || !targetLanguage) {
    userPrompt = `Transcribe the audio verbatim in its original language.
Format EXACTLY as: (MM:SS) Speaker (Emotion): Dialogue.
Identify speakers by name if possible, otherwise use Speaker 1, Speaker 2.`;
  } else {
    userPrompt = `Transcribe the audio and translate it to ${targetLanguage}.
Format EXACTLY as: (MM:SS) Speaker (Emotion): Dialogue.
Preserve the original timing (timestamps) accurately.`;
  }
  
  const contentParts = [
    { inlineData: { mimeType: "audio/wav", data: base64Audio } },
    { text: userPrompt }
  ];
  
  try {
    return await callGeminiWithFallback(contentParts, geminiKey);
  } catch (e: any) {
    throw new Error(`Video translation failed: ${cleanErrorMessage(e)}`);
  }
};

export const analyzeVoiceSample = async (_audioBlob: Blob, settings: GenerationSettings): Promise<VoiceSampleAnalysis> => {
  const audioBlob = _audioBlob;
  const geminiKey = resolveGeminiApiKey(settings);
  if (!geminiKey) {
    throw new Error('Voice analysis failed. Configure Gemini API key.');
  }

  const base64Audio = await blobToBase64(audioBlob);
  const contentParts = [
    { inlineData: { mimeType: audioBlob.type || 'audio/wav', data: base64Audio } },
    {
      text: [
        'Analyze this voice sample for TTS voice cloning.',
        'Return strict JSON:',
        '{',
        '  "description": "short voice profile summary",',
        '  "emotion": "Neutral|Happy|Sad|Angry|Excited|Calm",',
        '  "style": "default or style label",',
        '  "confidence": 0.0',
        '}',
      ].join('\n'),
    },
  ];
  const raw = await callGeminiWithFallback(contentParts, geminiKey, { jsonMode: true });
  const parsed = extractJSON(raw) as any;
  const description = String(parsed?.description || '').trim();
  const emotionRaw = String(parsed?.emotion || '').trim();
  const emotion = normalizeEmotionTag(emotionRaw) || emotionRaw;
  const style = String(parsed?.style || '').trim();
  const confidenceRaw = Number(parsed?.confidence);
  const confidence = Number.isFinite(confidenceRaw) ? Math.max(0, Math.min(1, confidenceRaw)) : undefined;
  if (!description) {
    throw new Error('Voice analysis returned invalid response.');
  }
  const emotionHint = emotion
    ? {
        emotion,
        style: style || undefined,
        confidence,
      }
    : undefined;
  return {
    description,
    ...(emotionHint ? { emotionHint } : {}),
  };
};

// --- FETCH REMOTE SPEAKERS ---
export const fetchRemoteSpeakers = async (backendUrl: string): Promise<RemoteSpeaker[]> => {
  if (!backendUrl) return [];
  
  let url = backendUrl.replace(/\/$/, '');
  if (!url.endsWith('/speakers')) url += '/speakers';
  
  try {
    const res = await fetch(url, {
      headers: { 'ngrok-skip-browser-warning': 'true', 'Accept': 'application/json' }
    });
    
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("text/html")) {
      throw new Error("Endpoint returned HTML. Check Ngrok URL.");
    }
    
    if (!res.ok) throw new Error(`Status ${res.status}`);
    
    const data = await res.json() as any;
    
    if (Array.isArray(data)) {
      if (data.length === 0) return [];
      if (typeof data[0] === 'string') return data.map((s: string) => ({ id: s, name: s }));
      if (data[0].id) return data.map((s: any) => ({ id: String(s.id), name: s.name }));
    }
    else if (data.speakers && Array.isArray(data.speakers)) {
      const speakers = data.speakers;
      if (typeof speakers[0] === 'string') return speakers.map((s: string) => ({ id: s, name: s }));
      return speakers;
    }
    
    return [];
  } catch (e) {
    // kept for prod error visibility
    console.warn("Failed to fetch remote speakers:", e);
    throw e;
  }
};

// Helper to fetch clone audio data as base64
export async function getCloneBase64(sampleUrl: string): Promise<string | null> {
  try {
    const res = await fetch(sampleUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i] ?? 0);
    }
    return btoa(binary);
  } catch(e) {
    // kept for prod error visibility
    console.warn("Clone base64 failed:", e);
    return null;
  }
}