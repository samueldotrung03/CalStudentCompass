import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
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
// Fictional reference fixtures verify behavior without making policy claims.
const KNOWLEDGE = {
  checkedOn: '2026-12-01',
  sources: [{ id: 'test-advisor-source', title: 'Test official reference', url: 'https://internationaloffice.berkeley.edu/', agency: 'Test agency', checkedOn: '2026-12-01', excerpt: 'Test reference excerpt. Consult an advisor.', verificationStatus: 'verified' }],
  documentTypes: [{ id: 'i20', label: 'I-20', description: 'Test document description.', visaTypes: ['F-1'], sourceIds: ['test-advisor-source'] }],
  faqs: [
    { id: 'test-i20', question: 'Where is the I-20 reference?', answer: 'Test reference answer; consult an advisor.', visaTypes: ['F-1'], keywords: { en: ['I-20'], 'zh-CN': ['学校文件'], vi: ['giấy trường'] }, sourceIds: ['test-advisor-source'] },
    { id: 'test-ds2019', question: 'Where is the DS-2019 reference?', answer: 'Test sponsor reference answer.', visaTypes: ['J-1'], keywords: { en: ['DS-2019'], 'zh-CN': ['交流文件'], vi: ['giấy trao đổi'] }, sourceIds: ['test-advisor-source'] },
  ],
  advising: [{ id: 'test-advisor', title: 'Test advisor', label: 'Test advising link', url: 'https://internationaloffice.berkeley.edu/', description: 'Test advisor contact route.', visaTypes: ['F-1', 'J-1'], campus: 'UC Berkeley', checkedOn: '2026-12-01', sourceIds: ['test-advisor-source'] }],
};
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
      port: 0, sources: SOURCES, templates: TEMPLATES, advisorKnowledge: KNOWLEDGE,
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
    const document = async (profileId, body = {}) => {
      const result = await request('/api/documents', { method: 'POST', body: { profileId, type: 'passport', ...body } });
      assert.equal(result.status, 201, result.raw);
      return result.json;
    };
    return { app, request, profile, deadline, document, port, origin, dataDir, start };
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
async function interleavedRequest(f, path, { method = 'PATCH', body }, whilePending) {
  const payload = JSON.stringify(body);
  let enter;
  const entered = new Promise((resolve) => { enter = resolve; });
  // The production handler has reached jsonBody; acknowledge actual partial-body
  // receipt before allowing another request to commit, without timing assumptions.
  f.app.server.once('request', (req) => req.once('data', enter));
  let req;
  const response = new Promise((resolve, reject) => {
    req = http.request({ host: '127.0.0.1', port: f.port, path, method, headers: {
      'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload),
    } }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
    });
    req.on('error', reject);
    req.write(payload.slice(0, -1));
  });
  let result;
  try {
    await entered;
    await whilePending();
  } finally {
    req.end(payload.slice(-1));
    result = await response;
  }
  return result;
}
const post = (body) => ({ method: 'POST', body });

test('bootstrap is empty, catalog-backed, local-date based, and safe by default', async (t) => {
  let calls = 0;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => { calls++; return monitorResult(); } } });
  const { status, json, headers } = await f.request('/api/bootstrap');
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json).sort(), ['advisorKnowledge', 'deadlines', 'documents', 'followUps', 'health', 'profiles', 'settings', 'sources', 'templates', 'today', 'updates']);
  for (const key of ['profiles', 'deadlines', 'documents', 'followUps', 'updates']) assert.deepEqual(json[key], []);
  assert.deepEqual(json.advisorKnowledge, KNOWLEDGE);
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

test('interleaved PATCHes preserve disjoint saved fields after partial request bodies', async (t) => {
  for (const table of ['profiles', 'deadlines', 'documents', 'updates']) {
    await t.test(table, async (t) => {
      const f = await fixture(t);
      const owner = await f.profile();
      let row;
      let slow;
      let fast;
      if (table === 'profiles') { row = owner; slow = { name: 'Slow saved name' }; fast = { sponsor: 'Fast saved sponsor' }; }
      if (table === 'deadlines') { row = await f.deadline(owner.id); slow = { title: 'Slow saved title' }; fast = { note: 'Fast saved note' }; }
      if (table === 'documents') { row = await f.document(owner.id); slow = { status: 'on_file' }; fast = { note: 'Fast saved note' }; }
      if (table === 'updates') {
        row = (await f.request('/api/demo', post({}))).json.updates[0];
        // Updates expose only status: the last completed body wins that field.
        slow = { status: 'unreviewed' }; fast = { status: 'reviewed' };
      }
      const path = `/api/${table}/${row.id}`;
      const result = await interleavedRequest(f, path, { body: slow }, async () => {
        const saved = await f.request(path, { method: 'PATCH', body: fast });
        assert.equal(saved.status, 200);
        assert.deepEqual(saved.json, { ...row, ...fast });
      });
      assert.equal(result.status, 200);
      assert.deepEqual(result.json, { ...row, ...fast, ...slow });
      await f.app.close();
      const restarted = await f.start();
      assert.deepEqual((await restarted.request('/api/bootstrap')).json[table].find((item) => item.id === row.id), result.json);
    });
  }
});

test('interleaved PATCH/DELETE and DELETE/DELETE return 404 after deletion during partial bodies', async (t) => {
  for (const table of ['profiles', 'deadlines', 'documents', 'updates']) {
    for (const method of table === 'updates' ? ['PATCH'] : ['PATCH', 'DELETE']) {
      await t.test(`${method} ${table}`, async (t) => {
        const f = await fixture(t);
        const owner = await f.profile();
        let row = owner;
        if (table === 'deadlines') row = await f.deadline(owner.id);
        if (table === 'documents') row = await f.document(owner.id);
        if (table === 'updates') row = (await f.request('/api/demo', post({}))).json.updates[0];
        const path = `/api/${table}/${row.id}`;
        const body = method === 'DELETE' ? {} : table === 'updates' ? { status: 'reviewed' } : table === 'profiles' ? { name: 'Must not save' } : { note: 'Must not save' };
        const result = await interleavedRequest(f, path, { method, body }, async () => {
          const deleted = table === 'updates'
            ? await f.request('/api/demo/clear', post({}))
            : await f.request(path, { method: 'DELETE' });
          assert.equal(deleted.status, 200);
        });
        assert.equal(result.status, 404);
        assert.deepEqual(result.json, { error: 'Item not found.' });
        assert.ok(!(await f.request('/api/bootstrap')).json[table].some((item) => item.id === row.id));
      });
    }
  }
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
  assert.deepEqual(Object.fromEntries(demos.map((row) => [row.id, row.visaType])), {
    'demo-profile-f1': 'F-1',
    'demo-profile-j1': 'J-1',
    'demo-profile-cpt': 'F-1',
  });
  for (const row of demos) {
    assert.match(row.name, /^DEMO/);
    assert.match(row.sponsor, /Fictional/);
    assert.equal(row.campus, 'UC Berkeley');
  }
  const demoDeadlines = first.json.deadlines.filter((row) => row.isDemo);
  assert.deepEqual(demoDeadlines.filter((row) => row.profileId === 'demo-profile-cpt').map((row) => row.kind).sort(),
    ['personal', 'school', 'school', 'school', 'school']);
  for (const row of demoDeadlines) {
    assert.match(row.title, /^DEMO/);
    assert.ok(row.dueDate > first.json.today);
    if (row.profileId !== 'demo-profile-cpt') {
      assert.equal(row.kind, 'personal');
      assert.match(row.note, /not an immigration deadline/);
    }
  }
  assert.equal(first.json.updates.length, 1);
  assert.equal(first.json.updates[0].isDemo, true);
  assert.match(first.json.updates[0].summary, /no page was fetched/);
  const second = await f.request('/api/demo', { method: 'POST' });
  for (const key of ['profiles', 'deadlines', 'documents', 'updates', 'followUps']) assert.deepEqual(second.json[key], first.json[key]);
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

test('bundled Geist font and full license are served byte-for-byte with GET/HEAD only', async (t) => {
  const f = await fixture(t);
  // Pin the verified local Fontsource originals, including the complete copyright/OFL notice.
  const assets = [
    { path: '/geist-latin-variable.woff2', type: 'font/woff2', length: 29400, sha256: '19f9c92546aa300c312235e3125af1b81394d8db9a4bc4a425cd5b641d2d54e1' },
    { path: '/Geist-OFL.txt', type: 'text/plain; charset=utf-8', length: 4486, sha256: '71609cbb5c78b5870d712eab73a31d76622635c6ed034ab5cee3b9ecbda8685f' },
  ];
  const securityHeaders = {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'cross-origin-resource-policy': 'same-origin',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  };
  for (const asset of assets) {
    const response = await fetch(`${f.origin}${asset.path}`);
    assert.equal(response.status, 200, asset.path);
    assert.equal(response.headers.get('content-type'), asset.type);
    assert.equal(response.headers.get('content-length'), String(asset.length));
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, asset.length);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256);
    if (asset.type === 'font/woff2') {
      assert.equal(bytes.toString('ascii', 0, 4), 'wOF2');
      assert.equal(bytes.readUInt32BE(8), bytes.length, 'WOFF2 header declares the actual binary length');
    } else {
      const license = bytes.toString('utf8');
      assert.match(license, /Copyright 2024 The Geist Project Authors \(https:\/\/github\.com\/vercel\/geist-font\)/);
      assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1 - 26 February 2007/);
      for (const section of ['PREAMBLE', 'DEFINITIONS', 'PERMISSION & CONDITIONS', 'TERMINATION', 'DISCLAIMER']) {
        assert.ok(license.includes(`\n${section}\n`), section);
      }
      assert.ok(license.trimEnd().endsWith('OTHER DEALINGS IN THE FONT SOFTWARE.'));
    }
    const head = await f.request(asset.path, { method: 'HEAD' });
    assert.equal(head.status, 200, asset.path);
    assert.equal(head.headers.get('content-type'), asset.type);
    assert.equal(head.headers.get('content-length'), String(bytes.length));
    assert.equal(head.raw, '');
    for (const [name, value] of Object.entries(securityHeaders)) {
      assert.equal(response.headers.get(name), value);
      assert.equal(head.headers.get(name), value);
    }
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
      assert.equal((await f.request(asset.path, { method })).status, 404, `${method} ${asset.path}`);
    }
    assert.equal((await f.request(asset.path, { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await f.request(asset.path, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    assert.equal((await rawRequest(f.port, { path: asset.path, headers: { Host: 'evil.example' } })).status, 403);
  }
});

test('only the exact local translation module route is served with JavaScript MIME and GET/HEAD', async (t) => {
  const f = await fixture(t);
  const response = await f.request('/locales.mjs');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.match(response.raw, /SUPPORTED_LOCALES/);
  assert.match(response.raw, /normalizeLocale/);
  assert.match(response.raw, /translate/);
  const head = await f.request('/locales.mjs', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(response.raw)));
  assert.equal(head.raw, '');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(response.headers.get('content-security-policy'), "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  assert.equal((await f.request('/locales.mjs', { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await f.request('/locales.mjs', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal((await rawRequest(f.port, { path: '/locales.mjs', headers: { Host: 'evil.example' } })).status, 403);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    assert.equal((await f.request('/locales.mjs', { method })).status, 404);
  }
  for (const path of ['/public/locales.mjs', '/locales.js', '/Locales.mjs', '/locales.mjs.bak', '/locales.mjs/extra', '/%6cocales.mjs', '/..%2flocales.mjs', '/locales.mjs/..%2fserver.mjs', '/public/../locales.mjs', '/./locales.mjs', '/%2e/locales.mjs', '/public/%2e%2e/locales.mjs']) {
    assert.equal((await rawRequest(f.port, { path })).status, 404, path);
  }
});

test('only allowlisted static assets can be served; private files and path traversal stay inaccessible', async (t) => {
  const f = await fixture(t);
  await f.profile();
  for (const path of [
    '/server.mjs', '/package.json', '/monitor.mjs', '/data/sources.json', '/.local/assistant.sqlite', '/assistant.sqlite',
    '/public/../server.mjs', '/%2e%2e/server.mjs', '/%2e%2e%2fserver.mjs', '/.git/config', '/constructor', '/__proto__',
    '/public/geist-latin-variable.woff2', '/fonts/geist-latin-variable.woff2', '/geist-latin-wght-normal.woff2',
    '/geist-latin-variable.woff', '/geist-latin-variable.woff2.bak', '/Geist-Latin-Variable.woff2',
    '/Geist-OFL.TXT', '/LICENSE', '/public/Geist-OFL.txt', '/geist-latin-variable.woff2/extra',
    '/geist-latin-variable.woff2/..%2fserver.mjs', '/%2e%2e%2fcompanion%2fserver.mjs', '/..%5cserver.mjs',
  ]) {
    const result = await rawRequest(f.port, { path });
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
  const f = await fixture(t, { sources: undefined, templates: undefined, advisorKnowledge: undefined, monitorAdapter: undefined });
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
  app = await createApp({ port: 0, sources: SOURCES, templates: TEMPLATES, advisorKnowledge: KNOWLEDGE });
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
  const app = await createApp({ dataDir: existing, sources: SOURCES, templates: TEMPLATES, advisorKnowledge: KNOWLEDGE, port: 0 });
  await app.close();
  assert.equal((await stat(existing)).mode, before);
});

test('document CRUD stores only bounded metadata and patches retain other saved fields', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const other = await f.profile({ name: 'Another person' });
  const note = 'User note: Nguyễn / 张三 / <b>literal text</b>';
  const row = await f.document(owner.id, { type: 'i20', status: 'on_file', expiresOn: '2000-02-29', reviewOn: '2028-01-01', note });
  assert.deepEqual(row, { id: row.id, profileId: owner.id, type: 'i20', status: 'on_file', expiresOn: '2000-02-29', reviewOn: '2028-01-01', note, isDemo: false });
  assert.deepEqual((await f.request('/api/bootstrap')).json.documents, [row]);
  assert.deepEqual((await f.request('/api/bootstrap')).json.deadlines, [], 'No automatically derived tasks');
  let result = await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: { status: 'needs_review' } });
  assert.equal(result.status, 200);
  assert.deepEqual(result.json, { ...row, status: 'needs_review' });
  result = await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: { profileId: other.id, expiresOn: '' } });
  assert.equal(result.status, 200);
  assert.equal(result.json.profileId, other.id);
  assert.equal(result.json.expiresOn, '');
  assert.equal(result.json.reviewOn, row.reviewOn);
  assert.equal(result.json.note, note);
  assert.equal((await f.request(`/api/documents/${row.id}`)).status, 405, 'Reads are through bootstrap');
  assert.equal((await f.request('/api/documents')).status, 404);
  assert.equal((await f.request(`/api/documents/${row.id}`, { method: 'DELETE', body: { unexpected: true } })).status, 400);
  assert.equal((await f.request('/api/bootstrap')).json.documents.length, 1);
  assert.deepEqual((await f.request(`/api/documents/${row.id}`, { method: 'DELETE' })).json, { deleted: true });
  assert.equal((await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: {} })).status, 404);
  assert.deepEqual((await f.request('/api/bootstrap')).json.documents, []);
});

test('document dates, types, states, identifiers and metadata-only shapes validate without partial changes', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const j1 = await f.profile({ visaType: 'J-1' });
  for (const type of ['i20', 'passport', 'visa', 'i94', 'ead', 'i797', 'sevis_receipt']) {
    const row = await f.document(owner.id, { type });
    assert.equal(row.status, 'not_started');
    assert.equal(row.expiresOn, '');
    assert.equal(row.reviewOn, '');
  }
  assert.equal((await f.document(j1.id, { type: 'ds2019' })).type, 'ds2019');
  for (const date of ['2023-02-29', '1900-02-29', '2100-02-29', '2024-02-30', '2024-04-31', '0000-01-01', '2024-00-01', '2024-13-01', '2024-01-00', '2024-1-01', '2024-01-01T00:00:00Z', null, 20240101]) {
    for (const field of ['expiresOn', 'reviewOn']) {
      assert.equal((await f.request('/api/documents', post({ profileId: owner.id, type: 'passport', [field]: date }))).status, 400, `${field}: ${date}`);
    }
  }
  for (const date of ['2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31', '']) await f.document(owner.id, { reviewOn: date });
  const row = await f.document(owner.id, { note: 'Retain this', expiresOn: '2028-01-01' });
  const before = (await f.request('/api/bootstrap')).json;
  for (const fields of [
    { type: 'upload' }, { type: 'I-20' }, { type: null }, { status: 'expired' }, { status: null },
    { note: null }, { note: 'x'.repeat(2001) }, { note: '\u0000' }, { isDemo: true }, { isDemo: 'false' },
    { documentNumber: 'not-supported' }, { passportId: 'not-supported' }, { sevisId: 'not-supported' }, { file: 'not-supported' },
    { profileId: null }, { profileId: 'bad id' }, { expiresOn: false }, { reviewOn: [] }, { type: 'ds2019' },
  ]) {
    assert.equal((await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: { note: 'Must not save', ...fields } })).status, 400, JSON.stringify(fields));
  }
  assert.equal((await f.request('/api/documents', post({ profileId: j1.id, type: 'i20' }))).status, 400);
  assert.equal((await f.request('/api/documents', post({ profileId: 'missing', type: 'passport' }))).status, 404);
  assert.equal((await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: { profileId: 'missing', note: 'Must not save' } })).status, 404);
  for (const body of [null, [], 'text', 12, {}, { profileId: owner.id }, { profileId: owner.id, type: 'passport', id: 'custom' }]) {
    assert.equal((await f.request('/api/documents', post(body))).status, 400);
  }
  const polluted = await f.request('/api/documents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, rawBody: `{"profileId":"${owner.id}","type":"passport","__proto__":{"polluted":true}}` });
  assert.equal(polluted.status, 400);
  assert.equal({}.polluted, undefined);
  for (const id of ['bad%20id', '%00', 'x'.repeat(201)]) {
    assert.equal((await f.request(`/api/documents/${id}`, { method: 'PATCH', body: {} })).status, 400);
  }
  assert.deepEqual((await f.request('/api/bootstrap')).json, before, 'All rejected writes leave data and feed unchanged');
});

test('visa transitions reject incompatible saved documents without mutating any records', async (t) => {
  for (const [visaType, nextVisa, type, label] of [['F-1', 'J-1', 'i20', 'I-20'], ['J-1', 'F-1', 'ds2019', 'DS-2019']]) {
    await t.test(`${visaType} to ${nextVisa}`, async (t) => {
      const f = await fixture(t);
      const owner = await f.profile({ visaType });
      const doc = await f.document(owner.id, { type, status: 'on_file', note: 'Retain original metadata' });
      await f.document(owner.id, { type: 'passport' });
      await f.deadline(owner.id);
      const before = (await f.request('/api/bootstrap')).json;
      const result = await f.request(`/api/profiles/${owner.id}`, { method: 'PATCH', body: { visaType: nextVisa, name: 'Must not save', sponsor: 'Must not save' } });
      assert.equal(result.status, 400);
      assert.ok(result.json.error.includes(label), result.json.error);
      assert.match(result.json.error, /move.*compatible profile/i, 'The error offers a non-destructive recovery action');
      assert.deepEqual((await f.request('/api/bootstrap')).json, before);
      await f.app.close();
      const restarted = await f.start();
      assert.deepEqual((await restarted.request('/api/bootstrap')).json, before, 'Rejected transition does not persist any changes');
      const edited = await restarted.request(`/api/profiles/${owner.id}`, { method: 'PATCH', body: { visaType, name: 'Updated same-visa name' } });
      assert.equal(edited.status, 200);
      assert.deepEqual(edited.json, { ...owner, name: 'Updated same-visa name' });
      const metadata = await restarted.request(`/api/documents/${doc.id}`, { method: 'PATCH', body: { note: 'Still editable' } });
      assert.equal(metadata.status, 200);
      assert.deepEqual(metadata.json, { ...doc, note: 'Still editable' });
    });
  }
});

test('visa transitions allow compatible metadata and ignore another profile\'s documents', async (t) => {
  for (const [visaType, nextVisa, type] of [['F-1', 'J-1', 'i20'], ['J-1', 'F-1', 'ds2019']]) {
    await t.test(`${visaType} to ${nextVisa}`, async (t) => {
      const f = await fixture(t);
      const owner = await f.profile({ visaType });
      const other = await f.profile({ visaType });
      await f.document(other.id, { type });
      for (const sharedType of ['passport', 'visa', 'i94', 'ead', 'i797', 'sevis_receipt']) await f.document(owner.id, { type: sharedType });
      const before = (await f.request('/api/bootstrap')).json;
      const result = await f.request(`/api/profiles/${owner.id}`, { method: 'PATCH', body: { visaType: nextVisa, sponsor: 'Updated sponsor' } });
      assert.equal(result.status, 200);
      assert.deepEqual(result.json, { ...owner, visaType: nextVisa, sponsor: 'Updated sponsor' });
      const after = (await f.request('/api/bootstrap')).json;
      assert.deepEqual(after.documents, before.documents, 'No metadata is converted or removed');
      assert.deepEqual(after.profiles.find((row) => row.id === other.id), other);
      for (const doc of after.documents.filter((row) => row.profileId === owner.id)) {
        const edited = await f.request(`/api/documents/${doc.id}`, { method: 'PATCH', body: { note: 'Still compatible' } });
        assert.equal(edited.status, 200);
        assert.deepEqual(edited.json, { ...doc, note: 'Still compatible' });
      }
    });
  }
});

test('profile deletion cascades its documents only and reparenting updates the foreign key', async (t) => {
  const f = await fixture(t);
  const first = await f.profile();
  const second = await f.profile();
  const removed = await f.document(first.id);
  const moved = await f.document(first.id);
  const retained = await f.document(second.id);
  assert.equal((await f.request(`/api/documents/${moved.id}`, { method: 'PATCH', body: { profileId: second.id } })).status, 200);
  assert.equal((await f.request(`/api/profiles/${first.id}`, { method: 'DELETE' })).status, 200);
  const boot = (await f.request('/api/bootstrap')).json;
  assert.deepEqual(boot.documents.map((row) => row.id), [moved.id, retained.id]);
  assert.ok(boot.documents.every((row) => row.profileId === second.id));
  assert.ok(!boot.followUps.some((row) => row.recordId === removed.id));
});

test('document and demo classification cannot mix, repeat seed preserves edits, and clear removes only fictional records', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const realDocument = await f.document(owner.id, { type: 'i20', status: 'on_file', note: 'Real saved metadata' });
  const first = (await f.request('/api/demo', post({}))).json;
  const documents = first.documents.filter((row) => row.isDemo);
  const typesByProfile = Object.groupBy(documents, (row) => row.profileId);
  assert.deepEqual(Object.fromEntries(Object.entries(typesByProfile)
    .map(([id, rows]) => [id, rows.map((row) => row.type).sort()])), {
    'demo-profile-f1': ['i20', 'passport'],
    'demo-profile-j1': ['ds2019'],
    'demo-profile-cpt': ['cpt_authorization', 'i20', 'i94', 'job_offer', 'passport'],
  });
  for (const row of documents) {
    assert.match(row.note, /^DEMO/);
    if (row.profileId !== 'demo-profile-cpt') {
      assert.match(row.note, /Fictional/);
      assert.match(row.note, /not legal deadlines or rules/);
    }
    if (row.type === 'job_offer') assert.equal(row.reviewOn, '');
    else assert.ok(row.reviewOn > first.today);
    const profile = first.profiles.find((item) => item.id === row.profileId);
    assert.equal(profile.isDemo, true);
    assert.equal(profile.visaType, row.type === 'ds2019' ? 'J-1' : 'F-1');
  }
  assert.deepEqual((await f.request('/api/demo', post({}))).json.documents, first.documents);
  const sample = documents.find((row) => row.id === 'demo-document-f1-i20');
  const createdDemoDocument = await f.document(sample.profileId);
  assert.equal(createdDemoDocument.isDemo, true);
  for (const [row, profileId] of [[realDocument, sample.profileId], [sample, owner.id]]) {
    const result = await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: { profileId } });
    assert.equal(result.status, 400);
  }
  for (const [row, isDemo] of [[realDocument, true], [sample, false]]) {
    assert.equal((await f.request(`/api/documents/${row.id}`, { method: 'PATCH', body: { isDemo } })).status, 400);
  }
  assert.equal((await f.request('/api/documents', post({ profileId: sample.profileId, type: 'passport', isDemo: false }))).status, 400);
  assert.equal((await f.request(`/api/profiles/${sample.profileId}`, { method: 'PATCH', body: { isDemo: false } })).status, 400);
  const edited = await f.request(`/api/documents/${sample.id}`, { method: 'PATCH', body: { note: 'DEMO — Edited fictional sample', reviewOn: '' } });
  assert.equal(edited.status, 200);
  assert.deepEqual((await f.request('/api/demo', post({}))).json.documents.find((row) => row.id === sample.id), edited.json);
  const cleared = (await f.request('/api/demo/clear', post({}))).json;
  assert.deepEqual(cleared.documents, [realDocument]);
  assert.deepEqual(cleared.profiles, [owner]);
  assert.ok(cleared.followUps.every((row) => !row.isDemo));
  assert.deepEqual((await f.request('/api/demo/clear', post({}))).json, cleared);
  assert.deepEqual((await f.request('/api/demo', post({}))).json.documents, first.documents, 'Explicit re-seeding restores the sample documents');
});

test('failed demo seed and clear roll back documents and all other sample rows together', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const collision = { id: 'demo-document-f1-passport', profileId: owner.id, type: 'passport', status: 'on_file', expiresOn: '', reviewOn: '', note: 'Non-demo legacy metadata', isDemo: false };
  const database = new DatabaseSync(join(f.dataDir, 'assistant.sqlite'));
  try {
    database.prepare('INSERT INTO documents(id, profile_id, data, is_demo) VALUES (?, ?, ?, 0)').run(collision.id, owner.id, JSON.stringify(collision));
    const before = (await f.request('/api/bootstrap')).json;
    assert.equal((await f.request('/api/demo', post({}))).status, 409);
    assert.deepEqual((await f.request('/api/bootstrap')).json, before, 'Neither a fictional profile nor its first document survives the conflict');
    assert.equal((await f.request(`/api/documents/${collision.id}`, { method: 'DELETE' })).status, 200);
    const seeded = (await f.request('/api/demo', post({}))).json;
    database.exec("CREATE TRIGGER fail_sample_clear BEFORE DELETE ON profiles WHEN OLD.is_demo = 1 BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END;");
    assert.equal((await f.request('/api/demo/clear', post({}))).status, 500);
    assert.deepEqual((await f.request('/api/bootstrap')).json, seeded, 'Rollback restores deleted documents, tasks and changes');
    database.exec('DROP TRIGGER fail_sample_clear;');
    const cleared = (await f.request('/api/demo/clear', post({}))).json;
    assert.deepEqual(cleared.profiles, [owner]);
    assert.deepEqual(cleared.documents, []);
    assert.deepEqual(cleared.deadlines, []);
    assert.deepEqual(cleared.updates, []);
  } finally { database.close(); }
});

test('bootstrap follow-ups track saved reviews, expiries, tasks and global changes without changing records', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile({ programEndDate: '2020-01-01', eadEndDate: '2020-01-01' });
  const other = await f.profile();
  const task = await f.deadline(owner.id, { dueDate: '2028-01-02' });
  const doc = await f.document(owner.id, { status: 'on_file', reviewOn: '2028-01-01', expiresOn: '2000-02-29' });
  const undated = await f.document(other.id, { status: 'in_progress' });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000' }));
  await f.request('/api/sync', post({}));
  const before = (await f.request('/api/bootstrap')).json;
  assert.deepEqual(before.followUps.filter((row) => row.date).map((row) => row.date), ['2000-02-29', '2028-01-01', '2028-01-02']);
  assert.equal(before.followUps.length, 5, 'Profile end dates do not infer tasks');
  assert.deepEqual(before.followUps.filter((row) => row.recordId === doc.id).map((row) => row.reason), ['document_expiry', 'document_review']);
  assert.equal(before.followUps.find((row) => row.recordId === undated.id).profileId, other.id);
  assert.equal(before.followUps.find((row) => row.kind === 'change').profileId, null);
  assert.equal(before.followUps.find((row) => row.kind === 'change').date, '', 'Detection timestamp is not a saved planning date');
  assert.equal(before.documents.find((row) => row.id === doc.id).status, 'on_file', 'An old expiry never silently changes status');
  assert.deepEqual((await f.request('/api/bootstrap')).json, before, 'GET does not persist derived work');
  await f.request(`/api/deadlines/${task.id}`, { method: 'PATCH', body: { status: 'completed' } });
  await f.request(`/api/updates/${before.updates[0].id}`, { method: 'PATCH', body: { status: 'reviewed' } });
  await f.request(`/api/documents/${undated.id}`, { method: 'PATCH', body: { status: 'on_file' } });
  const after = (await f.request('/api/bootstrap')).json;
  assert.deepEqual(after.followUps.map((row) => row.recordId), [doc.id, doc.id]);
  assert.equal(after.deadlines.length, before.deadlines.length);
  assert.equal(after.updates.length, before.updates.length);
  assert.equal(after.documents.length, before.documents.length);
});

test('advisor ask validates fields, scopes evidence by profile, returns local Unicode matches, and never mutates storage', async (t) => {
  let calls = 0;
  const f = await fixture(t, { monitorAdapter: { validateMonitorUrl, syncMonitor: async () => { calls++; return monitorResult(); } } });
  const owner = await f.profile();
  const other = await f.profile({ visaType: 'J-1' });
  await f.document(owner.id);
  await f.request('/api/settings', post({ apiKey: KEY }));
  const before = (await f.request('/api/bootstrap')).json;
  for (const question of ['I-20', '  学校文件  ', 'giấy trường'.normalize('NFD'), 'Ｉ－２０']) {
    const result = await f.request('/api/advisor/ask', post({ question, profileId: owner.id }));
    assert.equal(result.status, 200);
    assert.deepEqual(Object.keys(result.json).sort(), ['advising', 'answers', 'notice', 'status']);
    assert.equal(result.json.status, 'matched');
    assert.deepEqual(result.json.answers, [KNOWLEDGE.faqs[0]]);
    assert.deepEqual(result.json.advising, KNOWLEDGE.advising);
    assert.match(result.json.notice, /not.*legal-validity guarantee/);
    assert.ok(!result.raw.includes(KEY));
  }
  for (const body of [
    { question: 'I-20', profileId: other.id }, { question: 'Unknown question', profileId: owner.id },
    { question: 'Can I work with I-20?', profileId: owner.id }, { question: '<script>I-20</script>', profileId: null },
  ]) {
    const result = await f.request('/api/advisor/ask', post(body));
    assert.equal(result.status, 200);
    assert.equal(result.json.status, 'no_match');
    assert.deepEqual(result.json.answers, []);
    assert.deepEqual(result.json.advising, KNOWLEDGE.advising);
  }
  assert.equal((await f.request('/api/advisor/ask', post({ question: 'DS-2019', profileId: null }))).json.status, 'matched');
  for (const body of [
    null, [], 'text', {}, { question: 'I-20' }, { question: '', profileId: null }, { question: '  ', profileId: null },
    { question: 'x'.repeat(1001), profileId: null }, { question: 42, profileId: null },
    { question: 'I-20\u0000', profileId: null }, { question: 'I-20', profileId: 'bad id' },
    { question: 'I-20', profileId: null, apiKey: 'not-supported' },
  ]) assert.equal((await f.request('/api/advisor/ask', post(body))).status, 400, JSON.stringify(body));
  assert.equal((await f.request('/api/advisor/ask', post({ question: 'I-20', profileId: 'missing' }))).status, 404);
  assert.deepEqual((await f.request('/api/bootstrap')).json, before);
  assert.equal(calls, 0, 'Q&A never fetches the monitor or a provider');
  await f.app.close();
  const database = new DatabaseSync(join(f.dataDir, 'assistant.sqlite'));
  try {
    assert.deepEqual(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((row) => row.name), ['deadlines', 'documents', 'metadata', 'profiles', 'source_states', 'updates'], 'No stored chats or questions');
  } finally { database.close(); }
});

test('new document and advisor routes share Host, origin, JSON, body limits and static-file privacy guards', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile();
  const doc = await f.document(owner.id);
  const cases = [
    ['/api/documents', 'POST', { profileId: owner.id, type: 'passport' }],
    [`/api/documents/${doc.id}`, 'PATCH', { note: 'Edit' }],
    [`/api/documents/${doc.id}`, 'DELETE', {}],
    ['/api/advisor/ask', 'POST', { question: 'I-20', profileId: owner.id }],
  ];
  const before = (await f.request('/api/bootstrap')).json;
  for (const [path, method, body] of cases) {
    assert.equal((await rawRequest(f.port, { path, method, headers: { Host: 'evil.example', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, 403);
    for (const headers of [{ Origin: 'https://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
      assert.equal((await f.request(path, { method, body, headers })).status, 403);
    }
    assert.equal((await f.request(path, { method, rawBody: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' } })).status, 415);
    assert.equal((await f.request(path, { method, rawBody: '{invalid', headers: { 'Content-Type': 'application/json' } })).status, 400);
    assert.equal((await f.request(path, { method, body: { note: 'x'.repeat(70_000) } })).status, 413);
    assert.equal((await rawRequest(f.port, { path, method, headers: { 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' }, body: JSON.stringify({ question: 'x'.repeat(70_000) }) })).status, 413);
  }
  for (const path of ['/advisor.mjs', '/advisor.test.mjs', '/data/advisor-knowledge.json']) assert.equal((await f.request(path)).status, 404);
  assert.deepEqual((await f.request('/api/bootstrap')).json, before);
});

test('additive old-schema upgrade and restart preserve all existing data and document metadata', async (t) => {
  const f = await fixture(t);
  const owner = await f.profile({ programEndDate: '2028-03-01' });
  await f.deadline(owner.id, { note: 'Legacy task' });
  await f.request('/api/settings', post({ monitorUrl: 'http://127.0.0.1:5000', apiKey: KEY }));
  await f.request('/api/sync', post({}));
  const before = (await f.request('/api/bootstrap')).json;
  const calendar = (await f.request('/api/calendar.ics')).raw;
  await f.app.close();
  const legacy = new DatabaseSync(join(f.dataDir, 'assistant.sqlite'));
  try { legacy.exec('DROP TABLE documents;'); } finally { legacy.close(); }
  const upgraded = await f.start();
  const upgradedBoot = (await upgraded.request('/api/bootstrap')).json;
  assert.deepEqual(upgradedBoot, before, 'An empty new table does not rewrite legacy records or settings');
  assert.equal((await upgraded.request('/api/calendar.ics')).raw, calendar);
  const doc = await upgraded.document(owner.id, { type: 'i20', status: 'needs_review', reviewOn: '2028-02-29', expiresOn: '', note: 'Saved after upgrade' });
  await upgraded.app.close();
  const restarted = await f.start();
  const restored = (await restarted.request('/api/bootstrap')).json;
  assert.deepEqual(restored.documents, [doc]);
  for (const key of ['profiles', 'deadlines', 'updates', 'sources', 'settings', 'health']) assert.deepEqual(restored[key], before[key]);
  assert.equal((await restarted.request('/api/calendar.ics')).raw, calendar);
  assert.equal((await restarted.request(`/api/profiles/${owner.id}`, { method: 'DELETE' })).status, 200);
  assert.deepEqual((await restarted.request('/api/bootstrap')).json.documents, []);
});
