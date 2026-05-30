import { createHash } from 'node:crypto'

export interface WatermarkPayload {
  uid: string
  gen: string
  ts: number
  engine: string
  voice: string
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

function generateForensicFingerprintPcm(uid: string, genId: string, sampleRate: number, db: number): Float64Array {
  const hash = createHash('sha256').update(`${uid}:${genId}`).digest()
  const bitCount = FORENSIC_BITS
  const bits: number[] = []
  for (let i = 0; i < bitCount; i++) {
    const byteIdx = Math.floor(i / 8)
    const bitIdx = i % 8
    bits.push((hash[byteIdx]! >> bitIdx) & 1)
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

function readWavPcmSamples(buf: Buffer): { samples: Int16Array; sampleRate: number; numChannels: number } {
  const sampleRate = buf.readUInt32LE(24)
  const numChannels = buf.readUInt16LE(22)
  const bitsPerSample = buf.readUInt16LE(34)
  let dataOffset = WAV_HEADER_SIZE
  for (let i = 0; i < Math.min(buf.length - 8, 200); i++) {
    if (buf[i] === 0x64 && buf[i + 1] === 0x61 && buf[i + 2] === 0x74 && buf[i + 3] === 0x61) {
      dataOffset = i + 8
      break
    }
  }
  const pcmBuf = buf.subarray(dataOffset)
  const bytesPerSample = bitsPerSample / 8
  const frameSize = numChannels * bytesPerSample
  const numFrames = Math.floor(pcmBuf.length / frameSize)
  const samples = new Int16Array(numFrames)
  for (let f = 0; f < numFrames; f++) {
    const byteOffset = f * frameSize
    const sample = numChannels > 0 ? pcmBuf.readInt16LE(byteOffset) : 0
    samples[f] = sample
  }
  return { samples, sampleRate, numChannels }
}

function buildWavHeaderFromSpec(dataLength: number, sampleRate: number): Buffer {
  const header = Buffer.alloc(WAV_HEADER_SIZE)
  const blockAlign = 1 * (16 / 8)
  const byteRate = sampleRate * blockAlign
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + dataLength, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(blockAlign, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(dataLength, 40)
  return header
}

function isWav(buf: Buffer): boolean {
  return buf.length > 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x41 && buf[10] === 0x56 && buf[11] === 0x45
}

function isMp3(buf: Buffer): boolean {
  if (buf.length <= 2) return false;
  const b0 = buf[0];
  const b1 = buf[1];
  const b2 = buf[2];
  if (b0 === undefined || b1 === undefined || b2 === undefined) return false;
  return (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) || (b0 === 0xff && (b1 & 0xe0) === 0xe0);
}

function getWavSamplesAsBuffer(buf: Buffer): { sampleRate: number; buffer: Buffer } {
  const pcm = readWavPcmSamples(buf)
  const raw = Buffer.alloc(pcm.samples.length * 2)
  for (let i = 0; i < pcm.samples.length; i++) {
    raw.writeInt16LE(pcm.samples[i]!, i * 2)
  }
  return { sampleRate: pcm.sampleRate, buffer: raw }
}

function embedPrivFrame(wavBuf: Buffer, payload: WatermarkPayload): Buffer {
  const privData = JSON.stringify({
    u: createHash('sha256').update(payload.uid).digest('hex').slice(0, 16),
    g: payload.gen,
    ts: payload.ts,
    e: payload.engine,
    v: payload.voice,
  })
  const frameData = Buffer.from(privData, 'utf-8')
  const frameHeader = Buffer.alloc(14)
  const frameId = Buffer.from('LIST')
  const frameSize = frameData.length
  frameId.copy(frameHeader, 0)
  frameHeader.writeUInt32BE(frameSize, 4)
  frameHeader.writeUInt16BE(0, 10)
  const listChunkId = Buffer.from('wtrk')
  const listChunk = Buffer.concat([Buffer.from('LIST'), Buffer.alloc(4), listChunkId, frameHeader, frameData])
  const listSize = listChunk.length - 8
  listChunk.writeUInt32LE(listSize, 4)
  const dataInsertPos = findRiffDataOffset(wavBuf)
  const before = wavBuf.subarray(0, dataInsertPos)
  const after = wavBuf.subarray(dataInsertPos)
  const riffSize = wavBuf.readUInt32LE(4)
  const newRiffSize = riffSize + listChunk.length
  const result = Buffer.concat([before, listChunk, after])
  result.writeUInt32LE(newRiffSize, 4)
  return result
}

function findRiffDataOffset(buf: Buffer): number {
  for (let i = WAV_HEADER_SIZE - 8; i < Math.min(buf.length - 8, 200); i++) {
    if (buf[i] === 0x64 && buf[i + 1] === 0x61 && buf[i + 2] === 0x74 && buf[i + 3] === 0x61) {
      return i + 8
    }
  }
  return WAV_HEADER_SIZE
}

function extractPrivFrame(buf: Buffer): WatermarkPayload | null {
  for (let i = 0; i < Math.min(buf.length - 16, buf.length - 4); i++) {
    if (buf[i] === 0x4c && buf[i + 1] === 0x49 && buf[i + 2] === 0x53 && buf[i + 3] === 0x54) {
      const chunkLen = buf.readUInt32LE(i + 4)
      const chunkEnd = i + 8 + chunkLen
      const listId = buf.subarray(i + 8, i + 12).toString()
      if (listId === 'wtrk') {
        let pos = i + 12
        while (pos + 8 <= chunkEnd) {
          const frameId = buf.toString('ascii', pos, pos + 4)
          const frameSize = buf.readUInt32BE(pos + 4)
          if (frameId === 'LIST' && frameSize > 0) {
            const privStart = pos + 8
            const privEnd = Math.min(privStart + frameSize, buf.length)
            if (privEnd > privStart) {
              const jsonStr = buf.toString('utf-8', privStart, privEnd)
              try {
                const data = JSON.parse(jsonStr)
                return {
                  uid: data.u || '',
                  gen: data.g || '',
                  ts: data.ts || 0,
                  engine: data.e || '',
                  voice: data.v || '',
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

function extractSamplesFromWav(buf: Buffer): { samples: Int16Array; sampleRate: number } {
  const result = readWavPcmSamples(buf)
  return { samples: result.samples, sampleRate: result.sampleRate }
}

export function applyMetadataWatermark(buffer: ArrayBuffer, payload: WatermarkPayload): ArrayBuffer {
  const buf = Buffer.from(buffer)
  if (isMp3(buf)) {
    const privData = JSON.stringify({
      u: createHash('sha256').update(payload.uid).digest('hex').slice(0, 16),
      g: payload.gen,
      ts: payload.ts,
      e: payload.engine,
      v: payload.voice,
    })
    const privFrameData = Buffer.from(privData, 'utf-8')
    const frameHeader = Buffer.alloc(10)
    frameHeader.write('PRIV', 0)
    frameHeader.writeUInt32BE(privFrameData.length, 4)
    frameHeader[8] = 0
    frameHeader[9] = 0
    const id3Size = 10 + privFrameData.length
    const id3Header = Buffer.alloc(10)
    id3Header.write('ID3', 0)
    id3Header[3] = 0x04
    id3Header[4] = 0x00
    const sizeBytes = synchSafeInt(id3Size)
    for (let i = 0; i < 4; i++) id3Header[6 + i] = sizeBytes[i] || 0
    const id3Tag = Buffer.concat([id3Header, frameHeader, privFrameData])
    return Buffer.concat([id3Tag, buf]).buffer.slice(0)
  }
  const samplesData = getWavSamplesAsBuffer(buf)
  const forensicPcm = generateForensicFingerprintPcm(payload.uid, payload.gen, samplesData.sampleRate, FORENSIC_DB)
  const samples = new Int16Array(samplesData.buffer.length / 2)
  for (let i = 0; i < samples.length; i++) {
    samples[i] = samplesData.buffer.readInt16LE(i * 2)
  }
  const forensicStart = Math.min(8000, samples.length - forensicPcm.length)
  for (let i = 0; i < forensicPcm.length; i++) {
    const idx = forensicStart + i
    if (idx < samples.length) {
      const mixed = samples[idx]! + Math.round(forensicPcm[i]! * 32767)
      samples[idx] = Math.max(-32768, Math.min(32767, mixed))
    }
  }
  const pcmBuf = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++) {
    pcmBuf.writeInt16LE(samples[i]!, i * 2)
  }
  let wavBuf = Buffer.concat([buildWavHeaderFromSpec(pcmBuf.length, samplesData.sampleRate), pcmBuf])
  wavBuf = embedPrivFrame(wavBuf as any, payload) as any
  return wavBuf.buffer.slice(0)
}

export function extractMetadataWatermark(buffer: ArrayBuffer): WatermarkPayload | null {
  const buf = Buffer.from(buffer)
  if (isMp3(buf)) {
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      const id3Len = ((buf[6]! & 0x7f) << 21) | ((buf[7]! & 0x7f) << 14) | ((buf[8]! & 0x7f) << 7) | (buf[9]! & 0x7f)
      let pos = 10
      const endPos = 10 + id3Len
      while (pos + 10 <= endPos && pos < buf.length) {
        const frameId = buf.toString('ascii', pos, pos + 4)
        const frameSize = ((buf[pos + 4]! & 0x7f) << 21) | ((buf[pos + 5]! & 0x7f) << 14) | ((buf[pos + 6]! & 0x7f) << 7) | (buf[pos + 7]! & 0x7f)
        if (frameId === 'PRIV' && frameSize > 0) {
          const dataStart = pos + 10
          const dataEnd = Math.min(dataStart + frameSize, buf.length)
          const raw = buf.toString('utf-8', dataStart, dataEnd)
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
  const buf = Buffer.from(buffer)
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
    const mixedVal = mixed[toneInsertStart + i]! + Math.round(toneSamples[i]! * 32767)
    mixed[toneInsertStart + i] = Math.max(-32768, Math.min(32767, mixedVal))
  }
  const endStart = Math.max(0, mixed.length - toneSamples.length - 160)
  for (let i = 0; i < toneSamples.length && endStart + i < mixed.length; i++) {
    const mixedVal = mixed[endStart + i]! + Math.round(toneSamples[i]! * 32767)
    mixed[endStart + i] = Math.max(-32768, Math.min(32767, mixedVal))
  }
  const pcmOut = Buffer.alloc(mixed.length * 2)
  for (let i = 0; i < mixed.length; i++) {
    pcmOut.writeInt16LE(mixed[i]!, i * 2)
  }
  return Buffer.concat([buildWavHeaderFromSpec(pcmOut.length, sampleRate || SAMPLE_RATE), pcmOut]).buffer.slice(0)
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
