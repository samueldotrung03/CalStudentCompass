// Reproducible two-launch smoke harness for the Electron shell itself.
// Launch 1 seeds one profile through the loopback API; launch 2 must show it
// again from the same disposable data directory. Read-only DOM checks and
// screenshots run inside the app's own renderer; no external Chrome/CDP.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const packaged = process.argv.includes('--packaged');
const appDir = path.join(here, 'dist', 'Cal Student Compass-darwin-arm64');
const executable = packaged
  ? path.join(appDir, 'Cal Student Compass.app', 'Contents', 'MacOS', 'Cal Student Compass')
  : require('electron');

if (packaged && !existsSync(executable)) {
  console.error('Packaged app not found. Run: npm --prefix companion/desktop run package');
  process.exit(1);
}

const outDir = path.join(here, 'smoke-output');
mkdirSync(outDir, { recursive: true });
const dataRoot = mkdtempSync(path.join(tmpdir(), 'calcompass-smoke-'));
const PHASE_TIMEOUT_MS = 120_000;

function runPhase(phase) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, packaged ? [] : [here], {
      env: {
        ...process.env,
        CAL_DESKTOP_SMOKE: '1',
        CAL_DESKTOP_SMOKE_OUT: outDir,
        CAL_DESKTOP_SMOKE_PHASE: String(phase),
        CAL_DESKTOP_DATA_DIR: dataRoot,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    child.stdout.on('data', (chunk) => { log += chunk; });
    child.stderr.on('data', (chunk) => { log += chunk; });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`Phase ${phase} timed out.\n${log.slice(-4000)}`));
    }, PHASE_TIMEOUT_MS);
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      const resultPath = path.join(outDir, `result-phase${phase}.json`);
      if (!existsSync(resultPath)) return reject(new Error(`Phase ${phase} exited (${code}) without a result.\n${log.slice(-4000)}`));
      const result = JSON.parse(readFileSync(resultPath, 'utf8'));
      if (code !== 0 || !result.ok) return reject(new Error(`Phase ${phase} failed (exit ${code}): ${JSON.stringify(result.checks ?? result.error)}\n${log.slice(-4000)}`));
      resolve(result);
    });
  });
}

try {
  const first = await runPhase(1);
  console.log(`phase 1 ok: origin=${first.origin} electron=${first.versions.electron} node=${first.versions.node} packaged=${first.packaged}`);
  const second = await runPhase(2);
  console.log(`phase 2 ok: persisted profile visible in UI after restart (origin=${second.origin})`);

  // The service must be gone after graceful quit: no orphaned listener.
  let refused = false;
  try { await fetch(`${first.origin}/api/bootstrap`, { signal: AbortSignal.timeout(3000) }); } catch { refused = true; }
  if (!refused) throw new Error(`Service still listening on ${first.origin} after quit.`);
  console.log('service cleanup ok: port released after quit');

  console.log(`screenshots: ${path.join(outDir, 'smoke-phase1.png')}, ${path.join(outDir, 'smoke-phase2.png')}`);
  console.log(`results: ${path.join(outDir, 'result-phase1.json')}, ${path.join(outDir, 'result-phase2.json')}`);
} finally {
  rmSync(dataRoot, { recursive: true, force: true });
}