import { requestJson } from '@/shared/api/httpClient';
import { activateTtsEngine } from '@/shared/api/gatewayClient';
import { resolveApiBaseUrl, resolveApiUrl } from '@/shared/api/config';
import { API_ROUTE_FAMILIES } from '@/shared/api/routes';
import { createLogger } from '@/server/observability/logger';

const mediaBackendLogger = createLogger('media-backend');

const DEFAULT_FETCH_TIMEOUT_MS = 15_000;
const resolveStudioApiBaseUrl = (baseUrl?: string): string => (
  resolveApiBaseUrl(baseUrl || API_ROUTE_FAMILIES.studio)
);

const fetchWithTimeout = async (
  url: string,
  options: RequestInit = {},
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<Response> => {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
};

export const fetchTtsEngineStatus = async (
  baseUrl?: string,
  options?: { engine?: string; forceRefresh?: boolean }
): Promise<{ engines: Record<string, unknown> }> => {
  const params = new URLSearchParams();
  params.set('engine', String(options?.engine || 'all').trim() || 'all');
  if (options?.forceRefresh) {
    params.set('force_refresh', '1');
  }
  try {
    const result = await requestJson<{ engines: Record<string, unknown> }>(
      `/tts/engines/status?${params.toString()}`,
      undefined,
      { baseUrl: resolveStudioApiBaseUrl(baseUrl) }
    );
    mediaBackendLogger.info('tts_engine_status_fetched', { engine: options?.engine || 'all' });
    return result;
  } catch (error) {
    mediaBackendLogger.error('tts_engine_status_failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

export const switchTtsEngineRuntime = async (
  baseUrl: string | undefined,
  engine: 'PRIME' | 'VECTOR'
): Promise<{ state: string; detail: string; healthUrl?: string }> => {
  try {
    const response = await activateTtsEngine(engine, { baseUrl: resolveStudioApiBaseUrl(baseUrl) });
    const result = {
      state: String(response?.state || 'starting').trim() || 'starting',
      detail: String(response?.detail || 'Runtime starting in background.').trim() || 'Runtime starting in background.',
      ...(response?.healthUrl ? { healthUrl: String(response.healthUrl).trim() } : {}),
    };
    mediaBackendLogger.info('tts_engine_switched', { engine, state: result.state });
    return result;
  } catch (error) {
    mediaBackendLogger.error('tts_engine_switch_failed', {
      engine,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

export const checkMediaBackendHealth = async (
  baseUrl?: string,
  _options?: { forceRefresh?: boolean }
): Promise<{
  ok: boolean;
  ffmpeg?: { available: boolean };
  whisper?: { loaded: boolean; error: string | null; supportedLanguages: string[] };
}> => {
  try {
    const response = await fetchWithTimeout(
      resolveApiUrl('/health', resolveStudioApiBaseUrl(baseUrl)),
      {
        method: 'GET',
        cache: 'no-store',
        headers: { 'ngrok-skip-browser-warning': 'true' },
      },
      DEFAULT_FETCH_TIMEOUT_MS,
    );

    const payload = await response.json().catch(() => ({})) as Record<string, any>;
    if (!response.ok) {
      const detail = String(payload?.detail || payload?.error || response.statusText || 'Backend health check failed.').trim();
      mediaBackendLogger.warn('backend_health_check_failed', { status: response.status, detail });
      throw new Error(detail || 'Backend health check failed.');
    }

    const result = {
      ok: Boolean(payload?.ok ?? true),
      ffmpeg: {
        available: Boolean(payload?.ffmpeg?.available ?? true),
      },
      whisper: {
        loaded: Boolean(payload?.whisper?.loaded),
        error: payload?.whisper?.error ? String(payload.whisper.error) : null,
        supportedLanguages: Array.isArray(payload?.whisper?.supportedLanguages)
          ? payload.whisper.supportedLanguages.map((entry: unknown) => String(entry || '').trim()).filter(Boolean)
          : [],
      },
    };
    mediaBackendLogger.info('backend_healthy', result);
    return result;
  } catch (error) {
    mediaBackendLogger.error('backend_health_check_error', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};
