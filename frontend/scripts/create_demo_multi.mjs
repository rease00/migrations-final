#!/usr/bin/env node

/**
 * Demo multi-speaker audio generator using Vertex AI Text-to-Speech REST API.
 *
 * Environment variables required:
 *   GCP_PROJECT_1_NUMBER  — GCP project number
 *   GCP_PROJECT_1_API_KEY — Vertex AI API key
 *
 * Usage: node scripts/create_demo_multi.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const REGION = 'us-central1';
const MODEL = 'gemini-2.5-flash-tts';

const PROJECT_NUMBER = process.env.GCP_PROJECT_1_NUMBER || '';
const API_KEY = process.env.GCP_PROJECT_1_API_KEY || '';

if (!PROJECT_NUMBER || !API_KEY) {
  console.error('Error: GCP_PROJECT_1_NUMBER and GCP_PROJECT_1_API_KEY must be set.');
  process.exitCode = 1;
}

const ENDPOINT = `https://${REGION}-aiplatform.googleapis.com/v1beta1/projects/${PROJECT_NUMBER}/locations/${REGION}/publishers/google/models/${MODEL}:predict`;

const SCRIPT = [
  { speaker: 'en-US-Journey-F', text: 'The new V-Flow AI platform launched today. Users are generating thousands of scenes without any watermarks!' },
  { speaker: 'en-US-Journey-D', text: 'Did you see the new aurora theme? It looks absolutely stunning on all devices!' },
  { speaker: 'en-US-Journey-F', text: 'Yes, the Deep Space UI makes producing multi-speaker novels a breeze.' },
];

async function synthesizeChunk(text, voiceName) {
  const payload = {
    instances: [{
      text,
      voice: { name: voiceName, languageCode: 'en-US' },
      audioConfig: { audioEncoding: 'MP3' },
    }],
    parameters: { sampleRateHertz: 24000 },
  };

  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Vertex AI TTS error (${response.status}): ${text}`);
  }

  const data = await response.json();
  const base64 = data.predictions?.[0]?.bytesBase64Encoded;
  if (!base64) {
    throw new Error('Vertex AI TTS: No audio content in response');
  }

  return Buffer.from(base64, 'base64');
}

async function generate() {
  const parts = [];
  for (const block of SCRIPT) {
    console.log(`Generating: ${block.speaker}`);
    const audioBuffer = await synthesizeChunk(block.text, block.speaker);
    parts.push(audioBuffer);
  }

  const fullMp3 = Buffer.concat(parts);
  const outPath = path.resolve('./public/audio/demo/ai_director_multi.mp3');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, fullMp3, 'binary');
  console.log(`Saved to ${outPath}`);
}

generate().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
