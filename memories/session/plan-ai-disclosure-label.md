# Plan: Add AI-Generated Audio Disclosure Label

## Scope
Add a persistent "Synthesized Voice" / "AI-Generated" disclosure badge to audio playback UI components for EU AI Act compliance.

## Components to Modify
1. `frontend/src/components/AudioPlayer.tsx` - Main audio player
2. `frontend/src/components/AudioControls.tsx` - Standalone audio controls component

## Approach
Both components have a "Header Info" section with `Generated Audio Stream` heading and status chips (Live Chunk / Final Production Wave). I'll add a permanent "AI-Generated Voice" badge that:
- Appears on the right side of the header row
- Uses CSS variables for theming (light/dark mode)
- Has proper aria-label for screen readers
- Is visually subtle but noticeable (small badge with muted colors)
- Shows regardless of playback state

## Files Not Modified
- `src/components/audio/AudioControls.tsx` - Simple transport controls only, no header context
