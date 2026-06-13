# CSS Bundle Fix Plan

## Tasks
1. ~~Already completed - app/root.tsx, globals.css z-index fixes~~
2. **Fix apps/studio/app/root.tsx** - Add loader + data-vf-resolved-theme + body className for SSR anti-flash
3. **Remove duplicate `--color-vf-success/warning/error/info`** in frontend/app/globals.css @theme block
4. **Add comment** to cyan color mapping explaining intentional brand mapping
5. **Delete empty files**: frontend/src/styles/app.css, frontend/src/styles/features.css
