'use strict';

// Runs inside Electron's utilityProcess (Node runtime). Boots the companion
// service on an ephemeral loopback port and reports the origin to the main process.

const { pathToFileURL } = require('node:url');

const parentPort = process.parentPort;
let app = null;
let shuttingDown = false;

async function shutdown(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  try { if (app) await app.close(); } catch { /* best effort */ }
  try { parentPort?.postMessage({ type: 'closed' }); } catch { /* parent may be gone */ }
  process.exit(exitCode);
}

(async () => {
  if (!parentPort) throw new Error('service.cjs must run inside an Electron utilityProcess.');
  const entry = process.env.CAL_SERVICE_ENTRY;
  const dataDir = process.env.CAL_SERVICE_DATA_DIR;
  if (!entry || !dataDir) throw new Error('Missing service entry or data directory.');

  // Fail visibly if this Electron runtime cannot provide node:sqlite.
  try { await import('node:sqlite'); } catch {
    throw new Error(`node:sqlite is unavailable in this Electron utility runtime (Node ${process.versions.node}). The desktop service cannot start.`);
  }

  const { createApp } = await import(pathToFileURL(entry).href);
  app = await createApp({ port: 0, dataDir });
  await new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(0, '127.0.0.1', resolve);
  });
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  parentPort.postMessage({ type: 'ready', origin });

  // Seed demo profiles on first launch if no profiles exist
  try {
    const bootstrapRes = await fetch(`${origin}/api/bootstrap`);
    const bootstrap = await bootstrapRes.json();
    if (!bootstrap.profiles || bootstrap.profiles.length === 0) {
      await fetch(`${origin}/api/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    }
  } catch { /* best effort - user can add samples manually */ }

  parentPort.on('message', (event) => {
    if (event.data?.type === 'shutdown') shutdown(0);
  });
  process.once('SIGTERM', () => shutdown(0));
})().catch((error) => {
  try { parentPort?.postMessage({ type: 'error', message: String(error?.message || error) }); } catch { /* ignore */ }
  process.exit(1);
});