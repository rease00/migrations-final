# Bundle Optimization & Code Splitting Plan

## Objective
Resolve code-splitting deoptimizations in the frontend build and optimize Vite's chunking strategy to reduce the size of the main application bundle.

## Key Files & Context
- `frontend/src/app/workspace/MainApp.tsx` (Contains mixed dynamic/static imports)
- `frontend/vite.config.ts` (Build configuration and chunking strategy)

## Implementation Steps

1. **Standardize Component Imports (`MainApp.tsx`):**
   - Locate the dynamic `lazy(() => import(...))` statements for `OptimizedAvatar` and `TelemetrySparkline`.
   - Replace them with standard static imports:
     ```typescript
     import { OptimizedAvatar } from '../../../components/ui/OptimizedAvatar';
     import { TelemetrySparkline } from '../../../components/ui/TelemetrySparkline';
     ```

2. **Standardize API Imports (`MainApp.tsx`):**
   - Locate inline dynamic imports for `gatewayClient` (e.g., `const { cancelTtsJob } = await import('../../shared/api/gatewayClient');`).
   - Remove these and ensure the required functions are imported statically at the top of the file:
     ```typescript
     import { cancelTtsJob, cancelTtsSession, createTtsJob, getTtsJob } from '../../shared/api/gatewayClient';
     ```

3. **Enhance Vite Chunking Strategy (`vite.config.ts`):**
   - Expand the `manualChunks` object to separate heavy third-party dependencies into their own cacheable chunks.
   - Example additions:
     ```typescript
     manualChunks: {
       vendor: ['react', 'react-dom', 'react-router-dom'],
       audio: ['framer-motion', 'zustand'],
       firebase: ['firebase'],
       radix: ['@radix-ui/react-dialog', '@radix-ui/react-popover', '@radix-ui/react-select', '@radix-ui/react-slider', '@radix-ui/react-switch', '@radix-ui/react-tabs', '@radix-ui/react-tooltip'],
       aws: ['@aws-sdk/client-s3', '@aws-sdk/s3-request-presigner']
     }
     ```

## Verification & Testing
1. Run `npm run build` in the `frontend` directory.
2. Verify that Vite no longer logs warnings about modules being both dynamically and statically imported.
3. Check the output logs to ensure that chunk sizes are distributed better and that `index-*.js` or `MainApp-*.js` bundle sizes have decreased.
4. Run `npm run e2e:smoke` (if applicable locally) to ensure the application still loads correctly after changing import methods.