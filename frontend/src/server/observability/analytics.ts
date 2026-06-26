/**
 * Analytics Engine client for V-Flow AI.
 *
 * Wraps Cloudflare Analytics Engine (analytics_engine binding) with typed
 * methods for tracking key business and operational metrics.
 *
 * All methods gracefully handle a missing binding (null/undefined) so the
 * app never crashes in dev or when the binding isn't configured.
 */

export interface AnalyticsBinding {
  writeDataPoint(point: {
    blobs?: string[];
    doubles?: number[];
    indexes?: string[];
  }): void;
}

export interface AnalyticsClient {
  trackTtsJob(
    jobId: string,
    engine: string,
    status: "completed" | "failed",
    durationMs: number,
    charCount: number,
    cost: number,
  ): void;
  trackQueueMetrics(queueDepth: number, processingTimeMs: number): void;
  trackRateLimit(limiterName: string, action: "blocked" | "passed", userId: string): void;
  trackVertexFailover(region: string, error: string): void;
}

/**
 * Create an Analytics Engine client from the binding.
 * Returns a no-op proxy when the binding is not available.
 */
export function createAnalytics(
  analytics: AnalyticsBinding | null | undefined,
): AnalyticsClient {
  const enabled = !!analytics;

  return {
    trackTtsJob(
      jobId: string,
      engine: string,
      status: "completed" | "failed",
      durationMs: number,
      charCount: number,
      cost: number,
    ): void {
      if (!enabled || !analytics) return;
      try {
        analytics.writeDataPoint({
          blobs: [jobId, engine, status],
          doubles: [durationMs, charCount, cost],
          indexes: ["tts_job"],
        });
      } catch {
        // Analytics write failures are non-critical
      }
    },

    trackQueueMetrics(queueDepth: number, processingTimeMs: number): void {
      if (!enabled || !analytics) return;
      try {
        analytics.writeDataPoint({
          blobs: ["queue_metrics"],
          doubles: [queueDepth, processingTimeMs],
          indexes: ["queue"],
        });
      } catch {
        // Analytics write failures are non-critical
      }
    },

    trackRateLimit(
      limiterName: string,
      action: "blocked" | "passed",
      userId: string,
    ): void {
      if (!enabled || !analytics) return;
      try {
        analytics.writeDataPoint({
          blobs: [limiterName, action, userId],
          doubles: [],
          indexes: ["rate_limit"],
        });
      } catch {
        // Analytics write failures are non-critical
      }
    },

    trackVertexFailover(region: string, error: string): void {
      if (!enabled || !analytics) return;
      try {
        analytics.writeDataPoint({
          blobs: [region, error],
          doubles: [],
          indexes: ["vertex_failover"],
        });
      } catch {
        // Analytics write failures are non-critical
      }
    },
  };
}
