import { useRef, useCallback, useEffect, useState } from 'react';

export interface TtsProgress {
  jobId: string;
  status: string;
  progress: number;
  data?: Record<string, unknown>;
}

interface UseTtsWebSocketOptions {
  userId: string;
  jobId: string;
  onProgress?: (progress: TtsProgress) => void;
  onError?: (error: Event) => void;
  enabled?: boolean;
}

interface UseTtsWebSocketReturn {
  connected: boolean;
  lastProgress: TtsProgress | null;
}

/**
 * React hook for real-time TTS progress via WebSocket (Durable Object).
 *
 * Connects to `/api/v2/tts/v2/ws` and receives progress updates while
 * a TTS job is being processed. Automatically reconnects on disconnect.
 *
 * @example
 * ```tsx
 * const { connected, lastProgress } = useTtsWebSocket({
 *   userId: user.uid,
 *   jobId: currentJobId,
 *   enabled: !!currentJobId,
 *   onProgress: (p) => console.log(`${p.status}: ${p.progress}%`),
 * });
 * ```
 */
export function useTtsWebSocket({
  userId,
  jobId,
  onProgress,
  onError,
  enabled = true,
}: UseTtsWebSocketOptions): UseTtsWebSocketReturn {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastProgress, setLastProgress] = useState<TtsProgress | null>(null);

  const connect = useCallback(() => {
    if (!enabled || !userId || !jobId) return;

    // Clean up any existing connection
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // Build WebSocket URL from current origin
    const baseUrl =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:3100';
    const wsUrl =
      baseUrl.replace(/^http/, 'ws') +
      `/api/v2/tts/v2/ws?userId=${encodeURIComponent(userId)}&jobId=${encodeURIComponent(jobId)}`;

    try {
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as Record<string, unknown>;
          if (data.type === 'progress') {
            const progress: TtsProgress = {
              jobId: String(data.jobId ?? ''),
              status: String(data.status ?? ''),
              progress: Number(data.progress ?? 0),
              data: data.data as Record<string, unknown> | undefined,
            };
            setLastProgress(progress);
            onProgress?.(progress);
          } else if (data.type === 'pong') {
            // Keepalive received — no action needed
          }
        } catch {
          // Ignore malformed JSON
        }
      };

      ws.onerror = (error) => {
        onError?.(error);
      };

      ws.onclose = () => {
        setConnected(false);
        // Auto-reconnect after 3s
        reconnectTimerRef.current = setTimeout(() => connect(), 3000);
      };

      wsRef.current = ws;

      // Ping every 30s to keep the connection alive
      pingIntervalRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 30000);
    } catch (err) {
      console.error('[TTS WebSocket] Connection failed:', err);
      // Fallback: retry after 3s
      reconnectTimerRef.current = setTimeout(() => connect(), 3000);
    }
  }, [userId, jobId, enabled, onProgress, onError]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return { connected, lastProgress };
}
