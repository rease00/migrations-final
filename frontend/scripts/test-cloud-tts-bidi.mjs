#!/usr/bin/env node

/**
 * Vertex AI Text-to-Speech bidirectional streaming smoke test.
 *
 * Uses sequential REST calls (since gRPC bidirectional streaming is not
 * available in Cloudflare Workers) to simulate streaming TTS.
 *
 * Environment variables:
 *   GCP_PROJECT_1_NUMBER  — GCP project number (default: '')
 *   GCP_PROJECT_1_API_KEY — Vertex AI API key (default: '')
 *   VF_BIDI_TEST_REGION   — GCP region (default: 'us-central1')
 *   VF_BIDI_TEST_MODEL    — TTS model (default: 'gemini-2.5-flash-tts')
 *   VF_BIDI_TEST_VOICE    — Voice name (default: 'Kore')
 *   VF_BIDI_TEST_LANGUAGE — Language code (default: 'en-US')
 *   VF_BIDI_TEST_PROMPT   — Optional prompt for first chunk
 *
 * Usage: node scripts/test-cloud-tts-bidi.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const PROJECT_NUMBER = process.env.GCP_PROJECT_1_NUMBER || '';
const API_KEY = process.env.GCP_PROJECT_1_API_KEY || '';
const REGION = String(process.env.VF_BIDI_TEST_REGION || 'us-central1').trim() || 'us-central1';
const MODEL = String(process.env.VF_BIDI_TEST_MODEL || 'gemini-2.5-flash-tts').trim() || 'gemini-2.5-flash-tts';
const VOICE = String(process.env.VF_BIDI_TEST_VOICE || 'Kore').trim() || 'Kore';
const LANGUAGE = String(process.env.VF_BIDI_TEST_LANGUAGE || 'en-US').trim() || 'en-US';
const PROMPT = String(
  process.env.VF_BIDI_TEST_PROMPT
  || 'Read the following in a clean, natural audiobook style with steady pacing.',
).trim();

if (!PROJECT_NUMBER || !API_KEY) {
  console.error('Error: GCP_PROJECT_1_NUMBER and GCP_PROJECT_1_API_KEY must be set.');
  process.exitCode = 1;
}

const ENDPOINT = `https://${REGION}-aiplatform.googleapis.com/v1beta1/projects/${PROJECT_NUMBER}/locations/${REGION}/publishers/google/models/${MODEL}:predict`;

const frontendRoot = path.resolve(import.meta.dirname, '..');
const outputDir = path.resolve(frontendRoot, '.artifacts');
const outputPath = path.join(outputDir, 'cloud-tts-bidi-smoke.wav');

const textChunks = [
  'This is a bidirectional streaming smoke test for V FLOW AI.',
  'We are measuring how quickly the first audio bytes arrive from Vertex AI Text-to-Speech.',
  'If this sounds smooth and starts fast, the streaming path is healthy.',
];

function buildWavHeader(dataLength) {
  const header = Buffer.alloc(44);
  const blockAlign = 2;
  const byteRate = 24000 * blockAlign;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataLength, 40);
  return header;
}

async function synthesizeChunk(text, isFirst) {
  const textWithPrompt = isFirst && PROMPT ? `${PROMPT}\n\n${text}` : text;

  const payload = {
    instances: [{
      text: textWithPrompt,
      voice: { name: VOICE, languageCode: LANGUAGE },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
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
    const errorText = await response.text();
    throw new Error(`Vertex AI TTS error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const base64 = data.predictions?.[0]?.bytesBase64Encoded;
  if (!base64) {
    throw new Error('Vertex AI TTS: No audio content in response');
  }

  return Buffer.from(base64, 'base64');
}

async function run() {
  await fs.mkdir(outputDir, { recursive: true });

  const startedAt = performance.now();
  let firstChunkAt = 0;
  let chunkCount = 0;
  let totalBytes = 0;
  const audioChunks = [];

  for (let index = 0; index < textChunks.length; index += 1) {
    const pcmBuffer = await synthesizeChunk(textChunks[index], index === 0);
    if (pcmBuffer.length === 0) continue;

    if (firstChunkAt === 0) firstChunkAt = performance.now();
    chunkCount += 1;
    totalBytes += pcmBuffer.length;
    audioChunks.push(pcmBuffer);
  }

  const pcm = Buffer.concat(audioChunks);
  if (pcm.length === 0) {
    throw new Error('Streaming returned no audio bytes.');
  }

  const wav = Buffer.concat([buildWavHeader(pcm.length), pcm]);
  await fs.writeFile(outputPath, wav);

  const finishedAt = performance.now();
  const timeToFirstAudioMs = firstChunkAt > 0 ? Math.round(firstChunkAt - startedAt) : -1;
  const totalTimeMs = Math.round(finishedAt - startedAt);
  const audioDurationSeconds = Number((pcm.length / 2 / 24000).toFixed(2));

  console.log(JSON.stringify({
    ok: true,
    endpoint: ENDPOINT,
    projectNumber: PROJECT_NUMBER,
    model: MODEL,
    voice: VOICE,
    languageCode: LANGUAGE,
    prompt: PROMPT,
    textChunkCount: textChunks.length,
    responseChunkCount: chunkCount,
    totalBytes,
    timeToFirstAudioMs,
    totalTimeMs,
    audioDurationSeconds,
    outputPath,
  }, null, 2));
}

run().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
    model: MODEL,
    voice: VOICE,
    languageCode: LANGUAGE,
  }, null, 2));
  process.exitCode = 1;
});
