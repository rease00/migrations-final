# Re-export Conversion Plan

## Path Resolution
- Top-level components (`components/X.tsx`): `../../../../frontend/src/components/X` (4 `..` from `components/` to root)
- Subdirectory components (`components/subdir/X.ts`): `../../../../../frontend/src/components/subdir/X` (5 `..` from `subdir/` to root)
- Studio UI (`src/ui/X.tsx`): `../../../../frontend/src/ui/X` (4 `..` from `src/ui/` to root)

## Groups
1. **SA-1**: Landing top-level components (15 files)
2. **SA-2**: Studio top-level components (15 files)
3. **SA-3**: Landing subdirectory components - account(5), admin(2), auth(5), studio(5) = 17 files
4. **SA-4**: Studio subdirectory components - account(5), admin(2), auth(5), studio(5) = 17 files
5. **SA-5**: Studio UI files (2 files)

Total: ~66 files
