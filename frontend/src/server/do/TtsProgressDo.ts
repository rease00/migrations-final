import { DurableObject } from 'cloudflare:workers';

interface WebSocketSession {
  ws: WebSocket;
  jobId: string;
  userId: string;
  connectedAt: number;
  lastPingAt: number;
}

/**
 * TTS Progress Durable Object
 *
 * Provides real-time progress updates for TTS jobs via WebSocket.
 * Each DO instance is scoped to a single userId — all jobs for that
 * user broadcast through the same DO.
 *
 * Key design decisions:
 *   - Turso remains the source of truth for job state (DO is ephemeral)
 *   - DO lives only as long as active WebSocket connections exist
 *   - Max 5 concurrent sessions per DO (prevent resource exhaustion)
 *   - Non-blocking: if DO is unavailable, the app still works (Turso fallback)
 */
export class TtsProgressDo extends DurableObject<Record<string, unknown>> {
  private sessions: Map<string, WebSocketSession> = new Map();

  constructor(ctx: DurableObjectState, env: Record<string, unknown>) {
    super(ctx, env);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // WebSocket upgrade
    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocket(request);
    }

    // REST: Update job progress
    if (url.pathname.endsWith('/progress') && request.method === 'POST') {
      return this.handleProgressUpdate(request);
    }

    // HTTP: Health check
    if (url.pathname.endsWith('/health') || url.pathname === '/' || url.pathname === '') {
      return new Response(JSON.stringify({
        ok: true,
        sessions: this.sessions.size,
        type: 'tts-progress-do',
      }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('Not found', { status: 404 });
  }

  private async handleWebSocket(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId');
    const jobId = url.searchParams.get('jobId');

    if (!userId || !jobId) {
      return new Response('Missing userId or jobId', { status: 400 });
    }

    // Rate limit: max 5 concurrent sessions per DO
    if (this.sessions.size >= 5) {
      return new Response('Too many sessions', { status: 429 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.sessions.set(jobId, {
      ws: server,
      jobId,
      userId,
      connectedAt: Date.now(),
      lastPingAt: Date.now(),
    });

    server.accept();

    server.addEventListener('close', () => {
      this.sessions.delete(jobId);
    });

    server.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        if (msg.type === 'ping') {
          const session = this.sessions.get(jobId);
          if (session) session.lastPingAt = Date.now();
          server.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed JSON messages
      }
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleProgressUpdate(request: Request): Promise<Response> {
    try {
      const data = (await request.json()) as {
        jobId: string;
        status: string;
        progress: number;
        data?: Record<string, unknown>;
      };

      const session = this.sessions.get(data.jobId);

      if (session) {
        session.ws.send(
          JSON.stringify({
            type: 'progress',
            jobId: data.jobId,
            status: data.status,
            progress: data.progress,
            data: data.data,
            timestamp: Date.now(),
          }),
        );
      }

      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return new Response(JSON.stringify({ error: message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }
}
