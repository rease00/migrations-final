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
  paths: {
    '@/*': ['./src/*'],
    '@services/*': ['./src/services/*', './src/features/account/services/*'],
  },
  baseUrl: cwd,
  allowImportingTsExtensions: true,
  esModuleInterop: true,
  forceConsistentCasingInFileNames: true,
  resolveJsonModule: true,
});

const diagnostics = getPreEmitDiagnostics(program);
const serviceErrors = diagnostics.filter(d => d.file?.fileName?.includes('service'));

for (const d of serviceErrors) {
  const p = d.file?.getLineAndCharacterOfPosition(d.start) || {};
  const msg = flattenDiagnosticMessageText(d.messageText, '\n');
  console.log(`Line ${(p.line || 0) + 1}: ${msg}`);
}

console.log(`\nTotal service.ts errors: ${serviceErrors.length}`);

// Also group by line ranges
const inSection = serviceErrors.filter(d => {
  const p = d.file?.getLineAndCharacterOfPosition(d.start) || {};
  const line = (p.line || 0) + 1;
  return line >= 1920 && line <= 2300;
});

console.log(`\nErrors in lines 1920-2300: ${inSection.length}`);
for (const d of inSection) {
  const p = d.file?.getLineAndCharacterOfPosition(d.start) || {};
  const msg = flattenDiagnosticMessageText(d.messageText, '\n');
  console.log(`  Line ${(p.line || 0) + 1}: ${msg}`);
}
