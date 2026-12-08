#!/usr/bin/env node
// Saves what the local app shows today into snapshot/snapshot.json, so the
// website prototype can show the same screens without a server.
//
// It works on a COPY of the local database; your real data is never changed.
// Settings, API keys, connector tokens, calendar events and email messages are
// left out on purpose: everything in the snapshot becomes public once deployed.
//
//   node export-snapshot.mjs                # your local profile + built-in sample profiles
//   node export-snapshot.mjs --no-samples   # only your local profile
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../companion/server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const withSamples = !process.argv.includes('--no-samples');
const sourceDir = process.env.ASSISTANT_DATA_DIR ?? join(homedir(), '.local', 'share', 'calstudent-assistant');
const sourceDb = join(sourceDir, 'assistant.sqlite');

const workDir = mkdtempSync(join(tmpdir(), 'compass-snapshot-'));
if (existsSync(sourceDb)) copyFileSync(sourceDb, join(workDir, 'assistant.sqlite'));
else console.warn(`No local database at ${sourceDb}; the snapshot will start empty.`);

const app = await createApp({ dataDir: workDir, port: 0 });
await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${app.server.address().port}`;
const call = async (path, method = 'GET') => {
  const response = await fetch(base + path, method === 'GET' ? {} : { method, headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!response.ok) throw new Error(`${method} ${path} → HTTP ${response.status}`);
  return path.split('?')[0].endsWith('.ics') ? response.text() : response.json();
};

try {
  if (withSamples) await call('/api/demo', 'POST');
  const bootstrap = await call('/api/bootstrap');
  // Never publish local service settings.
  bootstrap.settings = { monitorUrl: 'http://127.0.0.1:5000', monitorConfigured: false, apiKeyConfigured: false, autoSync: false, intervalMinutes: 30 };
  bootstrap.health = { monitorStatus: 'not_configured', lastSyncAt: null, lastSyncError: null };

  const connectors = await call('/api/connectors');
  for (const connector of Object.values(connectors)) {
    connector.enabled = false;
    connector.status = 'disconnected';
    if ('events' in connector) connector.events = [];
    if ('messages' in connector) connector.messages = [];
    if ('hasToken' in connector) connector.hasToken = false;
    if ('error' in connector) connector.error = null;
  }

  const calendars = { all: await call('/api/calendar.ics') };
  for (const profile of bootstrap.profiles) {
    calendars[profile.id] = await call(`/api/calendar.ics?profileId=${encodeURIComponent(profile.id)}`);
  }

  mkdirSync(join(HERE, 'snapshot'), { recursive: true });
  const out = join(HERE, 'snapshot', 'snapshot.json');
  writeFileSync(out, JSON.stringify({ savedAt: new Date().toISOString(), bootstrap, connectors, calendars }, null, 2));
  console.log(`Saved ${out}`);
  console.log(`  profiles: ${bootstrap.profiles.map((p) => `${p.name}${p.isDemo ? ' (sample)' : ''}`).join(', ')}`);
  console.log(`  deadlines: ${bootstrap.deadlines.length} · documents: ${bootstrap.documents.length} · updates: ${bootstrap.updates.length}`);
  console.log('Review this file before deploying: everything in it will be public.');
} finally {
  await app.close();
  rmSync(workDir, { recursive: true, force: true });
}
