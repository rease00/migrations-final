// Find TS errors in lines 1920-2300 of service.ts
import { createProgram, getPreEmitDiagnostics, flattenDiagnosticMessageText, ScriptTarget, ModuleKind, ModuleResolutionKind } from 'typescript';
import { resolve } from 'path';

const cwd = resolve(process.cwd(), 'frontend');
const srcPath = resolve(cwd, 'src/server/admin/service.clean.ts');

const program = createProgram([srcPath], {
  noEmit: true,
  strict: true,
  noUncheckedIndexedAccess: true,
  target: ScriptTarget.ES2022,
  module: ModuleKind.ESNext,
  moduleResolution: ModuleResolutionKind.Bundler,
  skipLibCheck: true,
  baseUrl: cwd,
  paths: {
    '@/*': ['./src/*'],
    '@services/*': ['./src/services/*', './src/features/account/services/*'],
  },
  allowImportingTsExtensions: true,
  esModuleInterop: true,
  forceConsistentCasingInFileNames: true,
  resolveJsonModule: true,
});

const diagnostics = getPreEmitDiagnostics(program);

// Show all errors for context
console.log('=== ALL service errors (first 100) ===');
const allSrv = diagnostics.filter(d => d.file?.fileName?.includes('service'));
for (let i = 0; i < Math.min(100, allSrv.length); i++) {
  const d = allSrv[i];
  const lc = d.file?.getLineAndCharacterOfPosition(d.start) || {};
  const msg = flattenDiagnosticMessageText(d.messageText, '\n').split('\n')[0];
  console.log(`L${(lc.line||0)+1}: ${msg}`);
}
console.log(`\nTotal service errors: ${allSrv.length}`);

// Focus on our section
const inSection = allSrv.filter(d => {
  const lc = d.file?.getLineAndCharacterOfPosition(d.start) || {};
  const line = (lc.line || 0) + 1;
  return line >= 1920 && line <= 2300;
});

console.log(`\n=== Errors in lines 1920-2300: ${inSection.length} ===`);
for (const d of inSection) {
  const lc = d.file?.getLineAndCharacterOfPosition(d.start) || {};
  const msg = flattenDiagnosticMessageText(d.messageText, '\n').split('\n')[0];
  console.log(`L${(lc.line||0)+1}: ${msg}`);
}
