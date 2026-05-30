import React, { useState, useEffect } from 'react';
import { Activity, Cpu } from 'lucide-react';
import { TelemetrySparkline } from '@/components/ui/TelemetrySparkline';
import { readBooleanEnv } from './studioUtils';

const ENABLE_RESOURCE_MONITOR = readBooleanEnv(
  typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_ENABLE_RESOURCE_MONITOR : undefined,
  typeof process !== 'undefined' ? process.env.NODE_ENV !== 'production' : false
);
const ENABLE_RESOURCE_MONITOR_LONGTASK = readBooleanEnv(
  typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_ENABLE_RESOURCE_MONITOR_LONGTASK : undefined,
  false
);

export const ResourceMonitor = ({ isWorking, hidden = false }: { isWorking: boolean; hidden?: boolean }) => {
  const [stats, setStats] = useState({
    cpu: 0,
    ram: 0,
    cpuHistory: Array(20).fill(4) as number[],
    ramHistory: Array(20).fill(0) as number[],
  });

  useEffect(() => {
    if (hidden) return undefined;

    let intervalId: number | null = null;
    let longTaskDurationSinceTick = 0;
    let previousTickAt = performance.now();
    let previousRamUsageMb = 0;
    let longTaskObserver: PerformanceObserver | null = null;

    if (
      ENABLE_RESOURCE_MONITOR_LONGTASK
      && typeof window !== 'undefined'
      && typeof PerformanceObserver !== 'undefined'
    ) {
      try {
        longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longTaskDurationSinceTick += Math.max(0, Number(entry.duration) || 0);
          }
        });
        longTaskObserver.observe({ type: 'longtask', buffered: true } as PerformanceObserverInit);
      } catch {
        longTaskObserver = null;
      }
    }

    const runTick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const now = performance.now();
      const expectedCadenceMs = isWorking ? 2500 : 8000;
      const elapsedMs = Math.max(1, now - previousTickAt);
      const eventLoopLagMs = Math.max(0, elapsedMs - expectedCadenceMs);

      const perfWithMemory = performance as Performance & {
        memory?: { usedJSHeapSize?: number };
      };
      const heapBytes = Number(perfWithMemory.memory?.usedJSHeapSize || 0);
      const ramUsage = heapBytes > 0 ? Math.round(heapBytes / 1024 / 1024) : 0;
      const heapDeltaMb = previousRamUsageMb > 0 ? Math.max(0, ramUsage - previousRamUsageMb) : 0;
      if (ramUsage > 0) {
        previousRamUsageMb = ramUsage;
      }

      const longTaskRatio = Math.min(1, longTaskDurationSinceTick / elapsedMs);
      const lagRatio = Math.min(1, eventLoopLagMs / Math.max(24, expectedCadenceMs * 0.4));
      const heapTrendRatio = Math.min(1, heapDeltaMb / 24);
      const workloadBias = isWorking ? 0.16 : 0.03;
      const cpuSignalPct = (
        (longTaskRatio * 0.52)
        + (lagRatio * 0.30)
        + (heapTrendRatio * 0.18)
        + workloadBias
      ) * 100;
      longTaskDurationSinceTick = 0;
      previousTickAt = now;

      setStats((previous) => {
        const smoothedCpu = Math.max(1, Math.min(100, Math.round((previous.cpu * 0.62) + (cpuSignalPct * 0.38))));
        return {
          ...previous,
          ram: ramUsage,
          cpu: smoothedCpu,
          cpuHistory: [...previous.cpuHistory.slice(-19), smoothedCpu],
          ramHistory: [...previous.ramHistory.slice(-19), ramUsage],
        };
      });
    };

    const startPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      previousTickAt = performance.now();
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const cadenceMs = isWorking ? 2500 : 8000;
      intervalId = window.setInterval(runTick, cadenceMs);
      runTick();
    };

    const onVisibilityChange = () => {
      startPolling();
    };

    startPolling();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      longTaskObserver?.disconnect();
    };
  }, [hidden, isWorking]);

  if (hidden) return null;

  return (
    <div className="pointer-events-none fixed bottom-3 left-[calc(16rem+0.75rem)] z-40 hidden select-none xl:flex items-center gap-2 rounded-full border border-slate-300/70 bg-slate-950/82 px-2.5 py-1.5 text-[9px] font-mono text-slate-200 shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-1.5" title="Browser CPU signal (long tasks, event-loop lag, and heap trend)">
            <Activity size={10} className={isWorking ? 'text-amber-400 animate-pulse' : 'text-slate-400'} />
            <span>CPU {stats.cpu}%</span>
            <TelemetrySparkline
              values={stats.cpuHistory}
              compact
              colorClassName={isWorking ? 'text-amber-300' : 'text-slate-400'}
              glow={isWorking}
              title="Browser CPU pressure trend"
            />
        </div>
        <div className="h-2.5 w-px bg-slate-600"></div>
        <div className="flex items-center gap-1.5" title="JS heap usage">
            <Cpu size={10} className="text-slate-400" />
            <span>RAM {stats.ram > 0 ? `${stats.ram}M` : '--'}</span>
            <TelemetrySparkline
              values={stats.ramHistory}
              compact
              colorClassName="text-cyan-300"
              title="RAM trend"
            />
        </div>
    </div>
  );
};