export interface UserProfileRow {
  uid: string;
  email: string;
  display_name: string | null;
  photo_url: string | null;
  is_admin: number;
  role: string;
  status: string;
  plan: string;
  version: number;
  kyc_status: string;
  tts_rpm: number;
  monthly_text_limit: number;
  ui_theme: string | null;
  show_scrollbars: number;
  intro_offer_claimed: number;
  created_at: string;
  updated_at: string;
}

export interface WalletRow {
  uid: string;
  vff_balance: number;
  paid_vf_balance: number;
  vc_free_balance: number;
  vc_paid_balance: number;
  monthly_free_remaining: number;
  updated_at: number;
  created_at: number;
}

export interface VoiceRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  gender: string | null;
  accent: string | null;
  audio_sample_url: string | null;
  is_cloned: number;
  engine: string | null;
  provider: string | null;
  metadata_json: string | null;
  created_at: number;
  updated_at: number;
}

export interface GenerationRow {
  id: string;
  user_id: string;
  type: string;
  input: string | null;
  voice_id: string | null;
  output_url: string | null;
  status: string | null;
  error: string | null;
  char_count: number | null;
  vf_used: number | null;
  settings_json: string | null;
  created_at: number;
  completed_at: number | null;
}

export interface TransactionRow {
  id: string;
  user_id: string | null;
  type: string;
  amount: number;
  status: string;
  timestamp: string;
  metadata: string | null;
  created_at: number;
}

export interface BillingOperationRow {
  id: string;
  uid: string | null;
  type: string;
  status: string;
  amount: number | null;
  description: string | null;
  payload_json: string;
  created_at: number;
  updated_at: number;
}
