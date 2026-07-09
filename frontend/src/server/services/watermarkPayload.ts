/**
 * WatermarkPayload type — used for forensic metadata tracking.
 * SynthID replaces custom DSP embedding; this type remains for traceability.
 */
export interface WatermarkPayload {
  uid: string;
  gen: string;
  ts: number;
  engine: string;
  voice: string;
  aiGenerated: true;
  regulatoryDisclosure: string;
  modelVersion: string;
  contentId: string;
  clonedVoiceConsentId?: string;
}
