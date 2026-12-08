import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm, stat, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createApp } from './server.mjs';

const SOURCES = [{
  id: 'berkeley-guidance', title: 'Campus public guidance', url: 'https://internationaloffice.berkeley.edu/',
  authority: 'campus', agency: 'Berkeley International Office', campus: 'UC Berkeley',
  visaTypes: ['F-1', 'J-1'], topics: ['advising'], verifiedAt: null,
  verificationStatus: 'needs_review', notes: 'A test source, not legal advice.', kind: 'guidance',
}];
const TEMPLATES = [{
  id: 'manual-checklist', title: 'Confirm a personal task', visaType: 'F-1', kind: 'personal',
  description: 'Choose and confirm your own date.', sourceId: SOURCES[0].id, requiresConfirmation: true,
}];
const PROFILE = { name: 'Real Student', visaType: 'F-1', campus: 'UC Berkeley', sponsor: 'Campus sponsor' };
const KEY = 'PRIVATE-TEST-KEY-do-not-return';
function validateMonitorUrl(raw) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password || url.search || url.hash) throw new Error('Unsafe monitor');
  return url.href.replace(/\/$/, '');
}
function monitorResult(overrides = {}) {
  return {
    updates: [{
      id: 'stable-observed-change', sourceId: SOURCES[0].id, title: 'Page wording changed',
      summary: 'Review the observed page wording.', before: 'Earlier wording.', after: 'Later wording.',
      detectedAt: '2026-01-02T12:30:00Z', status: 'unreviewed', policyType: 'unclassified', isDemo: false,
    }],
    sourceStates: { [SOURCES[0].id]: {
      watchId: 'watch-123', lastTimestamp: 1767357000, lastCheckedAt: '2026-01-02T12:30:00Z', status: 'connected', error: null,
    } }, lastSyncAt: '2026-01-02T12:30:00Z', ...overrides,
  };
}
async function fixture(t, options = {}) {
  const root = await mkdtemp(join(tmpdir(), 'calstudent-server-test-'));
  const dataDir = join(root, 'private', 'store');
  const apps = [];
  t.after(async () => {
    try { for (const app of apps) await app.close(); }
    finally { await rm(root, { recursive: true, force: true }); }
  });
  async function start(extra = {}) {
    const app = await createApp({
      port: 0, sources: SOURCES, templates: TEMPLATES,
      monitorAdapter: { validateMonitorUrl, syncMonitor: async () => monitorResult() },
      ...options, ...extra, dataDir,
    });
    apps.push(app);
    assert.equal(app.server.listening, false, 'Factory does not start a production listener');
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    const port = app.server.address().port;
    const origin = `http://127.0.0.1:${port}`;
    const request = async (path, { method = 'GET', body, headers = {}, rawBody } = {}) => {
      const response = await fetch(`${origin}${path}`, {
        method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
      });
      const raw = await response.text();
      let json;
      try { json = JSON.parse(raw); } catch { /* Calendar or static response. */ }
      return { status: response.status, headers: response.headers, raw, json };
    };
    const profile = async (body = {}) => {
      const result = await request('/api/profiles', { method: 'POST', body: { ...PROFILE, ...body } });
      assert.equal(result.status, 201, result.raw);
      return result.json;
    };
    const deadline = async (profileId, body = {}) => {
      const result = await request('/api/deadlines', { method: 'POST', body: { profileId, title: 'Manually confirmed task', dueDate: '2028-02-29', ...body } });
      assert.equal(result.status, 201, result.raw);
      return result.json;
    };
    return { app, request, profile, deadline, port, origin, dataDir, start };
  }
  return start();
}
function rawRequest(port, { path = '/api/bootstrap', method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, raw: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end(body);
  });
}
const post = (body) => ({ method: 'POST', body });

test('bootstrap is empty, catalog-backed, local-date based, and safe by default', async (t) => {
  let calls = 0;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => { calls++; return monitorResult(); } } });
  const { status, json, headers } = await f.request('/api/bootstrap');
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json).sort(), ['deadlines', 'health', 'profiles', 'settings', 'sources', 'templates', 'today', 'updates']);
  for (const key of ['profiles', 'deadlines', 'updates']) assert.deepEqual(json[key], []);
  assert.deepEqual(json.sources, SOURCES);
  assert.deepEqual(json.templates, TEMPLATES);
  assert.deepEqual(json.settings, { monitorUrl: 'http://127.0.0.1:5000', monitorConfigured: false, apiKeyConfigured: false, autoSync: false, intervalMinutes: 30 });
  assert.deepEqual(json.health, { monitorStatus: 'not_configured', lastSyncAt: null, lastSyncError: null });
  const now = new Date();
  assert.equal(json.today, `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  assert.equal(calls, 0);
  assert.equal(headers.get('access-control-allow-origin'), null);
  assert.equal(headers.get('cache-control'), 'no-store');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
});

test('profile CRUD is bounded and deleting one profile removes only its deadlines', async (t) => {
  const f = await fixture(t);
  const first = await f.profile({ programEndDate: '2028-02-29', eadEndDate: '', dsoRecommendationDate: '2028-01-01' });
  const second = await f.profile({ name: 'Another Student', visaType: 'J-1' });
  assert.equal(first.isDemo, false);
  assert.equal(first.programEndDate, '2028-02-29');
  const one = await f.deadline(first.id);
  const two = await f.deadline(second.id, { kind: 'school', sourceId: SOURCES[0].id });
  const edited = await f.request(`/api/profiles/${first.id}`, { method: 'PATCH', body: { name: 'Updated name', visaType: 'J-1', programEndDate: '' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.json.name, 'Updated name');
  assert.equal(edited.json.visaType, 'J-1');
  assert.equal(edited.json.campus, PROFILE.campus);
  assert.equal(edited.json.programEndDate, '');
  assert.equal((await f.request(`/api/profiles/${first.id}`, { method: 'DELETE' })).status, 200);
  const boot = (await f.request('/api/bootstrap')).json;
  assert.deepEqual(boot.profiles.map((row) => row.id), [second.id]);
  assert.deepEqual(boot.deadlines.map((row) => row.id), [two.id]);
  assert.equal((await f.request(`/api/deadlines/${one.id}`, { method: 'PATCH', body: { status: 'completed' } })).status, 404);
});

test('deadline CRUD stores manual dates without deriving additional tasks', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const row = await f.deadline(owner.id, { note: 'Confirmed by me.', kind: 'federal' });
  assert.deepEqual(row, { id: row.id, profileId: owner.id, title: 'Manually confirmed task', dueDate: '2028-02-29', kind: 'federal', status: 'pending', sourceId: null, note: 'Confirmed by me.', isDemo: false });
  let result = await f.request(`/api/deadlines/${row.id}`, { method: 'PATCH', body: { dueDate: '2030-01-01', status: 'completed', sourceId: SOURCES[0].id, title: 'Edited by user' } });
  assert.equal(result.status, 200);
  assert.equal(result.json.dueDate, '2030-01-01');
  assert.equal(result.json.status, 'completed');
  assert.equal(result.json.note, 'Confirmed by me.');
  assert.equal((await f.request('/api/bootstrap')).json.deadlines.length, 1);
  result = await f.request(`/api/deadlines/${row.id}`, { method: 'DELETE', body: {} });
  assert.deepEqual(result.json, { deleted: true });
  assert.deepEqual((await f.request('/api/bootstrap')).json.deadlines, []);
});

test('validates Gregorian dates including leap-century exceptions, types, and required fields', async (t) => {
  const f = await fixture(t);
  for (const value of ['2023-02-29', '1900-02-29', '2100-02-29', '2024-02-30', '2024-04-31', '0000-01-01', '2024-00-01', '2024-13-01', '2024-01-00', '2024-1-01', '2024-01-01T00:00:00Z', null, 20240101]) {
    assert.equal((await f.request('/api/profiles', post({ ...PROFILE, programEndDate: value }))).status, 400, String(value));
  }
  for (const value of ['2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31', '']) {
    assert.equal((await f.request('/api/profiles', post({ ...PROFILE, programEndDate: value }))).status, 201, value);
  }
  for (const fields of [{ name: ' ' }, { campus: '' }, { visaType: 'H-1B' }, { name: 2 }, { sponsor: null }, { name: 'x'.repeat(201) }, { unexpected: true }, { isDemo: true }]) {
    assert.equal((await f.request('/api/profiles', post({ ...PROFILE, ...fields }))).status, 400, JSON.stringify(fields));
  }
  const owner = await f.profile();
  for (const fields of [{ dueDate: '' }, { dueDate: '2027-02-29' }, { dueDate: null }, { kind: 'inferred' }, { status: 'overdue' }, { title: ' ' }, { note: 'x'.repeat(8001) }, { isDemo: true }, { __unexpected: true }]) {
    assert.equal((await f.request('/api/deadlines', post({ profileId: owner.id, title: 'Task', dueDate: '2028-02-29', ...fields }))).status, 400, JSON.stringify(fields));
  }
});

test('rejects missing or malformed foreign IDs and unsupported body shapes without partial writes', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  assert.equal((await f.request('/api/deadlines', post({ profileId: 'missing', title: 'Task', dueDate: '2028-01-01' }))).status, 404);
  assert.equal((await f.request('/api/deadlines', post({ profileId: owner.id, title: 'Task', dueDate: '2028-01-01', sourceId: 'missing' }))).status, 400);
  for (const id of ['bad%20id', 'bad%27id', '%00', 'x'.repeat(201)]) {
    assert.equal((await f.request(`/api/profiles/${id}`, { method: 'PATCH', body: { name: 'Bad' } })).status, 400);
  }
  for (const body of [null, [], 'text', 12, { id: 'my-id', ...PROFILE }]) {
    assert.equal((await f.request('/api/profiles', post(body))).status, 400);
  }
  const polluted = await f.request('/api/profiles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, rawBody: '{"__proto__":{"polluted":true},"name":"x","visaType":"F-1","campus":"x"}' });
  assert.equal(polluted.status, 400);
  assert.equal({}.polluted, undefined);
  const row = await f.deadline(owner.id);
  const badPatch = await f.request(`/api/deadlines/${row.id}`, { method: 'PATCH', body: { profileId: 'missing', title: 'Must not persist' } });
  assert.equal(badPatch.status, 404);
  assert.equal((await f.request('/api/bootstrap')).json.deadlines[0].title, row.title);
  assert.equal((await f.request('/api/updates/missing', { method: 'PATCH', body: { status: 'reviewed' } })).status, 404);
  assert.equal((await f.request('/api/profiles')).status, 404);
});

test('enforces loopback Host and exact same-origin even without an API token', async (t) => {
  const f = await fixture(t);
  for (const host of ['evil.example', `127.0.0.1.evil.example:${f.port}`, `localhost:${f.port + 1}`, '0.0.0.0', `user@127.0.0.1:${f.port}`, '127.0.0.1']) {
    assert.equal((await rawRequest(f.port, { headers: { Host: host } })).status, 403, host);
  }
  for (const host of [`127.0.0.1:${f.port}`, `localhost:${f.port}`, `[::1]:${f.port}`]) {
    assert.equal((await rawRequest(f.port, { headers: { Host: host } })).status, 200, host);
  }
  for (const origin of ['https://evil.example', 'null', `http://localhost:${f.port}`, `${f.origin}/`, 'https://127.0.0.1']) {
    const result = await f.request('/api/profiles', { ...post(PROFILE), headers: { Origin: origin } });
    assert.equal(result.status, 403, origin);
    assert.equal(result.headers.get('access-control-allow-origin'), null);
  }
  assert.equal((await f.request('/api/profiles', { ...post(PROFILE), headers: { Origin: f.origin } })).status, 201);
  assert.equal((await f.request('/api/demo', { method: 'POST', headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal((await f.request('/api/bootstrap', { headers: { Origin: 'https://evil.example' } })).status, 403);
  const absolute = await rawRequest(f.port, { path: 'http://evil.example/api/bootstrap' });
  assert.equal(absolute.status, 403);
  assert.equal((await f.request('/api/profiles', { method: 'OPTIONS' })).status, 404);
});

test('bounds bodies, rejects non-JSON writes, and permits empty demo/sync commands', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.request('/api/profiles', { method: 'POST', rawBody: JSON.stringify(PROFILE), headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await f.request('/api/profiles', { method: 'POST' })).status, 415);
  assert.equal((await f.request('/api/profiles', { method: 'POST', rawBody: '{not json', headers: { 'Content-Type': 'application/json' } })).status, 400);
  assert.equal((await f.request('/api/profiles', post({ ...PROFILE, name: 'x'.repeat(70_000) }))).status, 413);
  const chunked = await rawRequest(f.port, { path: '/api/profiles', method: 'POST', headers: { 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' }, body: JSON.stringify({ ...PROFILE, name: 'x'.repeat(70_000) }) });
  assert.equal(chunked.status, 413);
  assert.equal((await f.request('/api/demo', { method: 'POST' })).status, 200);
  assert.equal((await f.request('/api/demo/clear', post({})) ).status, 200);
  assert.equal((await f.request('/api/sync', { method: 'POST' })).status, 400, 'Unconfigured is a useful JSON error, not a parse failure');
  assert.equal((await f.request('/api/demo', post({ unexpected: true }))).status, 400);
});

test('calendar exports only pending own dates with stable UID, CRLF escaping, and UTF-8 folding', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const other = await f.profile({ name: 'Other' });
  const title = 'Manual, review; \\ notes\r\nBEGIN:VEVENT\n' + '学'.repeat(70);
  const pending = await f.deadline(owner.id, { title, note: 'Line 1\r\nEND:VCALENDAR\rInjected:yes,semicolon;backslash\\' });
  const completed = await f.deadline(owner.id, { status: 'completed' });
  const separate = await f.deadline(other.id);
  const result = await f.request(`/api/calendar.ics?profileId=${owner.id}`);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('content-type'), 'text/calendar; charset=utf-8');
  assert.match(result.headers.get('content-disposition'), /^attachment; filename="[^"\r\n]+\.ics"$/);
  assert.match(result.raw, /DTSTART;VALUE=DATE:20280229\r\n/);
  assert.match(result.raw, new RegExp(`UID:${pending.id}@calstudent-assistant\\.local\\r\\n`));
  assert.ok(!result.raw.includes(completed.id));
  assert.ok(!result.raw.includes(separate.id));
  assert.equal(result.raw.split('BEGIN:VEVENT\r\n').length - 1, 1);
  assert.equal(result.raw.split('END:VCALENDAR\r\n').length - 1, 1);
  const unfolded = result.raw.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:Manual\\, review\\; \\\\ notes\\nBEGIN:VEVENT\\n'));
  assert.ok(unfolded.includes('Line 1\\nEND:VCALENDAR\\nInjected:yes\\,semicolon\\;backslash\\\\'));
  for (const line of result.raw.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(!result.raw.replaceAll('\r\n', '').includes('\n'));
  assert.equal((await f.request(`/api/calendar.ics?profileId=${owner.id}`)).raw, result.raw);
  const all = await f.request('/api/calendar.ics');
  assert.equal(all.status, 200);
  assert.ok(all.raw.includes(pending.id));
  assert.ok(all.raw.includes(separate.id));
  assert.ok(!all.raw.includes(completed.id));
  assert.equal((await f.request('/api/calendar.ics?profileId=')).status, 400);
  assert.equal((await f.request('/api/calendar.ics?profileId=missing')).status, 404);
});

test('calendar date-only output does not shift across time zones or century leap days', async (t) => {
  const previous = process.env.TZ;
  t.after(() => { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; });
  const f = await fixture(t);
  const owner = await f.profile();
  await f.deadline(owner.id, { dueDate: '2000-02-29' });
  for (const zone of ['Pacific/Honolulu', 'Pacific/Kiritimati', 'America/Los_Angeles']) {
    process.env.TZ = zone;
    const result = await f.request(`/api/calendar.ics?profileId=${owner.id}`);
    assert.match(result.raw, /DTSTART;VALUE=DATE:20000229\r\n/);
    assert.ok(!result.raw.includes('TZID'));
  }
});

test('demo seeding is unmistakably fictional, idempotent, offline, and clear preserves real rows', async (t) => {
  let calls = 0;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => { calls++; return monitorResult(); } } });
  const real = await f.profile();
  const task = await f.deadline(real.id);
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  const first = await f.request('/api/demo', post({}));
  assert.equal(first.status, 200);
  const demos = first.json.profiles.filter((row) => row.isDemo);
  assert.equal(demos.length, 2);
  assert.deepEqual(demos.map((row) => row.visaType).sort(), ['F-1', 'J-1']);
  for (const row of demos) { assert.match(row.name, /DEMO.*Fictional/); assert.equal(row.campus, 'UC Berkeley'); }
  for (const row of first.json.deadlines.filter((row) => row.isDemo)) {
    assert.match(row.title, /^DEMO/);
    assert.equal(row.kind, 'personal');
    assert.ok(row.dueDate > first.json.today);
    assert.match(row.note, /not an immigration deadline/);
  }
  assert.equal(first.json.updates.length, 1);
  assert.equal(first.json.updates[0].isDemo, true);
  assert.match(first.json.updates[0].summary, /no page was fetched/);
  const second = await f.request('/api/demo', { method: 'POST' });
  for (const key of ['profiles', 'deadlines', 'updates']) assert.deepEqual(second.json[key], first.json[key]);
  assert.equal(calls, 0);
  const demoTask = await f.deadline(demos[0].id);
  assert.equal(demoTask.isDemo, true);
  assert.equal((await f.request(`/api/deadlines/${task.id}`, { method: 'PATCH', body: { profileId: demos[0].id } })).status, 400);
  assert.equal((await f.request(`/api/deadlines/${demoTask.id}`, { method: 'PATCH', body: { profileId: real.id } })).status, 400);
  await f.request('/api/sync', post({}));
  const clear = await f.request('/api/demo/clear', { method: 'POST' });
  assert.deepEqual(clear.json.profiles, [real]);
  assert.deepEqual(clear.json.deadlines, [task]);
  assert.equal(clear.json.updates.length, 1);
  assert.equal(clear.json.updates[0].isDemo, false);
  assert.equal((await f.request('/api/demo/clear', post({}))).json.profiles.length, 1);
});

test('settings validate loopback endpoints, keep keys server-side, preserve blank, and explicitly clear', async (t) => {
  const received = [];
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async (args) => { received.push(args); return monitorResult(); } } });
  for (const monitorUrl of ['https://example.com', 'http://127.0.0.1.evil.test', 'file:///tmp/x', 'http://user:secret@127.0.0.1:5000', 'http://127.0.0.1:5000?key=secret', 'http://127.0.0.1:5000#secret']) {
    assert.equal((await f.request('/api/settings', post({ monitorUrl }))).status, 400, monitorUrl);
  }
  for (const body of [{ autoSync: 'true' }, { intervalMinutes: 0 }, { intervalMinutes: 10081 }, { intervalMinutes: 1.5 }, { apiKey: null }, { apiKey: 'x\r\ny' }, { apiKey: `\r${KEY}\n` }, { apiKey: 'a key' }, { apiKey: '非ASCII' }, { clearApiKey: 'true' }, { apiKey: KEY, clearApiKey: true }, { surprise: 1 }]) {
    assert.equal((await f.request('/api/settings', post(body))).status, 400);
  }
  let result = await f.request('/api/settings', post({ monitorUrl: 'http://localhost:5000/', apiKey: KEY, intervalMinutes: 15 }));
  assert.equal(result.status, 200);
  assert.equal(result.json.settings.monitorUrl, 'http://localhost:5000');
  assert.equal(result.json.settings.apiKeyConfigured, true);
  assert.equal(result.json.settings.monitorConfigured, true);
  assert.ok(!result.raw.includes(KEY));
  assert.equal(Object.hasOwn(result.json.settings, 'apiKey'), false);
  result = await f.request('/api/settings', post({ apiKey: '  ' }));
  assert.equal(result.json.settings.apiKeyConfigured, true);
  await f.request('/api/sync', post({}));
  assert.equal(received[0].apiKey, KEY);
  assert.ok(!(await f.request('/api/bootstrap')).raw.includes(KEY));
  result = await f.request('/api/settings', post({ clearApiKey: true }));
  assert.equal(result.json.settings.apiKeyConfigured, false);
  await f.request('/api/sync', post({}));
  assert.equal(received[1].apiKey, '');
});

test('sync persists unique observed changes and source state, never sends student data, and preserves reviews', async (t) => {
  const seen = [];
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async (args) => { seen.push(structuredClone(args)); return monitorResult(); } } });
  const student = await f.profile({ name: 'Private Student Name', programEndDate: '2028-01-02' });
  await f.deadline(student.id, { note: 'Sensitive private reminder' });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  let result = await f.request('/api/sync', post({}));
  assert.equal(result.status, 200);
  assert.equal(result.json.added, 1);
  assert.deepEqual(result.json.health, { monitorStatus: 'connected', lastSyncAt: '2026-01-02T12:30:00.000Z', lastSyncError: null });
  assert.deepEqual(Object.keys(seen[0]).sort(), ['apiKey', 'baseUrl', 'previousState', 'sources']);
  assert.deepEqual(seen[0].sources, SOURCES);
  assert.deepEqual(seen[0].previousState, {});
  assert.ok(!JSON.stringify(seen).includes(student.name));
  assert.ok(!JSON.stringify(seen).includes('Sensitive private reminder'));
  const boot = (await f.request('/api/bootstrap')).json;
  assert.equal(boot.updates.length, 1);
  assert.equal(boot.updates[0].policyType, 'unclassified');
  assert.match(boot.updates[0].summary, /not a determination of effective law/);
  assert.deepEqual(boot.sources[0].monitoring, { status: 'connected', lastCheckedAt: '2026-01-02T12:30:00.000Z', error: null });
  const id = boot.updates[0].id;
  assert.equal((await f.request(`/api/updates/${id}`, { method: 'PATCH', body: { status: 'effective' } })).status, 400);
  assert.equal((await f.request(`/api/updates/${id}`, { method: 'PATCH', body: { status: 'reviewed', policyType: 'law' } })).status, 400);
  assert.equal((await f.request(`/api/updates/${id}`, { method: 'PATCH', body: { status: 'reviewed' } })).json.status, 'reviewed');
  result = await f.request('/api/sync', { method: 'POST' });
  assert.equal(result.json.added, 0);
  assert.equal(seen[1].previousState[SOURCES[0].id].watchId, 'watch-123');
  assert.equal(seen[1].previousState[SOURCES[0].id].lastTimestamp, 1767357000);
  assert.equal((await f.request('/api/bootstrap')).json.updates[0].status, 'reviewed');
  assert.equal((await f.request(`/api/updates/${id}`, { method: 'PATCH', body: { status: 'unreviewed' } })).json.status, 'unreviewed');
});

test('all-failed and all-pending source checks return safe health without advancing last success', async (t) => {
  let result = monitorResult();
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => result } });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  for (const previousSuccess of [null, '2026-01-02T12:30:00.000Z']) {
    if (previousSuccess) {
      result = monitorResult();
      assert.equal((await f.request('/api/sync', post({}))).json.health.lastSyncAt, previousSuccess);
    }
    for (const status of ['error', 'pending']) {
      result = monitorResult({ updates: [], lastSyncAt: '2026-01-03T12:30:00Z' });
      Object.assign(result.sourceStates[SOURCES[0].id], { status, error: `Private diagnostic ${KEY}` });
      const response = await f.request('/api/sync', post({}));
      assert.equal(response.status, 200);
      assert.deepEqual(response.json, { added: 0, health: {
        monitorStatus: 'error', lastSyncAt: previousSuccess,
        lastSyncError: status === 'error'
          ? '1 of 1 sources failed. Review Official sources for details.'
          : 'Sources are awaiting their first successful monitor check.',
      } });
      const boot = await f.request('/api/bootstrap');
      assert.deepEqual(boot.json.health, response.json.health);
      assert.equal(boot.json.sources[0].monitoring.status, status);
      assert.ok(!response.raw.includes(KEY));
      assert.ok(!boot.raw.includes(KEY));
      assert.ok(!boot.raw.includes('Private diagnostic'));
    }
  }
});

test('partial source failures persist successful updates, source states, and aggregate health across restart', async (t) => {
  const sources = Array.from({ length: 4 }, (_, index) => ({ ...SOURCES[0], id: `${SOURCES[0].id}-${index}` }));
  const seen = [];
  const result = monitorResult();
  result.updates[0].sourceId = sources[0].id;
  result.updates[0].before = `Public content ${KEY}`;
  result.sourceStates = Object.fromEntries(sources.map((source, index) => [source.id, {
    ...monitorResult().sourceStates[SOURCES[0].id], status: ['ok', 'error', 'error', 'pending'][index],
    error: index === 1 || index === 2 ? `Private diagnostic ${KEY}` : null,
  }]));
  const adapter = { validateMonitorUrl, syncMonitor: async (args) => { seen.push(args); return result; } };
  const f = await fixture(t, { sources, monitorAdapter: adapter });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  const response = await f.request('/api/sync', post({}));
  assert.equal(response.status, 200);
  assert.deepEqual(response.json, { added: 1, health: {
    monitorStatus: 'error', lastSyncAt: '2026-01-02T12:30:00.000Z',
    lastSyncError: '2 of 4 sources failed. Review Official sources for details.',
  } });
  assert.ok(!response.raw.includes(KEY));
  const boot = await f.request('/api/bootstrap');
  assert.deepEqual(boot.json.sources.map((source) => source.monitoring.status), ['ok', 'error', 'error', 'pending']);
  assert.equal(boot.json.updates.length, 1);
  assert.equal(boot.json.updates[0].before, 'Public content [redacted]');
  assert.ok(!boot.raw.includes(KEY));
  assert.ok(!boot.raw.includes('Private diagnostic'));
  await f.app.close();
  const restarted = await f.start({ monitorAdapter: adapter });
  const restored = await restarted.request('/api/bootstrap');
  assert.deepEqual(restored.json.health, response.json.health);
  assert.deepEqual(restored.json.sources, boot.json.sources);
  assert.deepEqual(restored.json.updates, boot.json.updates);
  assert.ok(!restored.raw.includes(KEY));
  assert.equal((await restarted.request('/api/sync', post({}))).json.added, 0);
  assert.deepEqual(Object.values(seen.at(-1).previousState).map((state) => state.status), ['ok', 'error', 'error', 'pending']);
});

test('successful source checks with pending sources stay connected with a count-based notice', async (t) => {
  const sources = [SOURCES[0], { ...SOURCES[0], id: 'pending-source' }];
  const result = monitorResult({ updates: [] });
  result.sourceStates[sources[1].id] = { status: 'pending', error: null };
  const f = await fixture(t, { sources, monitorAdapter: { validateMonitorUrl, syncMonitor: async () => result } });
  await f.request('/api/settings', post({ apiKey: KEY }));
  const response = await f.request('/api/sync', post({}));
  assert.equal(response.status, 200);
  assert.deepEqual(response.json.health, {
    monitorStatus: 'connected', lastSyncAt: '2026-01-02T12:30:00.000Z',
    lastSyncError: '1 of 2 sources are awaiting their first successful monitor check.',
  });
});

test('sync failures are sanitized JSON, preserve history and last success, and recover without duplicates', async (t) => {
  let fail = false;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => {
    if (fail) throw new Error(`Authorization failed with ${KEY}\nsecret stack details`);
    return monitorResult();
  } } });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  await f.request('/api/sync', post({}));
  fail = true;
  const error = await f.request('/api/sync', post({}));
  assert.equal(error.status, 502);
  assert.match(error.json.error, /monitor address, API key, and service availability/);
  assert.equal(error.json.health.monitorStatus, 'error');
  assert.ok(!error.raw.includes(KEY));
  assert.ok(!error.raw.includes('stack'));
  let result = await f.request('/api/bootstrap');
  assert.ok(!result.raw.includes(KEY));
  assert.equal(result.json.updates.length, 1);
  assert.equal(result.json.health.lastSyncAt, '2026-01-02T12:30:00.000Z');
  assert.equal(result.json.health.monitorStatus, 'error');
  fail = false;
  result = await f.request('/api/sync', post({}));
  assert.equal(result.json.added, 0);
  assert.equal(result.json.health.monitorStatus, 'connected');
  assert.equal(result.json.health.lastSyncError, null);
});

test('malformed adapter results cannot partially overwrite stored changes or leak diagnostics', async (t) => {
  let malformed = false;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => {
    if (malformed) return monitorResult({ sourceStates: { unknown: { error: KEY } } });
    return monitorResult({ sourceStates: { [SOURCES[0].id]: { watchId: 'id', lastTimestamp: null, lastCheckedAt: null, status: 'error', error: `Secret ${KEY}` } } });
  } } });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  assert.equal((await f.request('/api/sync', post({}))).json.added, 1);
  let boot = await f.request('/api/bootstrap');
  assert.ok(!boot.raw.includes(KEY));
  assert.match(boot.json.sources[0].monitoring.error, /Source check failed/);
  malformed = true;
  assert.equal((await f.request('/api/sync', post({}))).status, 502);
  boot = await f.request('/api/bootstrap');
  assert.equal(boot.json.updates.length, 1);
  assert.equal(boot.json.sources[0].monitoring.status, 'error');
});

test('concurrent sync and monitor-setting changes are rejected while a sync is in flight', async (t) => {
  let release;
  let started;
  const entered = new Promise((resolve) => { started = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  t.after(() => release());
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => { started(); await gate; return monitorResult(); } } });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000' }));
  const first = f.request('/api/sync', post({}));
  await entered;
  try {
    assert.equal((await f.request('/api/sync', post({}))).status, 409);
    assert.equal((await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5555' }))).status, 409);
  } finally { release(); }
  assert.equal((await first).status, 200);
});

test('storage survives restart with keys private, stable ICS, review state, and deduplication', async (t) => {
  const seen = [];
  const adapter = { validateMonitorUrl, syncMonitor: async (args) => { seen.push(args); return monitorResult(); } };
  const f = await fixture(t, { monitorAdapter: adapter });
  const owner = await f.profile();
  await f.deadline(owner.id);
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  await f.request('/api/sync', post({}));
  const original = await f.request('/api/bootstrap');
  const id = original.json.updates[0].id;
  await f.request(`/api/updates/${id}`, { method: 'PATCH', body: { status: 'reviewed' } });
  const ics = (await f.request(`/api/calendar.ics?profileId=${owner.id}`)).raw;
  await f.app.close();
  const second = await f.start({ monitorAdapter: adapter });
  const boot = await second.request('/api/bootstrap');
  assert.deepEqual(boot.json.profiles, original.json.profiles);
  assert.deepEqual(boot.json.deadlines, original.json.deadlines);
  assert.deepEqual(boot.json.sources, original.json.sources);
  assert.equal(boot.json.settings.apiKeyConfigured, true);
  assert.ok(!boot.raw.includes(KEY));
  assert.equal(boot.json.updates[0].status, 'reviewed');
  assert.equal((await second.request(`/api/calendar.ics?profileId=${owner.id}`)).raw, ics);
  assert.equal((await second.request('/api/sync', post({}))).json.added, 0);
  assert.equal(seen.at(-1).apiKey, KEY);
  assert.equal(seen.at(-1).previousState[SOURCES[0].id].watchId, 'watch-123');
  await second.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5555' }));
  assert.equal((await second.request('/api/bootstrap')).json.sources[0].monitoring, undefined);
  await second.request('/api/sync', post({}));
  assert.deepEqual(seen.at(-1).previousState, {});
});

test('automatic sync requires explicit opt-in and configuration, and shutdown cancels timers', async (t) => {
  let calls = 0;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => { calls++; return monitorResult(); } } });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await f.request('/api/settings', post({ autoSync: true, intervalMinutes: 1 }));
  t.mock.timers.tick(120_000);
  await nextTurn();
  assert.equal(calls, 0, 'Opt-in alone cannot implicitly configure monitoring');
  await f.request('/api/settings', post({ autoSync: false, monitorUrl: 'http://127.0.0.1:5000' }));
  t.mock.timers.tick(120_000);
  await nextTurn();
  assert.equal(calls, 0, 'Configuration alone cannot opt in');
  await f.request('/api/settings', post({ autoSync: true }));
  assert.equal(calls, 0, 'Settings do not immediately perform outbound traffic');
  t.mock.timers.tick(60_000);
  await nextTurn();
  assert.equal(calls, 1);
  assert.equal((await f.request('/api/bootstrap')).json.updates.length, 1);
  await f.app.close();
  t.mock.timers.tick(120_000);
  await nextTurn();
  assert.equal(calls, 1);
  await f.app.close();
});

test('only allowlisted static assets can be served; private files and path traversal stay inaccessible', async (t) => {
  const f = await fixture(t);
  await f.profile();
  for (const path of ['/server.mjs', '/package.json', '/monitor.mjs', '/data/sources.json', '/.local/assistant.sqlite', '/assistant.sqlite', '/public/../server.mjs', '/%2e%2e/server.mjs', '/%2e%2e%2fserver.mjs', '/.git/config', '/constructor', '/__proto__']) {
    const result = await f.request(path);
    assert.equal(result.status, 404, path);
    assert.ok(!result.raw.includes('SQLite format'));
    assert.ok(!result.raw.includes('DatabaseSync'));
    assert.ok(!result.raw.includes(' at '));
  }
  for (const path of ['/', '/index.html', '/app.js', '/styles.css']) {
    const result = await f.request(path);
    assert.ok([200, 404].includes(result.status), 'Other owners may not have installed the UI yet');
    if (result.status === 200) {
      assert.ok(result.headers.get('content-security-policy').includes("default-src 'self'"));
      assert.equal((await f.request(path, { method: 'HEAD' })).raw, '');
    }
  }
});

test('adapter snapshot and title echoes cannot expose the stored monitor key', async (t) => {
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => {
    const result = monitorResult();
    for (const field of ['title', 'summary', 'before', 'after']) result.updates[0][field] = `Public-looking content ${KEY}`;
    result.sourceStates[SOURCES[0].id].status = KEY;
    return result;
  } } });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  assert.equal((await f.request('/api/sync', post({}))).status, 200);
  const boot = await f.request('/api/bootstrap');
  assert.ok(!boot.raw.includes(KEY));
  assert.equal(boot.json.updates[0].before, 'Public-looking content [redacted]');
  assert.equal(boot.json.sources[0].monitoring.status, 'unknown');
});

test('large snapshots retain an explicit truncation marker within the cap after key redaction', async (t) => {
  const marker = '[Snapshot truncated; open the official source for the full text.]';
  const result = monitorResult();
  Object.assign(result.updates[0], {
    before: `${KEY}${'b'.repeat(30000)}\n${marker}`,
    after: `${'a'.repeat(15990)}${KEY}${'a'.repeat(14000)}\n${marker}`,
  });
  result.updates.push(
    { ...result.updates[0], id: 'exact-cap', before: 'b'.repeat(16000), after: 'a'.repeat(16000) },
    { ...result.updates[0], id: 'redaction-first', before: KEY.repeat(700), after: KEY.repeat(700) },
  );
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => result } });
  await f.request('/api/settings', post({ apiKey: KEY }));
  const response = await f.request('/api/sync', post({}));
  assert.equal(response.status, 200);
  assert.equal(response.json.added, 3);
  const boot = await f.request('/api/bootstrap');
  assert.ok(!boot.raw.includes(KEY));
  for (const field of ['before', 'after']) {
    const snapshot = boot.json.updates[0][field];
    assert.ok(snapshot.length <= 16000);
    assert.ok(snapshot.endsWith(marker));
    assert.equal(boot.json.updates[1][field], result.updates[1][field]);
    assert.equal(boot.json.updates[2][field], '[redacted]'.repeat(700));
  }
  assert.ok(boot.json.updates[0].before.startsWith('[redacted]'));
});

test('a slow settings validator cannot overwrite a concurrent API-key save', async (t) => {
  let release;
  let enter;
  const entered = new Promise((resolve) => { enter = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  t.after(() => release());
  const f = await fixture(t, { monitorAdapter: {
    validateMonitorUrl: async (raw) => { enter(); await gate; return validateMonitorUrl(raw); },
    syncMonitor: async () => monitorResult(),
  } });
  const slow = f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5555' }));
  await entered;
  try {
    assert.equal((await f.request('/api/settings', post({ apiKey: KEY }))).status, 200);
  } finally { release(); }
  assert.equal((await slow).status, 409);
  const boot = await f.request('/api/bootstrap');
  assert.equal(boot.json.settings.monitorUrl, 'http://127.0.0.1:5000');
  assert.equal(boot.json.settings.apiKeyConfigured, true);
});

test('actual bundled catalogs and dynamically imported adapter validate locally without syncing', async (t) => {
  const f = await fixture(t, { sources: undefined, templates: undefined, monitorAdapter: undefined });
  const boot = (await f.request('/api/bootstrap')).json;
  assert.ok(boot.sources.length > 0);
  assert.ok(boot.templates.length > 0);
  assert.ok(boot.templates.every((template) => template.requiresConfirmation === true));
  const valid = await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000/' }));
  assert.equal(valid.status, 200);
  assert.equal(valid.json.settings.monitorUrl, 'http://127.0.0.1:5000');
  for (const monitorUrl of ['http://2130706433:5000', 'http://127.1:5000', 'http://localhost', 'http://127.0.0.1:5000/path', 'https://localhost:5000']) {
    assert.equal((await f.request('/api/settings', post({ monitorUrl }))).status, 400, monitorUrl);
  }
  assert.equal((await f.request('/api/bootstrap')).json.health.lastSyncAt, null);
});

test('ASSISTANT_DATA_DIR overrides the home database without starting a listener', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'calstudent-env-store-'));
  const previous = process.env.ASSISTANT_DATA_DIR;
  let app;
  t.after(async () => {
    if (previous === undefined) delete process.env.ASSISTANT_DATA_DIR;
    else process.env.ASSISTANT_DATA_DIR = previous;
    try { if (app) await app.close(); }
    finally { await rm(root, { recursive: true, force: true }); }
  });
  process.env.ASSISTANT_DATA_DIR = join(root, 'from-env');
  app = await createApp({ port: 0, sources: SOURCES, templates: TEMPLATES });
  assert.equal(app.server.listening, false);
  assert.ok((await stat(join(root, 'from-env', 'assistant.sqlite'))).isFile());
  await assert.rejects(createApp({ port: 'invalid', sources: SOURCES, templates: TEMPLATES }), /Invalid PORT/);
  await app.close();
});

test('new storage is private and existing directory permissions are not changed', async (t) => {
  const f = await fixture(t);
  assert.equal((await stat(f.dataDir)).mode & 0o777, 0o700);
  assert.equal((await stat(join(f.dataDir, 'assistant.sqlite'))).mode & 0o777, 0o600);
  const root = await mkdtemp(join(tmpdir(), 'calstudent-existing-store-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const existing = join(root, 'existing');
  await mkdir(existing, { mode: 0o750 });
  const before = (await stat(existing)).mode;
  const app = await createApp({ dataDir: existing, sources: SOURCES, templates: TEMPLATES, port: 0 });
  await app.close();
  assert.equal((await stat(existing)).mode, before);
});
