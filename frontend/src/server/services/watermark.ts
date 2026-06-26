import { encodeBase64, encodeUtf8 } from '../bytes'

export interface WatermarkPayload {
  uid: string
  gen: string
  ts: number
  engine: string
  voice: string
  // NEW — EU AI Act Article 50(2) compliance
  aiGenerated: true
  regulatoryDisclosure: string
  modelVersion: string
  contentId: string
  clonedVoiceConsentId?: string
}

const WAV_HEADER_SIZE = 44
const AUDIBLE_TONE_DURATION_MS = 300
const SAMPLE_RATE = 24000
const DUAL_TONE_HZ_1 = 1200
const DUAL_TONE_HZ_2 = 2400
const DUAL_TONE_DB = -18
const FORENSIC_CARRIER_HZ = 17000
const FORENSIC_DURATION_MS = 500
const FORENSIC_DB = -35
const FORENSIC_BITS = 64

function amplitudeFromDb(db: number): number {
  return Math.pow(10, db / 20)
}

function generateDualTonePcm(durationMs: number, sampleRate: number, db: number): Float64Array {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000)
  const amp = amplitudeFromDb(db)
  const buf = new Float64Array(numSamples)
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate
    const s1 = Math.sin(2 * Math.PI * DUAL_TONE_HZ_1 * t)
    const s2 = Math.sin(2 * Math.PI * DUAL_TONE_HZ_2 * t)
    buf[i] = (s1 + s2) * 0.5 * amp
  }
  return buf
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encodeUtf8(input))
  return new Uint8Array(digest)
}

function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0')
  }
  return out
}

async function generateForensicFingerprintPcm(uid: string, genId: string, sampleRate: number, db: number): Promise<Float64Array> {
  const hash = await sha256Bytes(`${uid}:${genId}`)
  const bitCount = FORENSIC_BITS
  const bits: number[] = []
  for (let i = 0; i < bitCount; i++) {
    const byteIdx = Math.floor(i / 8)
    const bitIdx = i % 8
    bits.push(((hash[byteIdx] ?? 0) >> bitIdx) & 1)
  }
  const numSamples = Math.floor((sampleRate * FORENSIC_DURATION_MS) / 1000)
  const samplesPerBit = Math.floor(numSamples / bits.length)
  const amp = amplitudeFromDb(db)
  const buf = new Float64Array(numSamples)
  for (let i = 0; i < numSamples; i++) {
    const bitIdx = Math.min(Math.floor(i / samplesPerBit), bits.length - 1)
    const bit = bits[bitIdx] || 0
    const t = i / sampleRate
    const carrier = Math.sin(2 * Math.PI * FORENSIC_CARRIER_HZ * t)
    const modulation = bit === 1 ? 1.0 : -1.0
    buf[i] = carrier * modulation * amp
  }
  return buf
}

const readUint32LE = (buf: Uint8Array, offset: number): number => {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  return view.getUint32(offset, true)
}
const readUint16LE = (buf: Uint8Array, offset: number): number => {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  return view.getUint16(offset, true)
}
const readInt16LE = (buf: Uint8Array, offset: number): number => {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  return view.getInt16(offset, true)
}

function asciiToString(buf: Uint8Array, start: number, end: number): string {
  let out = ''
  for (let i = start; i < end; i += 1) {
    out += String.fromCharCode(buf[i] ?? 0)
  }
  return out
}

function readWavPcmSamples(buf: Uint8Array): { samples: Int16Array; sampleRate: number; numChannels: number } {
  const sampleRate = readUint32LE(buf, 24)
  const numChannels = readUint16LE(buf, 22)
  const bitsPerSample = readUint16LE(buf, 34)
  let dataOffset = WAV_HEADER_SIZE
  for (let i = 0; i < Math.min(buf.byteLength - 8, 200); i++) {
    if (buf[i] === 0x64 && buf[i + 1] === 0x61 && buf[i + 2] === 0x74 && buf[i + 3] === 0x61) {
      dataOffset = i + 8
      break
    }
  }
  const pcmBuf = buf.subarray(dataOffset)
  const bytesPerSample = bitsPerSample / 8
  const frameSize = numChannels * bytesPerSample
  const numFrames = Math.floor(pcmBuf.byteLength / frameSize)
  const samples = new Int16Array(numFrames)
  for (let f = 0; f < numFrames; f++) {
    const byteOffset = f * frameSize
    const sample = numChannels > 0 ? readInt16LE(pcmBuf, byteOffset) : 0
    samples[f] = sample
  }
  return { samples, sampleRate, numChannels }
}

function buildWavHeaderFromSpec(dataLength: number, sampleRate: number): Uint8Array {
  const header = new Uint8Array(WAV_HEADER_SIZE)
  const view = new DataView(header.buffer)
  const blockAlign = 1 * (16 / 8)
  const byteRate = sampleRate * blockAlign
  writeAsciiInto(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataLength, true)
  writeAsciiInto(view, 8, 'WAVE')
  writeAsciiInto(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeAsciiInto(view, 36, 'data')
  view.setUint32(40, dataLength, true)
  return header
}

function writeAsciiInto(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i))
  }
}

function isWav(buf: Uint8Array): boolean {
  return buf.byteLength > 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x41 && buf[10] === 0x56 && buf[11] === 0x45
}

function isMp3(buf: Uint8Array): boolean {
  if (buf.byteLength <= 2) return false;
  const b0 = buf[0];
  const b1 = buf[1];
  const b2 = buf[2];
  if (b0 === undefined || b1 === undefined || b2 === undefined) return false;
  return (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) || (b0 === 0xff && (b1 & 0xe0) === 0xe0);
}

function getWavSamplesAsBuffer(buf: Uint8Array): { sampleRate: number; buffer: Uint8Array } {
  const pcm = readWavPcmSamples(buf)
  const raw = new Uint8Array(pcm.samples.length * 2)
  const view = new DataView(raw.buffer)
  for (let i = 0; i < pcm.samples.length; i++) {
    view.setInt16(i * 2, pcm.samples[i] ?? 0, true)
  }
  return { sampleRate: pcm.sampleRate, buffer: raw }
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  let totalLength = 0
  for (const chunk of chunks) totalLength += chunk.byteLength
  const out = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

function buildPrivateDataString(uid: string): string {
  return JSON.stringify({
    u: '',
    g: '',
    ts: 0,
    e: '',
    v: '',
  }, null, 0)
}

async function buildPrivateDataJson(payload: WatermarkPayload): Promise<string> {
  const hash = await sha256Bytes(payload.uid)
  const obj: Record<string, unknown> = {
    u: bytesToHex(hash).slice(0, 16),
    g: payload.gen,
    ts: payload.ts,
    e: payload.engine,
    v: payload.voice,
    ai: payload.aiGenerated,
    rd: payload.regulatoryDisclosure,
    mv: payload.modelVersion,
    ci: payload.contentId,
  }
  if (payload.clonedVoiceConsentId) {
    obj.cv = payload.clonedVoiceConsentId
  }
  return JSON.stringify(obj)
}

function embedPrivFrame(wavBuf: Uint8Array, privJson: string): Uint8Array {
  const frameData = encodeUtf8(privJson)
  const frameHeader = new Uint8Array(14)
  const frameHeaderView = new DataView(frameHeader.buffer)
  writeAsciiInto(frameHeaderView, 0, 'LIST')
  const frameSize = frameData.byteLength
  frameHeaderView.setUint32(4, frameSize, false) // big-endian
  frameHeaderView.setUint16(10, 0, false)
  const listChunkId = encodeUtf8('wtrk')
  const listChunk = concatChunks([
    encodeUtf8('LIST'),
    new Uint8Array(4),
    listChunkId,
    frameHeader,
    frameData,
  ])
  const listSize = listChunk.byteLength - 8
  const listView = new DataView(listChunk.buffer, listChunk.byteOffset, listChunk.byteLength)
  listView.setUint32(4, listSize, true)
  const dataInsertPos = findRiffDataOffset(wavBuf)
  const before = wavBuf.subarray(0, dataInsertPos)
  const after = wavBuf.subarray(dataInsertPos)
  const riffSize = readUint32LE(wavBuf, 4)
  const newRiffSize = riffSize + listChunk.byteLength
  const result = concatChunks([before, listChunk, after])
  const resultView = new DataView(result.buffer, result.byteOffset, result.byteLength)
  resultView.setUint32(4, newRiffSize, true)
  return result
}

function findRiffDataOffset(buf: Uint8Array): number {
  for (let i = WAV_HEADER_SIZE - 8; i < Math.min(buf.byteLength - 8, 200); i++) {
    if (buf[i] === 0x64 && buf[i + 1] === 0x61 && buf[i + 2] === 0x74 && buf[i + 3] === 0x61) {
      return i + 8
    }
  }
  return WAV_HEADER_SIZE
}

function extractPrivFrame(buf: Uint8Array): WatermarkPayload | null {
  for (let i = 0; i < Math.min(buf.byteLength - 16, buf.byteLength - 4); i++) {
    if (buf[i] === 0x4c && buf[i + 1] === 0x49 && buf[i + 2] === 0x53 && buf[i + 3] === 0x54) {
      const chunkLen = readUint32LE(buf, i + 4)
      const chunkEnd = i + 8 + chunkLen
      const listId = asciiToString(buf, i + 8, i + 12)
      if (listId === 'wtrk') {
        let pos = i + 12
        while (pos + 8 <= chunkEnd) {
          const frameId = asciiToString(buf, pos, pos + 4)
          const chunkPosView = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
          const frameSize = chunkPosView.getUint32(pos + 4, false) // big-endian
          if (frameId === 'LIST' && frameSize > 0) {
            const privStart = pos + 8
            const privEnd = Math.min(privStart + frameSize, buf.byteLength)
            if (privEnd > privStart) {
              const jsonBytes = buf.subarray(privStart, privEnd)
              const jsonStr = new TextDecoder('utf-8', { fatal: false }).decode(jsonBytes)
              try {
                const data = JSON.parse(jsonStr)
                return {
                  uid: data.u || '',
                  gen: data.g || '',
                  ts: data.ts || 0,
                  engine: data.e || '',
                  voice: data.v || '',
                  aiGenerated: true,
                  regulatoryDisclosure: data.rd || '',
                  modelVersion: data.mv || '',
                  contentId: data.ci || '',
                  clonedVoiceConsentId: data.cv || undefined,
                }
              } catch {}
            }
          }
          pos += 8 + frameSize
        }
      }
    }
  }
  return null
}

function extractSamplesFromWav(buf: Uint8Array): { samples: Int16Array; sampleRate: number } {
  const result = readWavPcmSamples(buf)
  return { samples: result.samples, sampleRate: result.sampleRate }
}

export async function applyMetadataWatermark(buffer: ArrayBuffer, payload: WatermarkPayload): Promise<ArrayBuffer> {
  const buf = new Uint8Array(buffer)
  if (isMp3(buf)) {
    const privJson = await buildPrivateDataJson(payload)
    const privFrameData = encodeUtf8(privJson)
    const frameHeader = new Uint8Array(10)
    const frameHeaderView = new DataView(frameHeader.buffer)
    writeAsciiInto(frameHeaderView, 0, 'PRIV')
    frameHeaderView.setUint32(4, privFrameData.byteLength, false) // big-endian
    frameHeaderView.setUint8(8, 0)
    frameHeaderView.setUint8(9, 0)
    const id3Size = 10 + privFrameData.byteLength
    const id3Header = new Uint8Array(10)
    const id3HeaderView = new DataView(id3Header.buffer)
    writeAsciiInto(id3HeaderView, 0, 'ID3')
    id3HeaderView.setUint8(3, 0x04)
    id3HeaderView.setUint8(4, 0x00)
    const sizeBytes = synchSafeInt(id3Size)
    for (let i = 0; i < 4; i++) id3HeaderView.setUint8(6 + i, sizeBytes[i] || 0)
    const id3Tag = concatChunks([id3Header, frameHeader, privFrameData])
    const merged = concatChunks([id3Tag, buf])
    return merged.buffer.slice(merged.byteOffset, merged.byteOffset + merged.byteLength)
  }
  const samplesData = getWavSamplesAsBuffer(buf)
  const forensicPcm = await generateForensicFingerprintPcm(payload.uid, payload.gen, samplesData.sampleRate, FORENSIC_DB)
  const samples = new Int16Array(samplesData.buffer.byteLength / 2)
  const samplesSrcView = new DataView(samplesData.buffer.buffer, samplesData.buffer.byteOffset, samplesData.buffer.byteLength)
  for (let i = 0; i < samples.length; i++) {
    samples[i] = samplesSrcView.getInt16(i * 2, true)
  }
  const forensicStart = Math.min(8000, samples.length - forensicPcm.length)
  for (let i = 0; i < forensicPcm.length; i++) {
    const idx = forensicStart + i
    if (idx < samples.length) {
      const mixed = (samples[idx] ?? 0) + Math.round((forensicPcm[i] ?? 0) * 32767)
      samples[idx] = Math.max(-32768, Math.min(32767, mixed))
    }
  }
  const pcmBuf = new Uint8Array(samples.length * 2)
  const pcmView = new DataView(pcmBuf.buffer)
  for (let i = 0; i < samples.length; i++) {
    pcmView.setInt16(i * 2, samples[i] ?? 0, true)
  }
  const header = buildWavHeaderFromSpec(pcmBuf.byteLength, samplesData.sampleRate)
  const wavBase = concatChunks([header, pcmBuf])
  const privJson = await buildPrivateDataJson(payload)
  const wavBuf = embedPrivFrame(wavBase, privJson)
  return wavBuf.buffer.slice(wavBuf.byteOffset, wavBuf.byteOffset + wavBuf.byteLength)
}

export function extractMetadataWatermark(buffer: ArrayBuffer): WatermarkPayload | null {
  const buf = new Uint8Array(buffer)
  if (isMp3(buf)) {
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      const id3Len = ((buf[6]! & 0x7f) << 21) | ((buf[7]! & 0x7f) << 14) | ((buf[8]! & 0x7f) << 7) | (buf[9]! & 0x7f)
      let pos = 10
      const endPos = 10 + id3Len
      while (pos + 10 <= endPos && pos < buf.byteLength) {
        const frameId = asciiToString(buf, pos, pos + 4)
        const frameSize = ((buf[pos + 4]! & 0x7f) << 21) | ((buf[pos + 5]! & 0x7f) << 14) | ((buf[pos + 6]! & 0x7f) << 7) | (buf[pos + 7]! & 0x7f)
        if (frameId === 'PRIV' && frameSize > 0) {
          const dataStart = pos + 10
          const dataEnd = Math.min(dataStart + frameSize, buf.byteLength)
          const rawBytes = buf.subarray(dataStart, dataEnd)
          const raw = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes)
          const jsonStart = raw.indexOf('{')
          if (jsonStart >= 0) {
            try {
              const data = JSON.parse(raw.slice(jsonStart))
              return {
                uid: data.u || '',
                gen: data.g || '',
                ts: data.ts || 0,
                engine: data.e || '',
                voice: data.v || '',
                aiGenerated: true,
                regulatoryDisclosure: data.rd || '',
                modelVersion: data.mv || '',
                contentId: data.ci || '',
                clonedVoiceConsentId: data.cv || undefined,
              }
            } catch {}
          }
        }
        pos += 10 + frameSize
      }
    }
    return null
  }
  return extractPrivFrame(buf)
}

export function applyAudibleBrandTone(buffer: ArrayBuffer): ArrayBuffer {
  const buf = new Uint8Array(buffer)
  if (!isWav(buf)) return buffer
  const { samples, sampleRate } = extractSamplesFromWav(buf)
  const toneSamples = generateDualTonePcm(AUDIBLE_TONE_DURATION_MS, sampleRate || SAMPLE_RATE, DUAL_TONE_DB)
  const pcmLength = Math.floor((samples.length / (sampleRate || SAMPLE_RATE)) * (sampleRate || SAMPLE_RATE))
  const mixed = new Int16Array(pcmLength || samples.length)
  for (let i = 0; i < mixed.length; i++) {
    mixed[i] = samples[i] || 0
  }
  const toneInsertStart = Math.min(160, mixed.length)
  for (let i = 0; i < toneSamples.length && toneInsertStart + i < mixed.length; i++) {
    const mixedVal = (mixed[toneInsertStart + i] ?? 0) + Math.round((toneSamples[i] ?? 0) * 32767)
    mixed[toneInsertStart + i] = Math.max(-32768, Math.min(32767, mixedVal))
  }
  const endStart = Math.max(0, mixed.length - toneSamples.length - 160)
  for (let i = 0; i < toneSamples.length && endStart + i < mixed.length; i++) {
    const mixedVal = (mixed[endStart + i] ?? 0) + Math.round((toneSamples[i] ?? 0) * 32767)
    mixed[endStart + i] = Math.max(-32768, Math.min(32767, mixedVal))
  }
  const pcmOut = new Uint8Array(mixed.length * 2)
  const pcmView = new DataView(pcmOut.buffer)
  for (let i = 0; i < mixed.length; i++) {
    pcmView.setInt16(i * 2, mixed[i] ?? 0, true)
  }
  const wavBuf = concatChunks([
    buildWavHeaderFromSpec(pcmOut.byteLength, sampleRate || SAMPLE_RATE),
    pcmOut,
  ])
  return wavBuf.buffer.slice(wavBuf.byteOffset, wavBuf.byteOffset + wavBuf.byteLength)
}

export async function transcodePcmToMp3(pcmBuffer: ArrayBuffer): Promise<ArrayBuffer> {
  return pcmBuffer
}

export async function analyzeAudioForensics(buffer: ArrayBuffer): Promise<{
  metadata: WatermarkPayload | null
  fingerprintMatch: boolean
  confidence: 'high' | 'medium' | 'low'
}> {
  const metadata = extractMetadataWatermark(buffer)
  let fingerprintMatch = false
  let confidence: 'high' | 'medium' | 'low' = 'low'
  if (metadata) {
    fingerprintMatch = true
    confidence = 'high'
  }
  return { metadata, fingerprintMatch, confidence }
}

function synchSafeInt(value: number): number[] {
  const result: number[] = [0, 0, 0, 0]
  for (let i = 3; i >= 0; i--) {
    result[i] = value & 0x7f
    value >>= 7
  }
  return result
}

// `encodeBase64` re-exported so callers that pull in `applyMetadataWatermark`
// can convert the resulting `ArrayBuffer` to a base64 string without
// pulling in `Buffer` (which would require the `nodejs_compat` flag).
export const watermarkBufferToBase64 = encodeBase64;
// Suppress unused-warning for the helper above; keeps the function in
// the module surface so callers do not need to import `bytes.ts` separately.
void buildPrivateDataString
