// Find TS errors in lines 1920-2300 of service.ts
const ts = require('typescript');
const path = require('path');
const cwd = path.resolve(process.cwd(), 'frontend');
const srcPath = path.resolve(cwd, 'src/server/admin/service.clean.ts');

const program = ts.createProgram([srcPath], {
  noEmit: true,
  strict: true,
  noUncheckedIndexedAccess: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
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

const diagnostics = ts.getPreEmitDiagnostics(program);

// Show all errors for context
const allSrv = diagnostics.filter(d => d.file && d.file.fileName.includes('service'));
console.log('=== ALL service errors (first 100) ===');
for (let i = 0; i < Math.min(100, allSrv.length); i++) {
  const d = allSrv[i];
  const lc = d.file.getLineAndCharacterOfPosition(d.start);
  const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n').split('\n')[0];
  console.log('L' + (lc.line+1) + ': ' + msg);
}
console.log('\nTotal service errors: ' + allSrv.length);

// Focus on our section
const inSection = allSrv.filter(d => {
  const lc = d.file.getLineAndCharacterOfPosition(d.start);
  const line = lc.line + 1;
  return line >= 1920 && line <= 2300;
});

console.log('\n=== Errors in lines 1920-2300: ' + inSection.length + ' ===');
for (const d of inSection) {
  const lc = d.file.getLineAndCharacterOfPosition(d.start);
  const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n').split('\n')[0];
  console.log('L' + (lc.line+1) + ': ' + msg);
}
