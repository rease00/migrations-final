import { execSync } from 'node:child_process';
try {
  const out = execSync('npm install', { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 180000 });
  console.log(out.slice(-500));
} catch (e) {
  console.error(e.stdout?.slice(-500) || '');
  console.error(e.stderr?.slice(-500) || e.message);
  process.exit(1);
}
