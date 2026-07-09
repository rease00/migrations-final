# Dubbing Feature — Frontend Integration Design

> **Status:** Complete Design Document  
> **Date:** 2026-07-09  
> **Version:** 1.0  
> **Depends on:** `docs/dubbing-backend-architecture.md`, existing Studio v2 architecture

---

## Table of Contents

1. [Component Hierarchy](#1-component-hierarchy)
2. [File Manifest](#2-file-manifest)
3. [Route Registration](#3-route-registration)
4. [Sidebar Integration](#4-sidebar-integration)
5. [State Management](#5-state-management)
6. [Component Specifications](#6-component-specifications)
7. [WebSocket Real-Time Layer](#7-websocket-real-time-layer)
8. [Consumption Meter](#8-consumption-meter)
9. [Language Selector Design](#9-language-selector-design)
10. [File Upload Flow](#10-file-upload-flow)
11. [Preview Player](#11-preview-player)
12. [Download Manager](#12-download-manager)
13. [Job History](#13-job-history)
14. [Error Handling & Recovery](#14-error-handling--recovery)
15. [Accessibility](#15-accessibility)
16. [Integration Points](#16-integration-points)
17. [Mermaid Diagrams](#17-mermaid-diagrams)

---

## 1. Component Hierarchy

```mermaid
graph TD
    subgraph "Workspace Shell (existing)"
        WS[WorkspaceScreen]
        WR[WorkspaceRouteEntryScreen]
        MA[MainApp]
    end

    subgraph "Dubbing Feature"
        DR[DubbingRouteScreen]
        DS[DubbingShell]
        subgraph "Left Panel (50%)"
            UP[FileUploadZone]
            SLS[SourceLanguageSelector]
            TLS[TargetLanguageSelector]
            VPS[VoicePickerSelect]
            OPTS[DubbingOptions]
        end
        subgraph "Right Panel (50%)"
            CM[ConsumptionMeter]
            PB[ProgressBoard]
            PP[PreviewPlayer]
            DJ[DubbingJobCard]
        end
        subgraph "Bottom Panel"
            JH[JobHistoryDrawer]
            DM[DownloadManager]
        end
    end

    subgraph "Shared Components"
        LP[LanguagePopover]
        VP[VoiceSelectPopover]
        WSCK[WebSocketClient]
        DZ[DragDropZone]
    end

    WS --> WR --> MA
    MA --> DR
    DR --> DS
    DS --> UP
    DS --> SLS
    DS --> TLS
    DS --> VPS
    DS --> OPTS
    DS --> CM
    DS --> PB
    DS --> PP
    DS --> DJ
    DS --> JH
    DS --> DM
    UP --> DZ
    SLS --> LP
    TLS --> LP
    VPS --> VP
    PB --> WSCK
```

### Component Tree (React)

```
DubbingShell
├── MobileHeader (responsive: mobile only)
├── MainContent (flex row, split-pane)
│   ├── LeftPanel (config + upload)
│   │   ├── FileUploadZone (drag-drop + click)
│   │   │   ├── UploadPreview (thumbnail + metadata)
│   │   │   └── FileTypeInfo (audio/video indicator)
│   │   ├── LanguageConfig
│   │   │   ├── SourceLanguageSelector (auto-detect + manual)
│   │   │   ├── SwapButton (animated swap source↔target)
│   │   │   └── TargetLanguageSelector (70+ languages, searchable)
│   │   ├── VoicePickerSelect (target voice, optional)
│   │   │   └── VoiceOption (inline, with preview play)
│   │   ├── DubbingOptions (engine, preserve tone, etc.)
│   │   └── ActionButton (Start Dubbing / Start Preview)
│   └── RightPanel (status + results)
│       ├── ConsumptionMeter (VF/sec real-time)
│       │   ├── AudioUsageBar (audio VF usage)
│       │   └── VideoUsageBar (video VF usage, Pro badge)
│       ├── ProgressBoard (multi-stage progress)
│       │   ├── StageTimeline (10-stage visual)
│       │   └── SegmentProgress (current segment indicator)
│       ├── PreviewPlayer (original + dubbed comparison)
│       │   ├── AudioTrackDual (side-by-side waveforms)
│       │   ├── TimeSyncSlider (scrub between original/dubbed)
│       │   └── PlaybackControls (play/pause/skip)
│       └── DubbingJobCard (summary card)
│           ├── JobMeta (languages, engine, duration)
│           ├── CostBadge (VF cost)
│           └── StatusBadge (queued/processing/done)
├── BottomPanel (collapsible)
│   ├── JobHistoryDrawer
│   │   ├── JobHistoryList (paginated, filterable)
│   │   └── JobHistoryItem (row with actions)
│   └── DownloadManager
│       ├── DownloadQueue (active downloads)
│       └── DownloadItem (progress + cancel)
└── MobileNav (bottom bar, mobile only)
```

---

## 2. File Manifest

### 2.1 New Feature Module Files

| File Path | Purpose |
|-----------|---------|
| **Feature Definition** | |
| `src/features/dubbing/index.ts` | Public barrel export |
| **State Management** | |
| `src/features/dubbing/stores/useDubbingStore.ts` | Primary Zustand store — job state, config, UI |
| `src/features/dubbing/stores/useDubbingQuotaStore.ts` | Quota + VF balance (separate for perf) |
| `src/features/dubbing/stores/useDubbingWsStore.ts` | WebSocket connection + events |
| **Hooks** | |
| `src/features/dubbing/hooks/useDubbingUpload.ts` | File upload logic (multipart + URL) |
| `src/features/dubbing/hooks/useDubbingJob.ts` | Create/poll/cancel dubbing jobs |
| `src/features/dubbing/hooks/useDubbingProgress.ts` | WebSocket + polling progress tracker |
| `src/features/dubbing/hooks/useDubbingDownload.ts` | Download with progress tracking |
| `src/features/dubbing/hooks/useDubbingPreview.ts` | 30s preview generation + playback |
| `src/features/dubbing/hooks/useDubbingLanguage.ts` | Language selection + auto-detect |
| `src/features/dubbing/hooks/useDubbingConsumption.ts` | Real-time VF consumption calculator |
| `src/features/dubbing/hooks/useDubbingKeyboard.ts` | Keyboard shortcuts |
| **Components** | |
| `src/features/dubbing/ui/DubbingShell.tsx` | Main layout — split pane shell |
| `src/features/dubbing/ui/MobileHeader.tsx` | Mobile responsive header |
| `src/features/dubbing/ui/DubbingMobileNav.tsx` | Mobile bottom navigation |
| `src/features/dubbing/ui/FileUploadZone.tsx` | Drag-drop + file picker |
| `src/features/dubbing/ui/UploadPreview.tsx` | File preview (thumbnail, duration, type) |
| `src/features/dubbing/ui/SourceLanguageSelector.tsx` | Source language (auto-detect + manual) |
| `src/features/dubbing/ui/TargetLanguageSelector.tsx` | Target language (70+ searchable) |
| `src/features/dubbing/ui/SwapLanguagesButton.tsx` | Animated swap button |
| `src/features/dubbing/ui/LanguagePopover.tsx` | Shared language picker popover |
| `src/features/dubbing/ui/VoicePickerSelect.tsx` | Target voice selector |
| `src/features/dubbing/ui/DubbingOptions.tsx` | Engine, tone, advanced options |
| `src/features/dubbing/ui/StartDubbingButton.tsx` | Primary action button |
| `src/features/dubbing/ui/ConsumptionMeter.tsx` | VF consumption display |
| `src/features/dubbing/ui/ProgressBoard.tsx` | Multi-stage progress tracker |
| `src/features/dubbing/ui/StageTimeline.tsx` | Visual stage timeline |
| `src/features/dubbing/ui/PreviewPlayer.tsx` | Dual-track preview player |
| `src/features/dubbing/ui/AudioTrackDual.tsx` | Side-by-side waveform display |
| `src/features/dubbing/ui/DubbingJobCard.tsx` | Job summary card |
| `src/features/dubbing/ui/JobHistoryDrawer.tsx` | Collapsible job history |
| `src/features/dubbing/ui/JobHistoryItem.tsx` | Individual job row |
| `src/features/dubbing/ui/DownloadManager.tsx` | Download queue overlay |
| `src/features/dubbing/ui/DownloadItem.tsx` | Download progress row |
| `src/features/dubbing/ui/DubbingEmptyState.tsx` | Empty state illustration |
| `src/features/dubbing/ui/QuotaUpgradeBanner.tsx` | Upgrade prompt for locked features |
| **API Client** | |
| `src/features/dubbing/api/dubbingClient.ts` | HTTP client for all dubbing endpoints |
| `src/features/dubbing/api/dubbingWebSocket.ts` | WebSocket client for progress DO |

### 2.2 Route File

| File Path | Purpose |
|-----------|---------|
| `app/routes/workspace-dubbing.tsx` | Route entry (same pattern as workspace-studio.tsx) |

### 2.3 Modified Files

| File Path | Changes |
|-----------|---------|
| `app/routes.ts` | Add `route("dubbing", "routes/workspace-dubbing.tsx", { id: "app-workspace-dubbing" })` |
| `src/features/workspace/model/tabs.tsx` | Add `DUBBING = 'DUBBING'` to enum + nav config |
| `src/features/workspace/ui/SidebarRail.tsx` | Add dubbing tab to rail items |
| `src/features/studio/v2/StudioLeftRail.tsx` | Add dubbing tab to rail items |
| `src/features/workspace/stores/useUiStore.ts` | No changes needed — Tab enum auto-extends |
| `src/app/workspace/WorkspaceScreen.tsx` | Add `/app/dubbing` auth gate content |
| `src/app/workspace/mainAppHelpers.ts` | Add `resolveWorkspaceTabFromPathname` mapping |

---

## 3. Route Registration

### 3.1 Route Definition

Add to `app/routes.ts` inside the `app-auth-guard` layout:

```typescript
// Inside the app-auth-guard children array, after "runs":
route("dubbing", "routes/workspace-dubbing.tsx", { id: "app-workspace-dubbing" }),
```

### 3.2 Route Component

```typescript
// app/routes/workspace-dubbing.tsx
import React from "react";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-dubbing";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Dubbing | V-Flow AI" },
    { name: "description", content: "AI-powered dubbing for audio and video content." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Dubbing…" />;
}

export default function WorkspaceDubbingRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Dubbing…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Dubbing workspace"
        loadingLabel="Opening Dubbing"
        loadingDescription="Preparing your dubbing workspace with language tools and processing pipeline."
        signInTitle="Sign in to open Dubbing"
        signInDescription="Access AI dubbing for audio and video content in 70+ languages."
        loadingBadges={[
          { label: "Languages", value: "70+" },
          { label: "Pipeline", value: "Ready" },
          { label: "Engines", value: "Synced" },
        ]}
      />
    </React.Suspense>
  );
}
```

---

## 4. Sidebar Integration

### 4.1 Workspace Tab Enum Update

```typescript
// src/features/workspace/model/tabs.tsx
export enum WorkspaceTab {
  STUDIO = 'STUDIO',
  VOICE_CLONING = 'VOICE_CLONING',
  DUBBING = 'DUBBING',       // ← NEW
  ADMIN = 'ADMIN',
  PROFILE = 'PROFILE',
}
```

### 4.2 Tab Config Update

```typescript
// Inside getWorkspaceTabs():
{
  id: WorkspaceTab.DUBBING,
  icon: <Languages size={18} />,   // or <Subtitles /> from lucide-react
  label: 'Dub',
  displayLabel: 'Dubbing',
  section: 'create',
  route: '/app/dubbing',
},
```

### 4.3 SidebarRail Update

Add to the rail items array in `SidebarRail.tsx`:

```typescript
{ id: Tab.DUBBING, icon: Languages, label: "Dub", route: "/app/dubbing" },
```

### 4.4 WorkspaceScreen Auth Gate

Add dubbing-specific auth gate text in `WorkspaceScreen.tsx`:

```typescript
if (safePath.startsWith('/app/dubbing')) {
  return {
    eyebrow: 'Dubbing workspace',
    title: 'Sign in to open Dubbing',
    description: 'Access AI-powered dubbing for audio and video in 70+ languages.',
  };
}
```

---

## 5. State Management

### 5.1 Primary Store — `useDubbingStore.ts`

```typescript
/**
 * useDubbingStore — Central state for dubbing feature.
 *
 * Responsibilities:
 * - Current job configuration (source/target lang, voice, engine)
 * - Active job tracking (id, status, progress, segments)
 * - File upload state (file, progress, error)
 * - UI state (active panel, modals, selected job)
 *
 * Does NOT handle:
 * - WebSocket connection (useDubbingWsStore)
 * - Quota/balance (useDubbingQuotaStore)
 * - Optimistic UI for job list (managed by hooks)
 */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type {
  DubbingInputType,
  DubbingStatus,
  DubbingStage,
  DubbingSegment,
  DubbingJob,
} from '@/shared/dubbing/types';

// ── Types ──────────────────────────────────────────────────────────────────

export type DubbingPanel = 'upload' | 'config' | 'processing' | 'results';

export interface DubbingFileState {
  file: File | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  inputType: DubbingInputType | null;
  durationSec: number;
  uploadProgress: number;       // 0-100
  uploadError: string | null;
  sourcePreviewUrl: string | null;  // Object URL for preview
}

export interface DubbingConfig {
  sourceLang: string;            // 'auto' or ISO code
  targetLang: string;            // ISO code (required)
  voiceId: string | null;        // Optional voice override
  engine: 'VECTOR' | 'PRIME' | 'NOVA';
  preserveTone: boolean;
}

export interface DubbingActiveJob {
  id: string;
  status: DubbingStatus;
  progressPct: number;
  currentStage: DubbingStage;
  segmentIndex: number;
  segmentTotal: number;
  estimatedCostVf: number;
  estimatedDurationMs: number;
  createdAt: number;
}

export interface DubbingCompletedResult {
  jobId: string;
  downloadUrl: string | null;
  outputMimeType: string | null;
  outputDurationMs: number;
  outputSizeBytes: number;
  vfTokensUsed: number;
  completedAt: number;
}

export interface DubbingUiState {
  activePanel: DubbingPanel;
  selectedJobId: string | null;
  isHistoryDrawerOpen: boolean;
  isDownloadManagerOpen: boolean;
  isLanguagePopoverOpen: 'source' | 'target' | null;
  isMobileMenuOpen: boolean;
}

export interface DubbingState {
  // File
  file: DubbingFileState;
  // Config
  config: DubbingConfig;
  // Active job
  activeJob: DubbingActiveJob | null;
  // Completed result
  result: DubbingCompletedResult | null;
  // Job list (for history)
  jobs: DubbingJob[];
  jobsTotal: number;
  jobsPage: number;
  jobsLoading: boolean;
  // UI
  ui: DubbingUiState;
}

export interface DubbingActions {
  // File actions
  setFile: (file: File | null) => void;
  setUploadProgress: (progress: number) => void;
  setUploadError: (error: string | null) => void;
  setDuration: (sec: number) => void;
  clearFile: () => void;

  // Config actions
  setSourceLang: (lang: string) => void;
  setTargetLang: (lang: string) => void;
  swapLanguages: () => void;
  setVoiceId: (id: string | null) => void;
  setEngine: (engine: DubbingConfig['engine']) => void;
  setPreserveTone: (on: boolean) => void;

  // Job actions
  setActiveJob: (job: DubbingActiveJob | null) => void;
  updateJobProgress: (pct: number, stage: DubbingStage, segIdx?: number) => void;
  completeJob: (result: DubbingCompletedResult) => void;
  failJob: (error: string) => void;
  cancelJob: () => void;

  // Job list actions
  setJobs: (jobs: DubbingJob[], total: number) => void;
  setJobsPage: (page: number) => void;
  setJobsLoading: (loading: boolean) => void;

  // UI actions
  setActivePanel: (panel: DubbingPanel) => void;
  selectJob: (jobId: string | null) => void;
  toggleHistoryDrawer: () => void;
  toggleDownloadManager: () => void;
  setLanguagePopover: (popover: 'source' | 'target' | null) => void;
  setIsMobileMenuOpen: (open: boolean) => void;

  // Composite actions
  startDubbing: () => void;
  reset: () => void;
  resetConfig: () => void;
}

// ── Initial State ──────────────────────────────────────────────────────────

const INITIAL_FILE: DubbingFileState = {
  file: null,
  fileName: '',
  fileSize: 0,
  mimeType: '',
  inputType: null,
  durationSec: 0,
  uploadProgress: 0,
  uploadError: null,
  sourcePreviewUrl: null,
};

const INITIAL_CONFIG: DubbingConfig = {
  sourceLang: 'auto',
  targetLang: '',
  voiceId: null,
  engine: 'VECTOR',
  preserveTone: true,
};

const INITIAL_UI: DubbingUiState = {
  activePanel: 'upload',
  selectedJobId: null,
  isHistoryDrawerOpen: false,
  isDownloadManagerOpen: false,
  isLanguagePopoverOpen: null,
  isMobileMenuOpen: false,
};

// ── Store ──────────────────────────────────────────────────────────────────

export const useDubbingStore = create<DubbingState & DubbingActions>()(
  devtools(
    (set, get) => ({
      ...INITIAL_STATE,

      // File
      setFile: (file) =>
        set({
          file: file
            ? {
                file,
                fileName: file.name,
                fileSize: file.size,
                mimeType: file.type,
                inputType: file.type.startsWith('video/') ? 'video' : 'audio',
                durationSec: 0,
                uploadProgress: 0,
                uploadError: null,
                sourcePreviewUrl: URL.createObjectURL(file),
              }
            : INITIAL_FILE,
        }),

      setUploadProgress: (progress) =>
        set((s) => ({ file: { ...s.file, uploadProgress: progress } })),

      setUploadError: (error) =>
        set((s) => ({ file: { ...s.file, uploadError: error } })),

      setDuration: (sec) =>
        set((s) => ({ file: { ...s.file, durationSec: sec } })),

      clearFile: () => {
        const prev = get().file;
        if (prev.sourcePreviewUrl) URL.revokeObjectURL(prev.sourcePreviewUrl);
        set({ file: INITIAL_FILE });
      },

      // Config
      setSourceLang: (lang) =>
        set((s) => ({ config: { ...s.config, sourceLang: lang } })),

      setTargetLang: (lang) =>
        set((s) => ({ config: { ...s.config, targetLang: lang } })),

      swapLanguages: () =>
        set((s) => ({
          config: {
            ...s.config,
            sourceLang: s.config.targetLang || 'auto',
            targetLang: s.config.sourceLang === 'auto' ? '' : s.config.sourceLang,
          },
        })),

      setVoiceId: (id) =>
        set((s) => ({ config: { ...s.config, voiceId: id } })),

      setEngine: (engine) =>
        set((s) => ({ config: { ...s.config, engine } })),

      setPreserveTone: (on) =>
        set((s) => ({ config: { ...s.config, preserveTone: on } })),

      // Job
      setActiveJob: (job) => set({ activeJob: job }),

      updateJobProgress: (pct, stage, segIdx) =>
        set((s) => {
          if (!s.activeJob) return {};
          return {
            activeJob: {
              ...s.activeJob,
              progressPct: pct,
              currentStage: stage,
              segmentIndex: segIdx ?? s.activeJob.segmentIndex,
            },
          };
        }),

      completeJob: (result) =>
        set({ activeJob: null, result, ui: { ...get().ui, activePanel: 'results' } }),

      failJob: (error) =>
        set((s) => ({
          activeJob: s.activeJob
            ? { ...s.activeJob, status: 'failed' as DubbingStatus }
            : null,
        })),

      cancelJob: () => set({ activeJob: null }),

      // Job list
      setJobs: (jobs, total) => set({ jobs, jobsTotal: total, jobsLoading: false }),
      setJobsPage: (page) => set({ jobsPage: page }),
      setJobsLoading: (loading) => set({ jobsLoading: loading }),

      // UI
      setActivePanel: (panel) => set((s) => ({ ui: { ...s.ui, activePanel: panel } })),
      selectJob: (jobId) => set((s) => ({ ui: { ...s.ui, selectedJobId: jobId } })),
      toggleHistoryDrawer: () =>
        set((s) => ({ ui: { ...s.ui, isHistoryDrawerOpen: !s.ui.isHistoryDrawerOpen } })),
      toggleDownloadManager: () =>
        set((s) => ({ ui: { ...s.ui, isDownloadManagerOpen: !s.ui.isDownloadManagerOpen } })),
      setLanguagePopover: (p) =>
        set((s) => ({ ui: { ...s.ui, isLanguagePopoverOpen: p } })),
      setIsMobileMenuOpen: (open) =>
        set((s) => ({ ui: { ...s.ui, isMobileMenuOpen: open } })),

      // Composites
      startDubbing: () => {
        set((s) => ({
          ui: { ...s.ui, activePanel: 'processing' },
          result: null,
        }));
      },

      reset: () => {
        const prev = get().file;
        if (prev.sourcePreviewUrl) URL.revokeObjectURL(prev.sourcePreviewUrl);
        set({
          file: INITIAL_FILE,
          config: INITIAL_CONFIG,
          activeJob: null,
          result: null,
          ui: INITIAL_UI,
        });
      },

      resetConfig: () => set({ config: INITIAL_CONFIG }),
    }),
    { name: 'dubbing-store' },
  ),
);
```

### 5.2 Quota Store — `useDubbingQuotaStore.ts`

```typescript
/**
 * useDubbingQuotaStore — Lightweight store for dubbing quota + VF balance.
 *
 * Separate from main store to allow ConsumptionMeter to subscribe
 * without re-rendering the entire dubbing shell on every balance tick.
 */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { DubbingQuota } from '@/shared/dubbing/types';

export interface DubbingQuotaState {
  quota: DubbingQuota | null;
  loading: boolean;
  lastFetchedAt: number | null;
}

export interface DubbingQuotaActions {
  setQuota: (quota: DubbingQuota) => void;
  setLoading: (loading: boolean) => void;
  deductVf: (amount: number) => void;
  refreshQuota: () => Promise<void>;
  reset: () => void;
}

export const useDubbingQuotaStore = create<DubbingQuotaState & DubbingQuotaActions>()(
  devtools(
    (set, get) => ({
      quota: null,
      loading: false,
      lastFetchedAt: null,

      setQuota: (quota) => set({ quota, lastFetchedAt: Date.now(), loading: false }),
      setLoading: (loading) => set({ loading }),

      deductVf: (amount) =>
        set((s) => {
          if (!s.quota) return {};
          return {
            quota: {
              ...s.quota,
              vfBalance: Math.max(0, s.quota.vfBalance - amount),
            },
          };
        }),

      refreshQuota: async () => {
        set({ loading: true });
        try {
          const res = await fetch('/api/v2/dubbing/quota');
          if (res.ok) {
            const data = await res.json();
            set({ quota: data.quota, lastFetchedAt: Date.now(), loading: false });
          }
        } catch {
          set({ loading: false });
        }
      },

      reset: () => set({ quota: null, loading: false, lastFetchedAt: null }),
    }),
    { name: 'dubbing-quota-store' },
  ),
);
```

### 5.3 WebSocket Store — `useDubbingWsStore.ts`

```typescript
/**
 * useDubbingWsStore — WebSocket connection lifecycle + event buffer.
 *
 * Manages a single WS connection to the DubbingProgressDo.
 * Reconnects on disconnect with exponential backoff.
 * Buffers events and exposes the latest event for UI consumption.
 */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { DubbingProgressEvent } from '@/shared/dubbing/types';

export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface DubbingWsState {
  status: WsConnectionStatus;
  jobId: string | null;
  lastEvent: DubbingProgressEvent | null;
  eventBuffer: DubbingProgressEvent[];
  reconnectAttempts: number;
}

export interface DubbingWsActions {
  connect: (jobId: string) => void;
  disconnect: () => void;
  handleEvent: (event: DubbingProgressEvent) => void;
  setStatus: (status: WsConnectionStatus) => void;
  reset: () => void;
}

export const useDubbingWsStore = create<DubbingWsState & DubbingWsActions>()(
  devtools(
    (set, get) => ({
      status: 'disconnected',
      jobId: null,
      lastEvent: null,
      eventBuffer: [],
      reconnectAttempts: 0,

      connect: (jobId) => {
        set({ jobId, status: 'connecting', reconnectAttempts: 0 });
        // Actual WS connection managed by useDubbingProgress hook
      },

      disconnect: () => {
        set({ status: 'disconnected', jobId: null, reconnectAttempts: 0 });
      },

      handleEvent: (event) =>
        set((s) => ({
          lastEvent: event,
          eventBuffer: [...s.eventBuffer.slice(-50), event], // Keep last 50
        })),

      setStatus: (status) =>
        set((s) => ({
          status,
          reconnectAttempts: status === 'reconnecting'
            ? s.reconnectAttempts + 1
            : s.reconnectAttempts,
        })),

      reset: () =>
        set({
          status: 'disconnected',
          jobId: null,
          lastEvent: null,
          eventBuffer: [],
          reconnectAttempts: 0,
        }),
    }),
    { name: 'dubbing-ws-store' },
  ),
);
```

---

## 6. Component Specifications

### 6.1 DubbingShell (Main Layout)

```
┌─────────────────────────────────────────────────────────────────┐
│  DUBBING SHELL                                                  │
├───────────────────────┬─────────────────────────────────────────┤
│                       │                                         │
│  LEFT PANEL (45%)     │  RIGHT PANEL (55%)                     │
│                       │                                         │
│  ┌─────────────────┐  │  ┌─────────────────────────────────┐   │
│  │ FileUploadZone  │  │  │ ConsumptionMeter                │   │
│  │ (drag-drop area)│  │  │ ┌─Audio──┐ ┌─Video───────────┐ │   │
│  └─────────────────┘  │  │ │████░░░░│ │░░░░░░░░░░░░░░░░░│ │   │
│                       │  │ └────────┘ └─────────────────┘ │   │
│  ┌─────────────────┐  │  └─────────────────────────────────┘   │
│  │ Source Lang     │  │                                         │
│  │ [Auto-detect ▾] │  │  ┌─────────────────────────────────┐   │
│  └─────────────────┘  │  │ ProgressBoard                    │   │
│       ↕ swap          │  │ ┌─Detect─Chunk─Trans─Synth─Mix─┐│   │
│  ┌─────────────────┐  │  │ │  ●────●────●────●────○────○  ││   │
│  │ Target Lang     │  │  │ └──────────────────────────────┘│   │
│  │ [Search...    ▾]│  │  └─────────────────────────────────┘   │
│  └─────────────────┘  │                                         │
│                       │  ┌─────────────────────────────────┐   │
│  ┌─────────────────┐  │  │ PreviewPlayer                   │   │
│  │ Voice (optional)│  │  │ ┌─Original─┐ ┌─Dubbed────────┐ │   │
│  │ [Select voice ▾]│  │  │ │▓▓▓░░▓▓▓░░│ │░░▓▓▓░░▓▓▓░░▓▓│ │   │
│  └─────────────────┘  │  │ └─────────┘ └────────────────┘ │   │
│                       │  │     ◀ ▶ ──────────●──── 2:34   │   │
│  ┌─────────────────┐  │  └─────────────────────────────────┘   │
│  │ Options         │  │                                         │
│  │ Engine: [Vector]│  │  ┌─────────────────────────────────┐   │
│  │ Tone:   [On  ●] │  │  │ JobHistoryDrawer (collapsible) │   │
│  └─────────────────┘  │  │ └──────────────────────────────┘│   │
│                       │  └─────────────────────────────────┘   │
│  ┌─────────────────┐  │                                         │
│  │ [🎙 Start Dub]  │  │                                         │
│  │ [▶ Preview 30s] │  │                                         │
│  └─────────────────┘  │                                         │
│                       │                                         │
├───────────────────────┴─────────────────────────────────────────┤
│  [History] [Downloads] [New Job]                    VFs: 68,250 │
└─────────────────────────────────────────────────────────────────┘
```

**Props:** None (reads from `useDubbingStore` directly)

**Responsive Behavior:**
- **Desktop (>1024px):** Side-by-side split pane
- **Tablet (768-1024px):** Stacked layout (config on top, results below)
- **Mobile (<768px):** Full-screen panels with swipe navigation

---

## 7. WebSocket Real-Time Layer

### 7.1 Connection Lifecycle

```typescript
// src/features/dubbing/api/dubbingWebSocket.ts

const WS_RECONNECT_DELAYS = [1_000, 2_000, 4_000, 8_000, 16_000];
const WS_MAX_RECONNECT = 5;
const WS_PING_INTERVAL = 30_000;

export class DubbingWebSocketClient {
  private ws: WebSocket | null = null;
  private jobId: string;
  private uid: string;
  private token: string;
  private reconnectCount = 0;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private onEvent: (event: DubbingProgressEvent) => void;
  private onStatusChange: (status: WsConnectionStatus) => void;

  constructor(opts: {
    jobId: string;
    uid: string;
    token: string;
    onEvent: (event: DubbingProgressEvent) => void;
    onStatusChange: (status: WsConnectionStatus) => void;
  }) {
    this.jobId = opts.jobId;
    this.uid = opts.uid;
    this.token = opts.token;
    this.onEvent = opts.onEvent;
    this.onStatusChange = opts.onStatusChange;
  }

  connect() {
    this.onStatusChange('connecting');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/api/v2/dubbing/progress?jobId=${this.jobId}&token=${this.token}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.reconnectCount = 0;
      this.onStatusChange('connected');
      this.startPing();
    };

    this.ws.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data) as DubbingProgressEvent;
        this.onEvent(event);
      } catch { /* ignore malformed */ }
    };

    this.ws.onclose = (e) => {
      this.stopPing();
      if (e.code === 1000) {
        this.onStatusChange('disconnected');
        return;
      }
      this.attemptReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  private attemptReconnect() {
    if (this.reconnectCount >= WS_MAX_RECONNECT) {
      this.onStatusChange('disconnected');
      return;
    }
    this.onStatusChange('reconnecting');
    const delay = WS_RECONNECT_DELAYS[this.reconnectCount] ?? 16_000;
    setTimeout(() => {
      this.reconnectCount++;
      this.connect();
    }, delay);
  }

  private startPing() {
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, WS_PING_INTERVAL);
  }

  private stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
  }

  disconnect() {
    this.stopPing();
    this.ws?.close(1000);
    this.ws = null;
    this.onStatusChange('disconnected');
  }
}
```

### 7.2 Progress Hook — `useDubbingProgress.ts`

```typescript
/**
 * useDubbingProgress — Bridges WebSocket events to Zustand stores.
 *
 * On job start:
 *   1. Connects WebSocket to DubbingProgressDo
 *   2. Falls back to D1 polling if WS fails after 3 attempts
 *   3. Updates useDubbingStore.activeJob on each event
 *   4. Updates useDubbingQuotaStore on completion
 *   5. Cleans up on unmount or job completion
 */

import { useEffect, useRef, useCallback } from 'react';
import { useDubbingStore } from '../stores/useDubbingStore';
import { useDubbingWsStore } from '../stores/useDubbingWsStore';
import { useDubbingQuotaStore } from '../stores/useDubbingQuotaStore';
import { DubbingWebSocketClient } from '../api/dubbingWebSocket';
import type { DubbingProgressEvent } from '@/shared/dubbing/types';

const POLL_FALLBACK_MS = 5_000;
const MAX_POLL_ATTEMPTS = 120; // 10 minutes max

export function useDubbingProgress() {
  const activeJob = useDubbingStore((s) => s.activeJob);
  const updateJobProgress = useDubbingStore((s) => s.updateJobProgress);
  const completeJob = useDubbingStore((s) => s.completeJob);
  const failJob = useDubbingStore((s) => s.failJob);
  const refreshQuota = useDubbingQuotaStore((s) => s.refreshQuota);
  const wsConnect = useDubbingWsStore((s) => s.connect);
  const wsDisconnect = useDubbingWsStore((s) => s.disconnect);
  const wsHandleEvent = useDubbingWsStore((s) => s.handleEvent);
  const wsSetStatus = useDubbingWsStore((s) => s.setStatus);

  const clientRef = useRef<DubbingWebSocketClient | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollCountRef = useRef(0);

  const handleProgressEvent = useCallback(
    (event: DubbingProgressEvent) => {
      wsHandleEvent(event);

      if (event.status === 'completed') {
        completeJob({
          jobId: event.jobId,
          downloadUrl: null, // Fetched lazily on demand
          outputMimeType: null,
          outputDurationMs: 0,
          outputSizeBytes: 0,
          vfTokensUsed: 0,
          completedAt: event.timestamp,
        });
        refreshQuota();
        cleanup();
      } else if (event.status === 'failed') {
        failJob(event.message || 'Processing failed');
        cleanup();
      } else {
        updateJobProgress(event.progressPct, event.stage, event.segmentIndex);
      }
    },
    [completeJob, failJob, updateJobProgress, refreshQuota, wsHandleEvent],
  );

  const startPolling = useCallback(
    (jobId: string) => {
      pollCountRef.current = 0;
      pollRef.current = setInterval(async () => {
        pollCountRef.current++;
        if (pollCountRef.current > MAX_POLL_ATTEMPTS) {
          if (pollRef.current) clearInterval(pollRef.current);
          failJob('Progress polling timeout');
          return;
        }
        try {
          const res = await fetch(`/api/v2/dubbing/${jobId}`);
          if (res.ok) {
            const data = await res.json();
            handleProgressEvent({
              jobId: data.job.id,
              status: data.job.status,
              progressPct: data.job.progressPct,
              stage: data.job.currentStage || 'queued',
              timestamp: Date.now(),
            });
          }
        } catch { /* retry on next tick */ }
      }, POLL_FALLBACK_MS);
    },
    [handleProgressEvent, failJob],
  );

  const cleanup = useCallback(() => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    wsDisconnect();
  }, [wsDisconnect]);

  useEffect(() => {
    if (!activeJob?.id) {
      cleanup();
      return;
    }

    wsConnect(activeJob.id);

    // Attempt WebSocket connection
    const client = new DubbingWebSocketClient({
      jobId: activeJob.id,
      uid: '', // Injected from auth context
      token: '', // Injected from auth context
      onEvent: handleProgressEvent,
      onStatusChange: wsSetStatus,
    });
    clientRef.current = client;
    client.connect();

    // Fallback to polling after 5s if WS not connected
    const fallbackTimer = setTimeout(() => {
      const wsStatus = useDubbingWsStore.getState().status;
      if (wsStatus !== 'connected') {
        startPolling(activeJob.id);
      }
    }, 5_000);

    return () => {
      clearTimeout(fallbackTimer);
      cleanup();
    };
  }, [activeJob?.id, cleanup, wsConnect, handleProgressEvent, startPolling, wsSetStatus]);
}
```

---

## 8. Consumption Meter

### 8.1 Visual Design

```
┌─────────────────────────────────────────────────────────┐
│  🎙️ DUBBING CONSUMPTION                    ℹ️ [?]      │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  Audio Dubbing · 15 VF/sec                             │
│  ████████████████████░░░░░░░░░░░░ 450 / 5,000 sec      │
│  ┌──────────────────────────────────────────────────┐   │
│  │ Used: 6,750 VF  │  Remaining: 68,250 VF         │   │
│  │ Cost: ₹40.50    │  Est. Left: ₹409.50           │   │
│  └──────────────────────────────────────────────────┘   │
│                                                         │
│  Video Dubbing · 25 VF/sec                 🔒 Pro+     │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ 0 / — sec           │
│  ┌──────────────────────────────────────────────────┐   │
│  │ Upgrade to Pro for video dubbing                   │   │
│  │ [Upgrade →]                                       │   │
│  └──────────────────────────────────────────────────┘   │
│                                                         │
│  Balance: 75,000 VF │ Monthly: 30 days remaining       │
└─────────────────────────────────────────────────────────┘
```

### 8.2 Component

```typescript
// src/features/dubbing/ui/ConsumptionMeter.tsx

import { useMemo } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/ui/cn';
import { Info, Lock, ArrowUpRight } from 'lucide-react';
import { Tooltip } from '@/ui/Tooltip';
import { useDubbingQuotaStore } from '../stores/useDubbingQuotaStore';
import { useDubbingStore } from '../stores/useDubbingStore';

interface ConsumptionMeterProps {
  className?: string;
  onUpgradeClick?: () => void;
}

// VF rates from backend architecture
const AUDIO_VF_RATE = 15;
const VIDEO_VF_RATE = 25;

export function ConsumptionMeter({ className, onUpgradeClick }: ConsumptionMeterProps) {
  const quota = useDubbingQuotaStore((s) => s.quota);
  const activeJob = useDubbingStore((s) => s.activeJob);
  const file = useDubbingStore((s) => s.file);

  const audioUsed = quota?.monthlyUsed ?? 0;
  const audioMax = quota?.monthlyLimit ?? 0;
  const vfBalance = quota?.vfBalance ?? 0;
  const hasVideoAccess = quota?.allowedInputTypes?.includes('video') ?? false;

  // Calculate real-time estimation based on current file
  const estimatedCost = useMemo(() => {
    if (!file.durationSec || !file.inputType) return 0;
    const rate = file.inputType === 'video' ? VIDEO_VF_RATE : AUDIO_VF_RATE;
    return Math.ceil(file.durationSec * rate);
  }, [file.durationSec, file.inputType]);

  const audioPct = audioMax > 0 ? Math.min(100, (audioUsed / audioMax) * 100) : 0;
  const balanceFormatted = vfBalance.toLocaleString('en-IN');
  const remainingVf = Math.max(0, vfBalance - estimatedCost);

  return (
    <div className={cn('rounded-xl border border-[color:var(--vf-border)]/60 bg-[color:var(--vf-surface-2)]/50 p-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">
          🎙️ Dubbing Consumption
        </h3>
        <Tooltip content="VF (Voice Fragment) tokens are consumed per second of processed audio/video.">
          <Info className="h-3.5 w-3.5 text-[color:var(--vf-text-muted)] cursor-help" />
        </Tooltip>
      </div>

      {/* Audio Usage */}
      <div className="space-y-1.5 mb-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[color:var(--vf-text)]">
            Audio Dubbing · {AUDIO_VF_RATE} VF/sec
          </span>
          <span className="text-[10px] text-[color:var(--vf-text-muted)]">
            {audioUsed.toLocaleString()} / {audioMax > 0 ? audioMax.toLocaleString() : '—'} sec
          </span>
        </div>
        <div className="h-2 rounded-full bg-white/5 overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
            initial={{ width: 0 }}
            animate={{ width: `${audioPct}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-[color:var(--vf-text-muted)]">
          <span>Used: {estimatedCost > 0 ? `+${estimatedCost.toLocaleString()} VF (est.)` : '—'}</span>
          <span>Balance: {balanceFormatted} VF</span>
        </div>
      </div>

      {/* Video Usage */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[color:var(--vf-text)]">
            Video Dubbing · {VIDEO_VF_RATE} VF/sec
          </span>
          {hasVideoAccess ? (
            <span className="text-[10px] text-[color:var(--vf-text-muted)]">Available</span>
          ) : (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-400 font-medium">
              <Lock className="h-2.5 w-2.5" /> Pro+
            </span>
          )}
        </div>
        <div className="h-2 rounded-full bg-white/5 overflow-hidden">
          <div className={cn(
            'h-full rounded-full',
            hasVideoAccess
              ? 'bg-gradient-to-r from-violet-500 to-purple-400'
              : 'bg-white/5',
          )} />
        </div>
        {!hasVideoAccess && onUpgradeClick && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[color:var(--vf-accent-primary)] hover:underline"
          >
            Upgrade to Pro for video dubbing
            <ArrowUpRight className="h-2.5 w-2.5" />
          </button>
        )}
      </div>

      {/* Footer */}
      <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-[color:var(--vf-text-muted)]">
        <span>Balance: {balanceFormatted} VF</span>
        <span>Renews in {quota?.monthlyLimit ? '30 days' : '—'}</span>
      </div>
    </div>
  );
}
```

---

## 9. Language Selector Design

### 9.1 LanguagePopover (Shared)

A reusable Popover component used by both SourceLanguageSelector and TargetLanguageSelector.

**Features:**
- Search with fuzzy matching
- Grouped by region (South Asia, East Asia, Europe, etc.)
- RTL language indicator
- "Auto-detect" option (source only)
- Keyboard navigation (arrow keys + Enter)
- Recently used languages (localStorage)

```
┌─────────────────────────────────────────────┐
│ 🔍 Search languages...                      │
├─────────────────────────────────────────────┤
│ ⚡ Quick Select                             │
│   English · Hindi · Spanish · French        │
├─────────────────────────────────────────────┤
│ 🌍 South Asia                               │
│   🇮🇳 Hindi (हिन्दी)                          │
│   🇮🇳 Bengali (বাংলা)                         │
│   🇮🇳 Tamil (தமிழ்)                           │
│   ...                                       │
├─────────────────────────────────────────────┤
│ 🌏 East Asia                                │
│   🇯🇵 Japanese (日本語)                        │
│   🇰🇷 Korean (한국어)                          │
│   🇨🇳 Chinese (中文)                           │
│   ...                                       │
├─────────────────────────────────────────────┤
│ 🌐 Europe                                   │
│   🇬🇧 English                                 │
│   🇪🇸 Spanish (Español)                       │
│   🇫🇷 French (Français)                       │
│   ...                                       │
└─────────────────────────────────────────────┘
```

### 9.2 SourceLanguageSelector

```typescript
// src/features/dubbing/ui/SourceLanguageSelector.tsx

interface SourceLanguageSelectorProps {
  value: string;                     // 'auto' or ISO code
  onChange: (lang: string) => void;
  detectedLang?: string | null;      // From auto-detect result
  disabled?: boolean;
}
```

**States:**
1. **Auto-detect (default):** Shows "Auto-detect" with a subtle animation. Once a file is uploaded and detection completes, shows the detected language with a "Detected" badge.
2. **Manual selection:** User clicks to open LanguagePopover, selects a specific language. "Auto-detect" becomes a selectable option in the popover.
3. **File pending:** Disabled until a file is uploaded.

### 9.3 TargetLanguageSelector

```typescript
// src/features/dubbing/ui/TargetLanguageSelector.tsx

interface TargetLanguageSelectorProps {
  value: string;
  onChange: (lang: string) => void;
  sourceLang?: string;              // Excluded from target options
  disabled?: boolean;
  inputType?: 'audio' | 'video';   // Some languages may be audio-only
}
```

**Special Behaviors:**
- Excludes the currently selected source language from the list
- Shows "dubbingSupported" badge per language
- Groups by region with collapsible sections
- Remembers last 5 selections in localStorage

---

## 10. File Upload Flow

### 10.1 FileUploadZone

```typescript
// src/features/dubbing/ui/FileUploadZone.tsx

interface FileUploadZoneProps {
  onFileSelect: (file: File) => void;
  isUploading: boolean;
  uploadProgress: number;
  error: string | null;
  acceptedTypes?: string[];
  maxFileSizeMB?: number;
  disabled?: boolean;
}
```

**Visual States:**

1. **Empty (drag inactive):**
```
┌──────────────────────────────────────┐
│                                      │
│     📁 Drag audio or video here      │
│     or click to browse               │
│                                      │
│     MP3 · WAV · MP4 · WebM           │
│     Max 500 MB · Max 60 min         │
│                                      │
└──────────────────────────────────────┘
```

2. **Drag hover:**
```
┌══════════════════════════════════════┐
║                                      ║
║     🎯 Drop your file here           ║
║     Audio or Video                   ║
║                                      ║
└══════════════════════════════════════┘
```
   - Dashed border becomes solid, glows with accent color

3. **Uploading:**
```
┌──────────────────────────────────────┐
│  🎵 podcast_episode.mp3              │
│  ████████████░░░░░░░░ 67%            │
│  12.4 MB / 18.5 MB  •  0:45 remaining│
└──────────────────────────────────────┘
```

4. **Uploaded (with preview):**
```
┌──────────────────────────────────────┐
│  🎵 podcast_episode.mp3              │
│  Duration: 32:15  •  Type: Audio     │
│  Size: 18.5 MB                       │
│  ┌──────────────────────────────┐    │
│  │ ▶ ─────────────●───── 32:15 │    │
│  └──────────────────────────────┘    │
│                          [✕ Remove]  │
└──────────────────────────────────────┘
```

5. **Error:**
```
┌──────────────────────────────────────┐
│  ⚠️ Invalid file format              │
│  .txt files are not supported        │
│  Accepted: MP3, WAV, MP4, WebM       │
└──────────────────────────────────────┘
```

### 10.2 Upload Hook — `useDubbingUpload.ts`

```typescript
/**
 * useDubbingUpload — Handles file upload via multipart or URL.
 *
 * Flow:
 *   1. Validate file (type, size, duration)
 *   2. Read duration from audio/video metadata
 *   3. Upload via multipart POST to /api/v2/dubbing
 *   4. Track upload progress via XMLHttpRequest
 *   5. On success, start dubbing job
 *   6. On error, set error in store
 */

export function useDubbingUpload() {
  const setFile = useDubbingStore((s) => s.setFile);
  const setUploadProgress = useDubbingStore((s) => s.setUploadProgress);
  const setUploadError = useDubbingStore((s) => s.setUploadError);
  const setDuration = useDubbingStore((s) => s.setDuration);
  const setActiveJob = useDubbingStore((s) => s.setActiveJob);
  const startDubbing = useDubbingStore((s) => s.startDubbing);

  const validateFile = useCallback((file: File): string | null => {
    const MAX_SIZE_MB = 500;
    const ACCEPTED_TYPES = [
      'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/aac', 'audio/mp4',
      'video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo',
    ];
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return `Unsupported file type: ${file.type || 'unknown'}`;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      return `File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB (max ${MAX_SIZE_MB} MB)`;
    }
    return null;
  }, []);

  const handleFileSelect = useCallback(async (file: File) => {
    const error = validateFile(file);
    if (error) {
      setUploadError(error);
      return;
    }

    setFile(file);
    setUploadError(null);

    // Read duration from media element
    const duration = await readMediaDuration(file);
    setDuration(duration);
  }, [validateFile, setFile, setUploadError, setDuration]);

  const startJob = useCallback(async () => {
    const { file, config } = useDubbingStore.getState();
    if (!file.file || !config.targetLang) return;

    startDubbing();
    // Upload + create job via dubbingClient
    // Sets activeJob on success
  }, [startDubbing]);

  return { handleFileSelect, startJob };
}

function readMediaDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = file.type.startsWith('video/')
      ? document.createElement('video')
      : document.createElement('audio');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(el.duration);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    el.src = url;
  });
}
```

---

## 11. Preview Player

### 11.1 Dual-Track Preview

```
┌─────────────────────────────────────────────────────┐
│  🔊 PREVIEW (30 seconds)              [Original ▾]  │
├─────────────────────────────────────────────────────┤
│                                                     │
│  Original:                                          │
│  ▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓ │
│                                                     │
│  Dubbed (Spanish):                                  │
│  ░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░▓▓▓░░ │
│                                                     │
│  ◀ ◀◀  ▶  ▶▶  ■  ─────────●───────────  0:24 / 0:30│
│                                                     │
│  [📥 Download Preview]  [✅ Start Full Dubbing]     │
└─────────────────────────────────────────────────────┘
```

### 11.2 Component

```typescript
// src/features/dubbing/ui/PreviewPlayer.tsx

interface PreviewPlayerProps {
  originalUrl: string | null;
  dubbedUrl: string | null;
  duration: number;
  targetLangName: string;
  isGenerating: boolean;
  onGeneratePreview: () => void;
  onStartFullDubbing: () => void;
  onDownloadPreview: () => void;
  className?: string;
}
```

**States:**
1. **No file:** Show "Upload a file to preview"
2. **File loaded, no preview:** Show "Generate 30-second preview" button
3. **Preview generating:** Show spinner with "Generating preview..."
4. **Preview ready:** Dual waveform + playback controls
5. **Playing:** Animated waveform + time sync

---

## 12. Download Manager

### 12.1 Component

```typescript
// src/features/dubbing/ui/DownloadManager.tsx

interface DownloadManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DownloadItem {
  jobId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  progress: number;       // 0-100
  status: 'pending' | 'downloading' | 'completed' | 'error';
  error?: string;
  blobUrl?: string;
}
```

**Visual:**
```
┌─────────────────────────────────────────────┐
│  📥 DOWNLOADS (2)                     [✕]   │
├─────────────────────────────────────────────┤
│                                             │
│  📄 dubbed_spanish_final.mp3                │
│  ████████████████████░░░░░  82%  │ 14.2 MB │
│  Downloading... 12.8 MB / 14.2 MB           │
│                                             │
│  📄 dubbed_french_preview.mp3               │
│  ✅ Complete · 3.2 MB                       │
│  [Open] [Save As]                           │
│                                             │
│  ─────────────────────────────────────────  │
│  Clear completed (2)                        │
└─────────────────────────────────────────────┘
```

---

## 13. Job History

### 13.1 Component

```typescript
// src/features/dubbing/ui/JobHistoryDrawer.tsx

interface JobHistoryDrawerProps {
  isOpen: boolean;
  onToggle: () => void;
}
```

**Visual (collapsed):**
```
┌─────────────────────────────────────────────┐
│  📋 Job History (3)                    [▾]  │
└─────────────────────────────────────────────┘
```

**Visual (expanded):**
```
┌─────────────────────────────────────────────┐
│  📋 Job History (3)                    [▴]  │
├─────────────────────────────────────────────┤
│  Filter: [All ▾]  Sort: [Newest ▾]          │
├─────────────────────────────────────────────┤
│                                             │
│  🎵 English → Spanish · 15:30 · 23,250 VF  │
│  Completed · 2 min ago · [Download] [Re-do] │
│                                             │
│  🎬 English → Hindi · 8:45 · 13,125 VF     │
│  Completed · 1 hr ago · [Download] [Re-do]  │
│                                             │
│  🎵 English → French · 5:12 · 4,770 VF     │
│  Failed · 3 hrs ago · [Retry] [✕]          │
│                                             │
│  ─────────────────────────────────────────  │
│  [Load more]                    Page 1 of 2 │
└─────────────────────────────────────────────┘
```

### 13.2 Job History Hook — `useDubbingJob.ts`

```typescript
/**
 * useDubbingJob — CRUD operations for dubbing jobs.
 *
 * Provides:
 * - createJob: POST /api/v2/dubbing
 * - listJobs: GET /api/v2/dubbing?page=&pageSize=&status=
 * - getJob: GET /api/v2/dubbing/:id
 * - cancelJob: DELETE /api/v2/dubbing/:id
 * - downloadJob: GET /api/v2/dubbing/:id/download (redirect to signed URL)
 */

export function useDubbingJob() {
  const [loading, setLoading] = useState(false);
  const setJobs = useDubbingStore((s) => s.setJobs);
  const setJobsLoading = useDubbingStore((s) => s.setJobsLoading);

  const createJob = useCallback(async (params: {
    file: File;
    sourceLang: string;
    targetLang: string;
    voiceId?: string;
    engine?: string;
    preserveTone?: boolean;
  }) => {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', params.file);
      formData.append('sourceLang', params.sourceLang);
      formData.append('targetLang', params.targetLang);
      if (params.voiceId) formData.append('voiceId', params.voiceId);
      if (params.engine) formData.append('engine', params.engine);
      formData.append('preserveTone', String(params.preserveTone ?? true));

      const res = await fetch('/api/v2/dubbing', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to create dubbing job');
      }

      return await res.json(); // { jobId, status, estimatedDurationMs, estimatedCostVf }
    } finally {
      setLoading(false);
    }
  }, []);

  const listJobs = useCallback(async (page = 1, pageSize = 20, status?: string) => {
    setJobsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (status) params.set('status', status);
      const res = await fetch(`/api/v2/dubbing?${params}`);
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs, data.total);
      }
    } finally {
      setJobsLoading(false);
    }
  }, [setJobs, setJobsLoading]);

  return { createJob, listJobs, loading };
}
```

---

## 14. Error Handling & Recovery

### 14.1 Error Types and UI

| Error Type | Source | UI Treatment |
|------------|--------|-------------|
| `VALIDATION_ERROR` | Upload | Inline error in FileUploadZone |
| `QUOTA_EXCEEDED` | API | QuotaUpgradeBanner with upgrade CTA |
| `FILE_TOO_LARGE` | Upload | Inline error, suggest compression |
| `UNSUPPORTED_FORMAT` | Upload | Inline error with accepted formats |
| `PROCESSING_FAILED` | Pipeline | Error card with retry + download partial |
| `WS_DISCONNECTED` | WebSocket | Auto-reconnect with status indicator |
| `NETWORK_ERROR` | API | Toast notification + retry |
| `AUTH_EXPIRED` | API | Redirect to login |
| `PLAN_RESTRICTED` | API | Upgrade modal (video on non-Pro) |

### 14.2 Recovery Actions

```typescript
// Error recovery matrix
const ERROR_RECOVERY: Record<string, { retry: boolean; action: string }> = {
  VALIDATION_ERROR: { retry: false, action: 'fix_file' },
  QUOTA_EXCEEDED:   { retry: false, action: 'upgrade' },
  PROCESSING_FAILED:{ retry: true,  action: 'retry_job' },
  WS_DISCONNECTED:  { retry: true,  action: 'auto_reconnect' },
  NETWORK_ERROR:    { retry: true,  action: 'retry_request' },
};
```

---

## 15. Accessibility

### 15.1 Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+D` | Start dubbing (when file loaded) |
| `Ctrl+P` | Generate preview |
| `Space` | Play/pause preview |
| `ArrowLeft/Right` | Skip 5 seconds in preview |
| `Escape` | Close popover/drawer |
| `Tab` | Navigate between panels |
| `Ctrl+H` | Toggle job history |
| `Ctrl+Shift+S` | Swap languages |

### 15.2 ARIA Attributes

- All interactive elements have `aria-label`
- Language popovers use `role="listbox"` + `role="option"`
- Progress bars use `role="progressbar"` + `aria-valuenow` + `aria-valuemin` + `aria-valuemax`
- File upload zone uses `role="region"` + `aria-label="File upload"`
- Stage timeline uses `aria-label` with stage name + completion status
- Live regions (`aria-live="polite"`) for progress updates

### 15.3 Screen Reader Announcements

```typescript
// Stage transitions announced
<div aria-live="polite" className="sr-only">
  {stage === 'translating' && `Translating segment ${segmentIndex} of ${segmentTotal}`}
  {stage === 'completed' && 'Dubbing complete. Your file is ready for download.'}
</div>
```

---

## 16. Integration Points

### 16.1 Plan Gate Integration

```typescript
// Check dubbing access on mount
const { user } = useUser();
const planKey = normalizePlanKey(user?.plan ?? 'free');
const canDub = planKey !== 'free';
const canVideoDub = ['pro', 'creator_pro', 'business'].includes(planKey);

// Show upgrade banner if needed
if (!canDub) {
  return <QuotaUpgradeBanner feature="Dubbing" />;
}
```

### 16.2 Billing Store Integration

```typescript
// On job completion, refresh billing store
import { useBillingStore } from '@/features/billing/stores/useBillingStore';

const refreshBilling = useBillingStore((s) => s.refreshUsage);
// After job complete:
refreshBilling();
```

### 16.3 Notification Integration

```typescript
// Toast notifications for key events
import { useNotifications } from '@/shared/notifications/NotificationProvider';

const { addNotification } = useNotifications();

// On job created:
addNotification({ type: 'info', message: 'Dubbing job started. Processing your file...' });

// On job completed:
addNotification({ type: 'success', message: 'Dubbing complete! Your file is ready.' });

// On job failed:
addNotification({ type: 'error', message: `Dubbing failed: ${errorMessage}` });
```

### 16.4 Shared Components Usage

| Component | Source | Usage |
|-----------|--------|-------|
| `Button` | `@/ui/Button` | All action buttons |
| `Dialog` | `@/ui/Dialog` | Upgrade modal, confirmation dialogs |
| `Popover` | `@/ui/Popover` | Language pickers, voice picker |
| `Select` | `@/ui/Select` | Engine selector, sort/filter |
| `Tabs` | `@/ui/Tabs` | Preview tab switching |
| `ProgressRing` | `@/ui/ProgressRing` | Upload progress, job progress |
| `Tooltip` | `@/ui/Tooltip` | Info tooltips |
| `Sheet` | `@/ui/Sheet` | Mobile bottom sheets |
| `Spinner` | `@/ui/Spinner` | Loading states |
| `Skeleton` | `@/ui/Skeleton` | Loading placeholders |
| `EmptyState` | `@/ui/EmptyState` | No jobs, no file |
| `cn` | `@/ui/cn` | Class merging |
| `spring` | `@/ui/motion` | Animation presets |

---

## 17. Mermaid Diagrams

### 17.1 Component Data Flow

```mermaid
sequenceDiagram
    participant U as User
    participant FZ as FileUploadZone
    participant DS as DubbingShell
    participant ST as useDubbingStore
    participant API as /api/v2/dubbing
    participant WS as WebSocket DO
    participant PB as ProgressBoard
    participant PP as PreviewPlayer

    U->>FZ: Drag file
    FZ->>ST: setFile(file)
    ST->>DS: Re-render with file info
    U->>DS: Select target language
    DS->>ST: setTargetLang(code)
    U->>DS: Click "Start Dubbing"
    DS->>ST: startDubbing()
    ST->>API: POST /api/v2/dubbing (multipart)
    API-->>ST: { jobId, estimatedCostVf }
    ST->>ST: setActiveJob(job)
    ST->>WS: connect(jobId)
    loop Each stage
        WS-->>PB: ProgressEvent
        PB->>ST: updateJobProgress(pct, stage)
    end
    WS-->>PP: completed event
    PP->>ST: completeJob(result)
    ST->>DS: Show results panel
```

### 17.2 State Architecture

```mermaid
graph LR
    subgraph "Stores (Zustand)"
        DS[useDubbingStore]
        QS[useDubbingQuotaStore]
        WS[useDubbingWsStore]
    end

    subgraph "Hooks"
        DU[useDubbingUpload]
        DJ[useDubbingJob]
        DP[useDubbingProgress]
        DD[useDubbingDownload]
        DL[useDubbingLanguage]
    end

    subgraph "API Layer"
        DC[dubbingClient.ts]
        DWC[dubbingWebSocket.ts]
    end

    subgraph "External"
        BE[/api/v2/dubbing/*]
        DO[DubbingProgressDo]
    end

    DU -->|write| DS
    DJ -->|write| DS
    DP -->|write| DS
    DP -->|write| WS
    DD -->|read| DS
    DL -->|read| DS

    DC -->|fetch| BE
    DWC -->|ws| DO
    BE -->|response| DC
    DO -->|event| DWC

    QS -->|read| ConsumptionMeter
    DS -->|read| DubbingShell
    WS -->|read| ProgressBoard
```

### 17.3 Upload → Process → Download Flow

```mermaid
flowchart TD
    A[User drops file] --> B{Validate}
    B -->|Invalid| C[Show error]
    B -->|Valid| D[Read duration]
    D --> E[Show file preview]
    E --> F[Select languages]
    F --> G{Auto-detect?}
    G -->|Yes| H[Upload + detect]
    G -->|No| I[Upload with manual lang]
    H --> J[Create dubbing job]
    I --> J
    J --> K[Connect WebSocket]
    K --> L[Processing stages]
    L --> M{Completed?}
    M -->|Yes| N[Show preview player]
    M -->|Failed| O[Show error + retry]
    N --> P[Generate 30s preview]
    P --> Q{User satisfied?}
    Q -->|Yes| R[Download full output]
    Q -->|No| S[Adjust settings]
    S --> F
```

---

## Appendix A: Acceptance Criteria

| # | Criterion | Component |
|---|-----------|-----------|
| 1 | Dubbing tab appears in sidebar rail with correct icon and route | SidebarRail, tabs.tsx |
| 2 | File upload accepts audio (MP3, WAV, OGG, FLAC, AAC, MP4) and video (MP4, WebM, MOV, AVI) | FileUploadZone |
| 3 | Drag-and-drop works on desktop browsers | FileUploadZone |
| 4 | File duration is read from media metadata without server round-trip | useDubbingUpload |
| 5 | Source language auto-detects from uploaded audio/video | SourceLanguageSelector |
| 6 | Target language picker shows 70+ languages grouped by region | LanguagePopover |
| 7 | Language picker supports search with fuzzy matching | LanguagePopover |
| 8 | Consumption meter shows real-time VF usage with progress bar | ConsumptionMeter |
| 9 | Video dubbing locked for non-Pro plans with upgrade CTA | ConsumptionMeter, QuotaUpgradeBanner |
| 10 | Progress board shows all 10 pipeline stages with current status | ProgressBoard, StageTimeline |
| 11 | WebSocket provides real-time progress updates with <1s latency | useDubbingProgress, dubbingWebSocket |
| 12 | Falls back to D1 polling if WebSocket fails after 3 attempts | useDubbingProgress |
| 13 | Preview player shows dual-track waveform (original + dubbed) | PreviewPlayer, AudioTrackDual |
| 14 | Preview limited to 30 seconds for non-Pro plans | useDubbingPreview |
| 15 | Job history shows paginated list with filter/sort | JobHistoryDrawer |
| 16 | Download manager tracks multiple concurrent downloads | DownloadManager |
| 17 | All components pass WCAG 2.1 AA contrast ratios | All UI |
| 18 | All interactive elements have keyboard support | All UI |
| 19 | Mobile responsive: stacked layout below 768px | DubbingShell |
| 20 | Error states have clear recovery actions | Error handling |
