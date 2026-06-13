# Backdrop Blur & Opacity Removal Plan

## Files to edit (12 total):

1. **AudioPlayer.tsx** — 7 changes (remove backdrop-blur-3xl, backdrop-blur-md x6, remove /50, /30)
2. **AccountShared.tsx** — 3 changes (remove backdrop-blur-3xl, backdrop-blur-2xl, /60, /90, /40)
3. **accountCenterShared.tsx** — 3 changes (remove /92, /[0.04], /90)
4. **SectionCard.tsx** — 1 change (remove backdrop-blur-2xl)
5. **ProofreadCluster.tsx** — 1 change (remove backdrop-blur-xl, /80)
6. **BillingSurface.tsx** — 11 changes (remove backdrop-blur-md x6, backdrop-blur-sm x5, /50)
7. **BillingModal.tsx** — 4 changes (remove backdrop-blur-sm x4, /90, /80)
8. **VoiceCloneModal.tsx** — 2 changes (remove backdrop-blur-sm x2)
9. **UnifiedAudioDropzone.tsx** — 1 change (remove backdrop-blur-xs, /85)
10. **WalletView.tsx** — 1 change (remove backdrop-blur-md, /80)
11. **PageTransitions.tsx** — 4 changes (remove backdrop-blur-sm x4)
12. **StudioWorkspaceView.tsx** — 1 change (remove backdrop-blur-sm, /70)

## Execution: Batch by file using multi_replace_string_in_file

## Verification: npx tsc --noEmit --pretty in frontend/
