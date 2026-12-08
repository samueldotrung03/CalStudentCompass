import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, openSync, closeSync, lstatSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { validateAdvisorKnowledge, askAdvisor, deriveFollowUps } from './advisor.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 64 * 1024;
const DEFAULT_SETTINGS = {
  monitorUrl: 'http://127.0.0.1:5000', monitorConfigured: false,
  apiKey: '', autoSync: false, intervalMinutes: 30,
};
const INITIAL_HEALTH = { monitorStatus: 'not_configured', lastSyncAt: null, lastSyncError: null };
const CHANGE_NOTICE = 'Observed page change only; not a determination of effective law.';
const SYNC_ERROR = 'Monitor synchronization failed. Check the monitor address, API key, and service availability.';
const SNAPSHOT_TRUNCATION = '\n[Snapshot truncated; open the official source for the full text.]';

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (message) => { throw new RequestError(400, message); };
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
function shape(value, allowed) {
  if (!record(value) || Object.keys(value).some((key) => !allowed.includes(key))) bad('Invalid request fields.');
}
function text(value, label, max, required = false) {
  if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) {
    bad(`Invalid ${label}.`);
  }
  value = value.trim();
  if (required && !value) bad(`${label} is required.`);
  return value;
}
function choice(value, choices, label) {
  if (!choices.includes(value)) bad(`Invalid ${label}.`);
  return value;
}
function dateOnly(value, label, optional = false) {
  if (optional && value === '') return value;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) bad(`Invalid ${label}; use YYYY-MM-DD.`);
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1]) bad(`Invalid ${label}; use a real Gregorian date.`);
  return value;
}
function localDate(date = new Date()) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function relativeDate(days) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localDate(date);
}
function timestamp(value) {
  if (typeof value !== 'string' || value.length > 64 || !Number.isFinite(Date.parse(value))) throw new Error('Invalid adapter timestamp');
  return new Date(value).toISOString();
}
function identifier(value, label = 'ID') {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,199}$/.test(value)) bad(`Invalid ${label}.`);
  return value;
}
function bool(value, label) {
  if (typeof value !== 'boolean') bad(`Invalid ${label}.`);
  return value;
}
async function catalog(filename, supplied) {
  const items = supplied === undefined ? JSON.parse(await readFile(join(HERE, 'data', filename), 'utf8')) : supplied;
  if (!Array.isArray(items) || items.some((item) => !record(item) || typeof item.id !== 'string') || new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error(`Invalid ${filename} catalog`);
  }
  for (const item of items) identifier(item.id, 'catalog ID');
  return structuredClone(items);
}
function escapeCalendar(value) {
  return String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}
function foldCalendar(line) {
  const lines = [];
  let part = '';
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) { lines.push(part); part = ' '; size = 1; }
    part += char;
    size += bytes;
  }
  lines.push(part);
  return lines.join('\r\n');
}
async function jsonBody(req, allowEmpty = false) {
  const contentType = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json' && !(allowEmpty && contentType === undefined)) {
    throw new RequestError(415, 'Use Content-Type: application/json.');
  }
  if (Number(req.headers['content-length']) > MAX_BODY) throw new RequestError(413, 'Request body is too large.');
  const body = await new Promise((resolveBody, reject) => {
    const parts = [];
    let length = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      length += chunk.length;
      if (length > MAX_BODY) {
        if (!tooLarge) reject(new RequestError(413, 'Request body is too large.'));
        tooLarge = true;
        parts.length = 0;
      } else if (!tooLarge) parts.push(chunk);
    });
    req.on('end', () => { if (!tooLarge) resolveBody(Buffer.concat(parts).toString('utf8')); });
    req.on('error', () => reject(new RequestError(400, 'Unable to read request body.')));
    req.on('aborted', () => reject(new RequestError(400, 'Incomplete request body.')));
  });
  if (!body && allowEmpty) return {};
  if (contentType !== 'application/json') throw new RequestError(415, 'Use Content-Type: application/json.');
  try { return JSON.parse(body); } catch { bad('Invalid JSON body.'); }
}

// Construction is local-only. The caller explicitly listens on the returned server.
export async function createApp(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? 4173);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT');
  const sources = await catalog('sources.json', options.sources);
  const templates = await catalog('deadline-templates.json', options.templates);
  const advisorKnowledge = validateAdvisorKnowledge(options.advisorKnowledge === undefined
    ? JSON.parse(await readFile(join(HERE, 'data', 'advisor-knowledge.json'), 'utf8')) : options.advisorKnowledge);
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const dataDir = resolve(options.dataDir ?? process.env.ASSISTANT_DATA_DIR ?? join(homedir(), '.local', 'share', 'calstudent-assistant'));
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const dbPath = join(dataDir, 'assistant.sqlite');
  try { closeSync(openSync(dbPath, 'wx', 0o600)); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  if (!lstatSync(dbPath).isFile() || lstatSync(dbPath).isSymbolicLink()) throw new Error('Database must be a regular file');
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, data TEXT NOT NULL, is_demo INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS deadlines (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        data TEXT NOT NULL, is_demo INTEGER NOT NULL, created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS deadline_profile ON deadlines(profile_id);
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        data TEXT NOT NULL, is_demo INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS document_profile ON documents(profile_id);
      CREATE TABLE IF NOT EXISTS updates (
        id TEXT PRIMARY KEY, dedupe_key TEXT NOT NULL UNIQUE, data TEXT NOT NULL, is_demo INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS source_states (source_id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
  } catch (error) { db.close(); throw error; }
  const getMeta = (key, fallback) => {
    const row = db.prepare('SELECT value FROM metadata WHERE key = ?').get(key);
    return row ? JSON.parse(row.value) : structuredClone(fallback);
  };
  const setMeta = (key, value) => db.prepare('INSERT INTO metadata(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
  let settings = getMeta('settings', DEFAULT_SETTINGS);
  let health = getMeta('health', INITIAL_HEALTH);
  let adapter = options.monitorAdapter;
  let timer;
  let syncing = null;
  let closing = false;
  let closePromise;
  const transaction = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  const list = (table) => db.prepare(`SELECT data FROM ${table} ORDER BY rowid`).all().map((row) => JSON.parse(row.data));
  const find = (table, id) => {
    identifier(id);
    const row = db.prepare(`SELECT data FROM ${table} WHERE id = ?`).get(id);
    if (!row) throw new RequestError(404, 'Item not found.');
    return JSON.parse(row.data);
  };
  const publicSettings = () => ({
    monitorUrl: settings.monitorUrl, monitorConfigured: settings.monitorConfigured,
    apiKeyConfigured: Boolean(settings.apiKey), autoSync: settings.autoSync, intervalMinutes: settings.intervalMinutes,
  });
  const sourceStates = () => Object.fromEntries(db.prepare('SELECT source_id, data FROM source_states').all().map((row) => [row.source_id, JSON.parse(row.data)]));
  const bootstrap = () => {
    const states = sourceStates();
    const deadlines = list('deadlines');
    const documents = list('documents');
    const updates = list('updates');
    return {
      profiles: list('profiles'), deadlines, documents,
      sources: sources.map((source) => {
        const state = states[source.id];
        return state ? { ...source, monitoring: { status: state.status, lastCheckedAt: state.lastCheckedAt, error: state.error } } : source;
      }),
      templates, updates, advisorKnowledge, followUps: deriveFollowUps({ deadlines, documents, updates }),
      settings: publicSettings(), health: { ...health }, today: localDate(),
    };
  };
  const monitor = async () => {
    adapter ??= await import('./monitor.mjs');
    if (typeof adapter.validateMonitorUrl !== 'function' || typeof adapter.syncMonitor !== 'function') throw new Error('Monitor adapter is unavailable');
    return adapter;
  };
  function profileInput(body, existing) {
    shape(body, ['name', 'visaType', 'campus', 'sponsor', 'programEndDate', 'eadEndDate', 'dsoRecommendationDate', 'isDemo']);
    if ('isDemo' in body && body.isDemo !== (existing?.isDemo ?? false)) bad('Demo designation cannot be changed.');
    const value = { name: '', visaType: '', campus: '', sponsor: '', programEndDate: '', eadEndDate: '', dsoRecommendationDate: '', ...existing, ...body };
    const visaType = choice(value.visaType, ['F-1', 'J-1'], 'visa type');
    if (existing && visaType !== existing.visaType) {
      const incompatibleType = visaType === 'F-1' ? 'ds2019' : 'i20';
      if (db.prepare('SELECT data FROM documents WHERE profile_id = ?').all(existing.id).some((row) => JSON.parse(row.data).type === incompatibleType)) {
        bad(`Cannot change visa type while this profile has ${incompatibleType === 'i20' ? 'I-20' : 'DS-2019'} metadata. Move that metadata to a compatible profile before changing visa type. No records were changed.`);
      }
    }
    return {
      id: existing?.id ?? randomUUID(), name: text(value.name, 'name', 200, true),
      visaType, campus: text(value.campus, 'campus', 200, true),
      sponsor: text(value.sponsor, 'sponsor', 300), programEndDate: dateOnly(value.programEndDate, 'program end date', true),
      eadEndDate: dateOnly(value.eadEndDate, 'EAD end date', true),
      dsoRecommendationDate: dateOnly(value.dsoRecommendationDate, 'DSO recommendation date', true),
      isDemo: existing?.isDemo ?? false,
    };
  }
  function deadlineInput(body, existing) {
    shape(body, ['profileId', 'title', 'dueDate', 'kind', 'status', 'sourceId', 'note', 'isDemo']);
    const value = { kind: 'personal', status: 'pending', sourceId: null, note: '', ...existing, ...body };
    const profile = find('profiles', value.profileId);
    if (existing && existing.isDemo !== profile.isDemo) bad('Demo and non-demo data cannot be mixed.');
    if ('isDemo' in body && body.isDemo !== profile.isDemo) bad('Demo designation cannot be changed.');
    if (value.sourceId !== null && !sourceById.has(identifier(value.sourceId, 'source ID'))) bad('Unknown source ID.');
    return {
      id: existing?.id ?? randomUUID(), profileId: profile.id, title: text(value.title, 'title', 300, true),
      dueDate: dateOnly(value.dueDate, 'due date'), kind: choice(value.kind, ['personal', 'school', 'federal'], 'deadline kind'),
      status: choice(value.status, ['pending', 'completed'], 'deadline status'), sourceId: value.sourceId,
      note: text(value.note, 'note', 8000), isDemo: profile.isDemo,
    };
  }
  function documentInput(body, existing) {
    shape(body, ['profileId', 'type', 'status', 'expiresOn', 'reviewOn', 'note', 'isDemo']);
    const value = { status: 'not_started', expiresOn: '', reviewOn: '', note: '', ...existing, ...body };
    const profile = find('profiles', value.profileId);
    if (existing && existing.isDemo !== profile.isDemo) bad('Demo and non-demo data cannot be mixed.');
    if ('isDemo' in body && body.isDemo !== profile.isDemo) bad('Demo designation cannot be changed.');
    const type = choice(value.type, ['i20', 'ds2019', 'passport', 'visa', 'i94', 'ead', 'i797', 'sevis_receipt'], 'document type');
    if ((type === 'i20' && profile.visaType !== 'F-1') || (type === 'ds2019' && profile.visaType !== 'J-1')) {
      bad('I-20 metadata is for F-1 profiles; DS-2019 metadata is for J-1 profiles. This is not an eligibility assessment.');
    }
    return {
      id: existing?.id ?? randomUUID(), profileId: profile.id, type,
      status: choice(value.status, ['not_started', 'in_progress', 'on_file', 'needs_review'], 'document status'),
      expiresOn: dateOnly(value.expiresOn, 'expiration date', true), reviewOn: dateOnly(value.reviewOn, 'review date', true),
      note: text(value.note, 'note', 2000), isDemo: profile.isDemo,
    };
  }
  function saveDocument(value, insert = false) {
    if (insert) db.prepare('INSERT INTO documents(id, profile_id, data, is_demo) VALUES (?, ?, ?, ?)').run(value.id, value.profileId, JSON.stringify(value), Number(value.isDemo));
    else db.prepare('UPDATE documents SET profile_id = ?, data = ? WHERE id = ?').run(value.profileId, JSON.stringify(value), value.id);
    return value;
  }
  function saveProfile(value, insert = false) {
    if (insert) db.prepare('INSERT INTO profiles(id, data, is_demo) VALUES (?, ?, ?)').run(value.id, JSON.stringify(value), Number(value.isDemo));
    else db.prepare('UPDATE profiles SET data = ? WHERE id = ?').run(JSON.stringify(value), value.id);
    return value;
  }
  function saveDeadline(value, insert = false) {
    if (insert) db.prepare('INSERT INTO deadlines(id, profile_id, data, is_demo, created_at) VALUES (?, ?, ?, ?, ?)').run(value.id, value.profileId, JSON.stringify(value), Number(value.isDemo), new Date().toISOString());
    else db.prepare('UPDATE deadlines SET profile_id = ?, data = ? WHERE id = ?').run(value.profileId, JSON.stringify(value), value.id);
    return value;
  }
  function seedDemo() {
    if (!sources.length) throw new RequestError(409, 'A public source catalog is required for the simulated demo update.');
    transaction(() => {
      for (const [suffix, visaType, days] of [['f1', 'F-1', 7], ['j1', 'J-1', 14]]) {
        const id = `demo-profile-${suffix}`;
        const existingProfile = db.prepare('SELECT is_demo FROM profiles WHERE id = ?').get(id);
        if (existingProfile && !existingProfile.is_demo) throw new RequestError(409, 'A sample ID conflicts with non-demo data. No samples were added.');
        if (!existingProfile) {
          saveProfile({ id, name: `DEMO — Fictional ${visaType} Student`, visaType, campus: 'UC Berkeley', sponsor: 'DEMO — Fictional sponsor', programEndDate: '', eadEndDate: '', dsoRecommendationDate: '', isDemo: true }, true);
        }
        for (const type of suffix === 'f1' ? ['i20', 'passport'] : ['ds2019']) {
          const documentId = `demo-document-${suffix}-${type}`;
          const existingDocument = db.prepare('SELECT is_demo FROM documents WHERE id = ?').get(documentId);
          if (existingDocument && !existingDocument.is_demo) throw new RequestError(409, 'A sample ID conflicts with non-demo data. No samples were added.');
          if (!existingDocument) saveDocument({
            id: documentId, profileId: id, type, status: type === 'passport' ? 'on_file' : 'needs_review',
            expiresOn: type === 'passport' ? relativeDate(180) : '', reviewOn: relativeDate(days),
            note: 'DEMO — Fictional metadata only; no document or identifier is stored. These illustrative dates are personal planning examples, not legal deadlines or rules.', isDemo: true,
          }, true);
        }
        const deadlineId = `demo-deadline-${suffix}`;
        if (!db.prepare('SELECT id FROM deadlines WHERE id = ?').get(deadlineId)) {
          saveDeadline({ id: deadlineId, profileId: id, title: 'DEMO — Review your personal document checklist', dueDate: relativeDate(days), kind: 'personal', status: 'pending', sourceId: null, note: 'Fictional illustration. This relative date is not an immigration deadline or a legal rule.', isDemo: true }, true);
        }
      }
      const update = {
        id: 'demo-page-change', sourceId: sources[0].id, title: 'DEMO — Simulated public-page change',
        summary: `Fictional demonstration; no page was fetched. ${CHANGE_NOTICE}`,
        before: 'DEMO: Earlier illustrative page wording.', after: 'DEMO: Revised illustrative page wording.',
        detectedAt: new Date().toISOString(), status: 'unreviewed', policyType: 'unclassified', isDemo: true,
      };
      db.prepare('INSERT OR IGNORE INTO updates(id, dedupe_key, data, is_demo) VALUES (?, ?, ?, 1)').run(update.id, 'demo-page-change', JSON.stringify(update));
    });
  }
  function normalizeSync(result) {
    if (!record(result) || !Array.isArray(result.updates) || !record(result.sourceStates)) throw new Error('Invalid adapter result');
    const lastSyncAt = timestamp(result.lastSyncAt);
    const updates = result.updates.map((item) => {
      if (!record(item) || !sourceById.has(item.sourceId)) throw new Error('Invalid adapter source');
      const capped = (value, max, suffix = '') => {
        if (typeof value !== 'string') return '';
        const redacted = settings.apiKey ? value.replaceAll(settings.apiKey, '[redacted]') : value;
        return redacted.length > max ? redacted.slice(0, max - suffix.length) + suffix : redacted;
      };
      const detectedAt = timestamp(item.detectedAt);
      const before = capped(item.before, 16000, SNAPSHOT_TRUNCATION);
      const after = capped(item.after, 16000, SNAPSHOT_TRUNCATION);
      const title = capped(item.title, 300) || 'Observed public-page change';
      const identity = typeof item.id === 'string' && item.id.length > 0 ? [item.sourceId, item.id] : [item.sourceId, detectedAt, before, after, title];
      const dedupeKey = createHash('sha256').update(JSON.stringify(identity)).digest('hex');
      const value = {
        id: `update-${dedupeKey}`, sourceId: item.sourceId, title,
        summary: `${CHANGE_NOTICE} ${capped(item.summary, 1800)}`.trim(), before, after,
        detectedAt, status: 'unreviewed', policyType: 'unclassified', isDemo: false,
      };
      return { dedupeKey, value };
    });
    const states = Object.entries(result.sourceStates).map(([sourceId, state]) => {
      if (!sourceById.has(sourceId) || !record(state)) throw new Error('Invalid adapter state');
      const watchId = state.watchId == null ? null : String(state.watchId).slice(0, 300);
      const lastTimestamp = state.lastTimestamp == null ? null : state.lastTimestamp;
      if (!['string', 'number'].includes(typeof lastTimestamp) && lastTimestamp !== null) throw new Error('Invalid monitor timestamp');
      return [sourceId, {
        watchId, lastTimestamp: typeof lastTimestamp === 'string' ? lastTimestamp.slice(0, 100) : lastTimestamp,
        lastCheckedAt: state.lastCheckedAt == null ? null : timestamp(state.lastCheckedAt),
        status: ['ok', 'pending', 'connected', 'error', 'unknown'].includes(state.status) ? state.status : 'unknown',
        // Adapter diagnostics can include credentials. Persist only a safe, useful notice.
        error: state.error ? 'Source check failed. Check monitor availability and configuration.' : null,
      }];
    });
    return { updates, states, lastSyncAt };
  }
  async function runSync() {
    if (!settings.monitorConfigured) throw new RequestError(400, 'Configure the local monitor before syncing.');
    if (syncing) throw new RequestError(409, 'A monitor sync is already in progress.');
    if (closing) throw new RequestError(503, 'The server is shutting down.');
    syncing = (async () => {
      try {
        const implementation = await monitor();
        const result = normalizeSync(await implementation.syncMonitor({
          baseUrl: settings.monitorUrl, apiKey: settings.apiKey,
          sources: structuredClone(sources), previousState: sourceStates(),
        }));
        const failed = result.states.filter(([, state]) => state.status === 'error').length;
        const successful = result.states.some(([, state]) => state.status === 'ok' || state.status === 'connected');
        const pending = result.states.filter(([, state]) => state.status === 'pending').length;
        const nextHealth = {
          monitorStatus: failed || !successful ? 'error' : 'connected',
          lastSyncAt: successful ? result.lastSyncAt : health.lastSyncAt,
          lastSyncError: failed
            ? `${failed} of ${result.states.length} sources failed. Review Official sources for details.`
            : !successful ? 'Sources are awaiting their first successful monitor check.'
              : pending ? `${pending} of ${result.states.length} sources are awaiting their first successful monitor check.` : null,
        };
        const added = transaction(() => {
          let count = 0;
          for (const { value, dedupeKey } of result.updates) {
            count += Number(db.prepare('INSERT OR IGNORE INTO updates(id, dedupe_key, data, is_demo) VALUES (?, ?, ?, 0)').run(value.id, dedupeKey, JSON.stringify(value)).changes);
          }
          for (const [sourceId, state] of result.states) {
            db.prepare('INSERT INTO source_states(source_id, data) VALUES (?, ?) ON CONFLICT(source_id) DO UPDATE SET data = excluded.data').run(sourceId, JSON.stringify(state));
          }
          setMeta('health', nextHealth);
          return count;
        });
        health = nextHealth;
        return { added, health: { ...health } };
      } catch {
        health = { ...health, monitorStatus: 'error', lastSyncError: SYNC_ERROR };
        setMeta('health', health);
        throw new RequestError(502, SYNC_ERROR);
      }
    })();
    try { return await syncing; } finally { syncing = null; }
  }
  function schedule() {
    clearTimeout(timer);
    if (!closing && settings.autoSync === true && settings.monitorConfigured) {
      timer = setTimeout(async () => {
        try { await runSync(); } catch { /* Health records failures; never log secrets. */ }
        schedule();
      }, settings.intervalMinutes * 60_000);
      timer.unref();
    }
  }
  async function updateSettings(body) {
    shape(body, ['monitorUrl', 'apiKey', 'clearApiKey', 'autoSync', 'intervalMinutes']);
    if (syncing) throw new RequestError(409, 'Wait for the current monitor sync before changing settings.');
    const original = settings;
    const next = { ...settings };
    if ('autoSync' in body) next.autoSync = bool(body.autoSync, 'auto sync');
    if ('intervalMinutes' in body) {
      if (!Number.isInteger(body.intervalMinutes) || body.intervalMinutes < 1 || body.intervalMinutes > 10080) bad('Interval must be an integer from 1 to 10080 minutes.');
      next.intervalMinutes = body.intervalMinutes;
    }
    if ('clearApiKey' in body) bool(body.clearApiKey, 'clear API key');
    if ('apiKey' in body) {
      const key = text(body.apiKey, 'API key', 4096);
      if (/[\r\n]/.test(body.apiKey) || (key && !/^[\x21-\x7e]+$/.test(key))) bad('Invalid API key.');
      if (body.clearApiKey && key) bad('Do not supply and clear an API key together.');
      if (key) { next.apiKey = key; next.monitorConfigured = true; }
    }
    if (body.clearApiKey) next.apiKey = '';
    if ('monitorUrl' in body) {
      const raw = text(body.monitorUrl, 'monitor URL', 2048, true);
      try {
        const implementation = await monitor();
        next.monitorUrl = await implementation.validateMonitorUrl(raw);
        const parsed = new URL(next.monitorUrl);
        if (!['http:', 'https:'].includes(parsed.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Unsafe URL');
      } catch { bad('Invalid monitor URL. Use a loopback HTTP(S) address without credentials, query, or fragment.'); }
      next.monitorConfigured = true;
    }
    // Validation can yield; never overwrite a concurrent settings save or sync.
    if (syncing) throw new RequestError(409, 'Wait for the current monitor sync before changing settings.');
    if (settings !== original) throw new RequestError(409, 'Settings changed during validation. Reload and retry.');
    const changedMonitor = next.monitorUrl !== settings.monitorUrl;
    const nextHealth = changedMonitor ? { ...health, monitorStatus: 'not_configured', lastSyncError: null } : health;
    transaction(() => {
      setMeta('settings', next);
      if (changedMonitor) db.exec('DELETE FROM source_states');
      setMeta('health', nextHealth);
    });
    settings = next;
    health = nextHealth;
    schedule();
    return { settings: publicSettings(), health: { ...health } };
  }
  function calendar(profileId) {
    if (profileId !== null) find('profiles', profileId);
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CalStudent Assistant//Manual deadlines//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    const rows = profileId === null
      ? db.prepare('SELECT data, created_at FROM deadlines ORDER BY id').all()
      : db.prepare('SELECT data, created_at FROM deadlines WHERE profile_id = ? ORDER BY id').all(profileId);
    for (const row of rows) {
      const item = JSON.parse(row.data);
      if (item.status !== 'pending') continue;
      const stamp = row.created_at.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      lines.push('BEGIN:VEVENT', `UID:${item.id}@calstudent-assistant.local`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${item.dueDate.replaceAll('-', '')}`,
        `SUMMARY:${escapeCalendar(item.title)}`,
        `DESCRIPTION:${escapeCalendar(`Manually confirmed task; not an automatically derived legal deadline.\n${item.note}`)}`,
        'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return `${lines.map(foldCalendar).join('\r\n')}\r\n`;
  }
  function send(res, status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(value));
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      if (closing) throw new RequestError(503, 'The server is shutting down.');
      const boundPort = server.address()?.port;
      const hosts = ['127.0.0.1', 'localhost', '[::1]'].flatMap((host) => boundPort === 80 ? [host, `${host}:80`] : [`${host}:${boundPort}`]);
      if (!hosts.includes(req.headers.host)) throw new RequestError(403, 'Unexpected Host header.');
      const origin = new URL(`http://${req.headers.host}`).origin;
      if ((req.headers.origin !== undefined && req.headers.origin !== origin) || req.headers['sec-fetch-site'] === 'cross-site') {
        throw new RequestError(403, 'Cross-origin requests are not allowed.');
      }
      const url = new URL(req.url, origin);
      if (url.origin !== origin) throw new RequestError(403, 'Unexpected request origin.');
      const path = url.pathname;
      const method = req.method;
      if (path === '/api/bootstrap' && method === 'GET') return send(res, 200, bootstrap());
      if (path === '/api/calendar.ics' && method === 'GET') {
        const output = calendar(url.searchParams.get('profileId'));
        res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="calstudent-deadlines.ics"' });
        return res.end(output);
      }
      if (path === '/api/advisor/ask' && method === 'POST') {
        const body = await jsonBody(req);
        shape(body, ['question', 'profileId']);
        const question = text(body.question, 'question', 1000, true);
        const profile = body.profileId === null ? null : find('profiles', body.profileId);
        return send(res, 200, askAdvisor(question, profile, advisorKnowledge));
      }
      if (path === '/api/settings' && method === 'POST') return send(res, 200, await updateSettings(await jsonBody(req)));
      if (path === '/api/sync' && method === 'POST') {
        shape(await jsonBody(req, true), []);
        return send(res, 200, await runSync());
      }
      if (path === '/api/demo' && method === 'POST') {
        shape(await jsonBody(req, true), []);
        seedDemo();
        return send(res, 200, bootstrap());
      }
      if (path === '/api/demo/clear' && method === 'POST') {
        shape(await jsonBody(req, true), []);
        transaction(() => {
          db.exec('DELETE FROM documents WHERE is_demo = 1; DELETE FROM deadlines WHERE is_demo = 1; DELETE FROM updates WHERE is_demo = 1; DELETE FROM profiles WHERE is_demo = 1;');
        });
        return send(res, 200, bootstrap());
      }
      if (path === '/api/profiles' && method === 'POST') return send(res, 201, saveProfile(profileInput(await jsonBody(req)), true));
      if (path === '/api/deadlines' && method === 'POST') return send(res, 201, saveDeadline(deadlineInput(await jsonBody(req)), true));
      if (path === '/api/documents' && method === 'POST') return send(res, 201, saveDocument(documentInput(await jsonBody(req)), true));
      const match = /^\/api\/(profiles|deadlines|documents|updates)\/([^/]+)$/.exec(path);
      if (match) {
        const [, table, id] = match;
        if (method === 'PATCH') {
          const body = await jsonBody(req);
          // Read, validate and save without yielding to another mutation.
          const existing = find(table, id);
          if (table === 'profiles') return send(res, 200, saveProfile(profileInput(body, existing)));
          if (table === 'deadlines') return send(res, 200, saveDeadline(deadlineInput(body, existing)));
          if (table === 'documents') return send(res, 200, saveDocument(documentInput(body, existing)));
          shape(body, ['status']);
          existing.status = choice(body.status, ['reviewed', 'unreviewed'], 'review status');
          db.prepare('UPDATE updates SET data = ? WHERE id = ?').run(JSON.stringify(existing), id);
          return send(res, 200, existing);
        }
        if (method === 'DELETE' && table !== 'updates') {
          shape(await jsonBody(req, true), []);
          find(table, id);
          db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
          return send(res, 200, { deleted: true });
        }
        find(table, id);
        throw new RequestError(405, 'Method not allowed.');
      }
      const assets = { '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/locales.mjs': ['locales.mjs', 'text/javascript; charset=utf-8'], '/styles.css': ['styles.css', 'text/css; charset=utf-8'], '/geist-latin-variable.woff2': ['geist-latin-variable.woff2', 'font/woff2'], '/Geist-OFL.txt': ['Geist-OFL.txt', 'text/plain; charset=utf-8'] };
      if (Object.hasOwn(assets, path) && (method === 'GET' || method === 'HEAD')) {
        // Do not expose the locale module through URL-normalized dot-path aliases.
        if (path === '/locales.mjs' && req.url.split('?')[0] !== path) throw new RequestError(404, 'Route not found.');
        const [name, contentType] = assets[path];
        let contents;
        try {
          const root = await realpath(join(HERE, 'public'));
          const asset = await realpath(join(root, name));
          if (dirname(asset) !== root) throw new Error('Unsafe static path');
          contents = await readFile(asset);
        } catch { throw new RequestError(404, 'Static asset not found.'); }
        res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': contents.length });
        return res.end(method === 'HEAD' ? undefined : contents);
      }
      throw new RequestError(404, 'Route not found.');
    } catch (error) {
      if (!res.headersSent && !res.destroyed) {
        send(res, error instanceof RequestError ? error.status : 500, {
          error: error instanceof RequestError ? error.message : 'The request could not be completed.',
          ...(error instanceof RequestError && error.status === 502 ? { health: { ...health } } : {}),
        });
      } else if (!res.destroyed) res.end();
      req.resume();
    }
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 1000;
  server.maxHeadersCount = 50;
  schedule();
  function close() {
    if (closePromise) return closePromise;
    closing = true;
    clearTimeout(timer);
    closePromise = (async () => {
      await new Promise((done) => {
        if (!server.listening) return done();
        server.close(() => done());
        server.closeIdleConnections();
      });
      if (syncing) { try { await syncing; } catch { /* Already recorded safely. */ } }
      db.close();
    })();
    return closePromise;
  }
  return { server, close, port };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const app = await createApp();
    app.server.on('error', async () => {
      console.error('Unable to start the local assistant. Check the port and local data directory.');
      await app.close();
      process.exitCode = 1;
    });
    app.server.listen(app.port, '127.0.0.1', () => {
      console.log(`Local assistant: http://127.0.0.1:${app.server.address().port}`);
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await app.close(); });
  } catch {
    console.error('Unable to initialize the local assistant. Check its catalogs and local data directory.');
    process.exitCode = 1;
  }
}
