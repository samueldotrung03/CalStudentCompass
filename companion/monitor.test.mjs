import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { syncMonitor, validateMonitorUrl } from './monitor.mjs';

const BASE = 'http://127.0.0.1:5000';
const KEY = 'test-secret-api-key-never-echo';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const CREATED = '33333333-3333-4333-8333-333333333333';
const T1 = '1700000000';
const T2 = '1700086400';
const T3 = '1700172800';
const source = {
  id: 'uscis-f1-opt',
  title: 'USCIS: Optional Practical Training (OPT) for F-1 Students',
  url: 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students',
};
const otherSource = {
  id: 'berkeley-f1-cpt',
  title: 'Berkeley International Office: F-1 Curricular Practical Training (CPT)',
  url: 'https://internationaloffice.berkeley.edu/students/employment/cpt',
};
const ucSource = {
  id: 'uc-system-passports-visas',
  title: 'University of California Admissions: Passports and Visas',
  url: 'https://admission.universityofcalifornia.edu/admission-requirements/international-applicants/passports-visas/',
};
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json' },
});
const plain = (text, status = 200) => new Response(text, {
  status, headers: { 'content-type': 'text/plain; charset=utf-8' },
});
const iso = (timestamp) => new Date(Number(timestamp) * 1000).toISOString();
const oldState = (watchId = A, lastTimestamp = T1) => ({
  watchId, lastTimestamp, lastCheckedAt: iso(T1), status: 'ok', error: null,
});
const watch = (selected = source, extra = {}) => ({
  url: selected.url, last_checked: Number(T2), last_error: false, paused: false, ...extra,
});

// A wholly in-memory implementation of the documented API shapes. Any unexpected
// request is recorded as a test failure, never sent to a real network.
function monitor({ watches = { [A]: watch() }, histories = { [A]: { [T1]: '/server/a.txt' } },
  snapshots = { [A]: { [T1]: 'original text', [T2]: 'revised text', [T3]: 'third text' } },
  intercept, createResponse = () => json({ uuid: CREATED }, 201),
  createdWatch = { last_checked: 0, last_error: false, paused: false },
} = {}) {
  const calls = [];
  const unexpected = [];
  const fetchImpl = async (raw, options) => {
    const url = new URL(raw);
    const call = { url, options };
    calls.push(call);
    assert.equal(url.origin, BASE);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers['x-api-key'], KEY);
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(url.search, '');
    assert.ok(['GET', 'POST'].includes(options.method));
    if (intercept) {
      const response = await intercept(call);
      if (response !== undefined) return response;
    }
    const path = url.pathname;
    if (options.method === 'GET' && path === '/api/v1/watch') return json(watches);
    if (options.method === 'POST' && path === '/api/v1/watch') {
      const body = JSON.parse(options.body);
      watches[CREATED] = { url: body.url, ...createdWatch };
      histories[CREATED] ??= {};
      snapshots[CREATED] ??= {};
      return createResponse();
    }
    const match = /^\/api\/v1\/watch\/([^/]+)(?:\/history(?:\/([^/]+))?)?$/.exec(path);
    if (options.method === 'GET' && match) {
      const [, id, timestamp] = match;
      if (!watches[id]) return plain('Watch not found', 404);
      if (timestamp) return Object.hasOwn(snapshots[id] ?? {}, timestamp)
        ? plain(snapshots[id][timestamp]) : plain('Snapshot not found', 404);
      if (path.endsWith('/history')) return json(Object.hasOwn(histories, id) ? histories[id] : {});
      return json(watches[id]);
    }
    unexpected.push(`${options.method} ${path}`);
    throw new Error(`Unexpected fake request: ${path}`);
  };
  return { calls, unexpected, watches, histories, snapshots, fetchImpl };
}

async function sync(remote, options = {}) {
  const result = await syncMonitor({ baseUrl: BASE, apiKey: KEY, sources: [source], fetchImpl: remote.fetchImpl, ...options });
  assert.deepEqual(remote.unexpected, []);
  assert.ok(Number.isFinite(Date.parse(result.lastSyncAt)));
  return result;
}

function safeError(error) {
  assert.ok(error instanceof Error);
  assert.ok(!error.message.includes(KEY));
  assert.ok(!String(error.stack).includes(KEY));
  assert.ok(!JSON.stringify(error).includes(KEY));
  assert.equal(error.cause, undefined);
  return true;
}

for (const [raw, expected] of [
  ['http://127.0.0.1:5000', BASE],
  ['http://127.0.0.1:5000/', BASE],
  ['HTTP://LOCALHOST:8080/', 'http://localhost:8080'],
  ['http://[::1]:65535/', 'http://[::1]:65535'],
  ['http://localhost:80/', 'http://localhost'],
]) {
  test(`validates and normalizes loopback origin ${raw}`, () => {
    assert.equal(validateMonitorUrl(raw), expected);
  });
}

test('rejects deceptive, encoded, non-loopback, and non-HTTP monitor URLs', () => {
  const invalid = [
    undefined, null, {}, new URL(BASE), '', 'localhost:5000', 'http://localhost',
    'https://localhost:5000', 'file:///etc/passwd', 'ftp://127.0.0.1:5000',
    'http://example.gov:5000', 'http://localhost.evil.test:5000',
    'http://localhost.:5000', 'http://127.0.0.2:5000', 'http://0.0.0.0:5000',
    'http://127.1:5000', 'http://2130706433:5000', 'http://0x7f000001:5000',
    'http://0177.0.0.1:5000', 'http://[::ffff:127.0.0.1]:5000',
    'http://[0:0:0:0:0:0:0:1]:5000', 'http://[::1%25lo0]:5000',
    'http://user:password@localhost:5000', 'http://@localhost:5000',
    'http://localhost:5000@evil.test', 'http://evil.test@localhost:5000',
    'http://local%68ost:5000', 'http://%31%32%37.0.0.1:5000',
    'http://localhost:5000/api/v1', 'http://localhost:5000//',
    'http://localhost:5000/.', 'http://localhost:5000/..',
    'http://localhost:5000/%2e', 'http://localhost:5000/%2e%2e/',
    'http://localhost:5000/%2f', 'http://localhost:5000/%252f',
    'http://localhost:5000\\evil', 'http://localhost:5000?key=value',
    'http://localhost:5000?', 'http://localhost:5000#',
    'http://localhost:0', 'http://localhost:65536', 'http://localhost:05000',
    'http://localhost:-1', 'http://localhost:1e3',
    ` ${BASE}`, `${BASE} `, `${BASE}\n`, 'http://local\thost:5000',
  ];
  for (const value of invalid) assert.throws(() => validateMonitorUrl(value), Error, String(value));
});

test('module import performs no fetch or registration', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', () => { calls += 1; throw new Error('Network forbidden'); });
  await import('./monitor.mjs?import-safety-test');
  assert.equal(calls, 0);
});

test('empty explicit sync has no remote calls', async () => {
  const remote = monitor();
  const result = await sync(remote, { sources: [] });
  assert.deepEqual(result.updates, []);
  assert.deepEqual(result.sourceStates, {});
  assert.equal(remote.calls.length, 0);
});

test('invalid configuration fails safely before any fetch', async () => {
  const remote = monitor();
  for (const options of [
    { baseUrl: 'https://evil.test' }, { apiKey: '' }, { apiKey: `${KEY}\n` },
    { sources: {} }, { sources: [source, source] }, { sources: [{ ...source, id: '' }] },
    { previousState: null }, { fetchImpl: null },
  ]) {
    await assert.rejects(syncMonitor({ baseUrl: BASE, apiKey: KEY, sources: [source], fetchImpl: remote.fetchImpl, ...options }), safeError);
  }
  assert.equal(remote.calls.length, 0);
});

test('baseline reads the immutable newest snapshot and invents no update', async () => {
  const remote = monitor({ histories: { [A]: { [T2]: '/server/new.txt', [T1]: '/server/old.txt' } } });
  const result = await sync(remote);
  assert.deepEqual(result.updates, []);
  assert.deepEqual(result.sourceStates[source.id], {
    watchId: A, lastTimestamp: T2, lastCheckedAt: iso(T2), status: 'ok', error: null,
  });
  assert.deepEqual(remote.calls.map((call) => call.url.pathname), [
    '/api/v1/watch', `/api/v1/watch/${A}/history`, `/api/v1/watch/${A}/history/${T2}`,
  ]);
});

test('newer snapshot emits one deterministic unreviewed and unclassified event', async () => {
  const remote = monitor({ histories: { [A]: { [T1]: '/old', [T2]: '/new', [T3]: '/newest' } } });
  const previousState = { [source.id]: oldState() };
  const original = structuredClone(previousState);
  const result = await sync(remote, { previousState });
  assert.deepEqual(previousState, original);
  const digest = createHash('sha256').update(JSON.stringify([source.id, T1, T3])).digest('hex');
  assert.deepEqual(result.updates, [{
    id: `monitor-${digest}`, sourceId: source.id, title: source.title,
    summary: 'Page content changed. Review the source before acting.',
    before: 'original text', after: 'third text', detectedAt: iso(T3),
    status: 'unreviewed', policyType: 'unclassified', isDemo: false,
  }]);
  assert.equal(result.sourceStates[source.id].lastTimestamp, T3);
  const retry = await sync(remote, { previousState });
  assert.equal(retry.updates[0].id, result.updates[0].id);
  const repeated = await sync(remote, { previousState: result.sourceStates });
  assert.deepEqual(repeated.updates, []);
});

test('numeric saved timestamps compare correctly without duplicate events', async () => {
  const result = await sync(monitor(), { previousState: { [source.id]: oldState(A, Number(T1)) } });
  assert.deepEqual(result.updates, []);
  assert.equal(result.sourceStates[source.id].lastTimestamp, T1);
});

test('registration is explicit, daily, and never forwards source/profile extras', async () => {
  const remote = monitor({ watches: {} });
  const result = await sync(remote, { sources: [{
    ...source, profile: { secret: 'not-sent' }, headers: { authorization: 'not-sent' },
    proxy: 'not-sent', browser_steps: ['not-sent'],
  }] });
  const posts = remote.calls.filter(({ options }) => options.method === 'POST');
  assert.equal(posts.length, 1);
  assert.deepEqual(JSON.parse(posts[0].options.body), {
    url: source.url, title: source.title,
    time_between_check: { weeks: 0, days: 1, hours: 0, minutes: 0, seconds: 0 },
    time_between_check_use_default: false, llm_backend_profile: false,
  });
  assert.equal(posts[0].options.headers['content-type'], 'application/json');
  assert.deepEqual(result.updates, []);
  assert.deepEqual(result.sourceStates[source.id], {
    watchId: CREATED, lastTimestamp: null, lastCheckedAt: null, status: 'pending', error: null,
  });
});

test('documented plain OK creation response is resolved by one list refresh', async () => {
  const remote = monitor({ watches: {}, createResponse: () => plain('OK') });
  const result = await sync(remote);
  assert.equal(result.sourceStates[source.id].watchId, CREATED);
  assert.equal(result.sourceStates[source.id].status, 'pending');
  assert.equal(remote.calls.filter(({ url }) => url.pathname === '/api/v1/watch').length, 3);
});

test('registration with no visible watch stays pending without polling or duplicates', async () => {
  const remote = monitor({ watches: {}, createResponse: () => plain('OK'),
    intercept: ({ url, options }) => options.method === 'GET' && url.pathname === '/api/v1/watch' ? json({}) : undefined,
  });
  const result = await sync(remote, { sources: [source, { ...source, id: 'same-url' }] });
  assert.equal(remote.calls.filter(({ options }) => options.method === 'POST').length, 1);
  assert.equal(result.sourceStates[source.id].status, 'pending');
  assert.equal(result.sourceStates['same-url'].status, 'pending');
  assert.deepEqual(result.updates, []);
});

test('creation followed by empty history is pending even after a successful fetch', async () => {
  const remote = monitor({ watches: {}, createdWatch: { last_checked: Number(T2), last_error: false } });
  const result = await sync(remote);
  assert.equal(result.sourceStates[source.id].status, 'pending');
  assert.equal(result.sourceStates[source.id].lastTimestamp, null);
  assert.deepEqual(result.updates, []);
});

test('only exact raw source URLs match; rendered links and stale watch IDs do not', async () => {
  const remote = monitor({ watches: { [A]: watch(source, {
    url: `${source.url}/`, link: source.url, open_link: source.url,
  }) } });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.equal(result.sourceStates[source.id].watchId, CREATED);
  assert.equal(result.sourceStates[source.id].lastTimestamp, null);
  assert.equal(remote.calls.filter(({ options }) => options.method === 'POST').length, 1);
  assert.deepEqual(result.updates, []);
});

test('changed watch identity establishes a fresh baseline, not a cross-watch diff', async () => {
  const remote = monitor({ watches: { [B]: watch() }, histories: { [B]: { [T2]: '/new' } }, snapshots: { [B]: { [T2]: 'new watch text' } } });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.equal(result.sourceStates[source.id].watchId, B);
  assert.equal(result.sourceStates[source.id].lastTimestamp, T2);
  assert.deepEqual(result.updates, []);
});

test('each official catalog authority is accepted without direct external fetches', async () => {
  for (const selected of [source, otherSource, ucSource]) {
    const remote = monitor({ watches: {} });
    const result = await sync(remote, { sources: [selected] });
    assert.equal(result.sourceStates[selected.id].status, 'pending');
    assert.equal(remote.calls.filter(({ options }) => options.method === 'POST').length, 1);
  }
});

test('rejects noncatalog, deceptive, template, credential, and non-HTTPS source URLs', async () => {
  for (const url of [
    'http://www.uscis.gov/policy-manual', 'https://evil.test/policy',
    'https://127.0.0.1/policy', 'https://www.uscis.gov.evil.test/policy',
    'https://notberkeley.edu/policy', 'https://berkeley.edu.evil.test/policy',
    'https://evil.admission.universityofcalifornia.edu/policy',
    'https://www.uscis.gov/uncatalogued-arbitrary-request',
    `https://user:${KEY}@www.uscis.gov/policy`,
    'https://www.uscis.gov:8443/policy', `${source.url}#fragment`,
    'https://www.uscis.gov/{{unsafe}}', 'https://www.uscis.gov/%7B%7Bunsafe%7D%7D',
    'https://www.uscis.gov\\@evil.test/policy', ` ${source.url}`,
    `${source.url}?redirect=http://127.0.0.1`,
  ]) {
    const remote = monitor({ watches: {} });
    const result = await sync(remote, { sources: [{ ...source, url }] });
    assert.equal(result.sourceStates[source.id].status, 'error', url);
    assert.ok(!result.sourceStates[source.id].error.includes(KEY));
    assert.equal(remote.calls.filter(({ options }) => options.method === 'POST').length, 0, url);
  }
});

test('malformed history is a per-source error preserving the saved baseline', async () => {
  for (const history of [
    null, [], 'invalid', { latest: '/file' }, { '../x': '/file' },
    { '1e9': '/file' }, { '01700000000': '/file' }, { '-1': '/file' },
    { '253402300800': '/file' }, { [T2]: null }, { [T2]: {} }, { [T2]: '' },
  ]) {
    const remote = monitor({ histories: { [A]: history } });
    const result = await sync(remote, { previousState: { [source.id]: oldState() } });
    const state = result.sourceStates[source.id];
    assert.equal(state.status, 'error');
    assert.match(state.error, /malformed snapshot history/);
    assert.equal(state.watchId, A);
    assert.equal(state.lastTimestamp, T1);
    assert.deepEqual(result.updates, []);
  }
});

test('opaque history paths are never used as request URLs', async () => {
  const remote = monitor({ histories: { [A]: { [T1]: 'https://evil.test/steal', [T2]: '//evil.test/steal' } } });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.equal(result.updates.length, 1);
  assert.ok(remote.calls.every(({ url }) => url.origin === BASE));
});

test('blocked current fetch never reports stale history as a successful sync', async () => {
  const remote = monitor({ watches: { [A]: watch(source, { last_error: `HTTP 403 blocked; ${KEY}` }), [B]: watch(otherSource) },
    histories: { [A]: { [T1]: '/old', [T2]: '/new' }, [B]: { [T1]: '/old', [T2]: '/new' } },
    snapshots: { [B]: { [T1]: 'old campus text', [T2]: 'new campus text' } },
  });
  const result = await sync(remote, { sources: [source, otherSource],
    previousState: { [source.id]: oldState(), [otherSource.id]: oldState(B) },
  });
  assert.equal(result.sourceStates[source.id].status, 'error');
  assert.equal(result.sourceStates[source.id].lastTimestamp, T1);
  assert.equal(result.sourceStates[source.id].watchId, A);
  assert.equal(result.sourceStates[source.id].lastCheckedAt, iso(T2));
  assert.ok(!result.sourceStates[source.id].error.includes(KEY));
  assert.ok(!remote.calls.some(({ url }) => url.pathname.startsWith(`/api/v1/watch/${A}/history`)));
  assert.equal(result.sourceStates[otherSource.id].status, 'ok');
  assert.equal(result.updates.length, 1);
  assert.equal(result.updates[0].sourceId, otherSource.id);
});

test('snapshot failures preserve baseline, suppress changes, and hide echoed errors', async () => {
  for (const failure of [() => plain(`secret ${KEY}`, 500), () => { throw new Error(`fetch failed with ${KEY}`); }]) {
    const remote = monitor({ histories: { [A]: { [T1]: '/old', [T2]: '/new' } },
      intercept: ({ url }) => url.pathname.endsWith(`/history/${T2}`) ? failure() : undefined,
    });
    const result = await sync(remote, { previousState: { [source.id]: oldState() } });
    const state = result.sourceStates[source.id];
    assert.equal(state.status, 'error');
    assert.equal(state.watchId, A);
    assert.equal(state.lastTimestamp, T1);
    assert.ok(!state.error.includes(KEY));
    assert.deepEqual(result.updates, []);
  }
});

test('auth failures on list or source requests throw sanitized catastrophic errors', async () => {
  for (const status of [401, 403]) {
    for (const path of ['/api/v1/watch', `/api/v1/watch/${A}/history`]) {
      const remote = monitor({ intercept: ({ url }) => url.pathname === path ? plain(`key ${KEY}`, status) : undefined });
      await assert.rejects(sync(remote), (error) => {
        safeError(error);
        assert.match(error.message, /authentication failed/);
        return true;
      });
    }
  }
});

test('unreachable, oversized, malformed, or failed lists throw safe errors', async () => {
  for (const response of [
    () => { throw new Error(`connect error ${KEY}`); },
    () => plain(`error body ${KEY}`, 500),
    () => plain(`not json ${KEY}`),
    () => json([]),
    () => json({ '../outside': watch() }),
    () => json({ [A]: null }),
    () => new Response('x', { headers: { 'content-length': String(3 * 1024 * 1024) } }),
    () => new Response('x'.repeat(2 * 1024 * 1024 + 1)),
  ]) {
    const remote = monitor({ intercept: ({ url }) => url.pathname === '/api/v1/watch' ? response() : undefined });
    await assert.rejects(sync(remote), (error) => {
      safeError(error);
      assert.match(error.message, /Unable to list monitor watches/);
      return true;
    });
  }
});

test('redirects are refused without sending the API key to any redirected origin', async () => {
  for (const response of [
    () => new Response(null, { status: 302, headers: { location: `https://evil.test/${KEY}` } }),
    () => new Response(null, { status: 307, headers: { location: `${BASE}/other` } }),
    () => {
      const value = json({});
      Object.defineProperty(value, 'redirected', { value: true });
      return value;
    },
    () => {
      const value = json({});
      Object.defineProperty(value, 'url', { value: 'https://evil.test/api/v1/watch' });
      return value;
    },
  ]) {
    const remote = monitor({ intercept: () => response() });
    await assert.rejects(sync(remote), (error) => {
      safeError(error);
      assert.match(error.message, /redirects are not allowed/);
      return true;
    });
    assert.equal(remote.calls.length, 1);
  }
});

test('deleted historic baseline is explicitly rebased without fabricating a comparison', async () => {
  const remote = monitor({ histories: { [A]: { [T2]: '/new' } } });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.deepEqual(result.updates, []);
  assert.equal(result.sourceStates[source.id].lastTimestamp, T2);
  assert.equal(result.sourceStates[source.id].status, 'pending');
  assert.match(result.sourceStates[source.id].error, /without a change comparison/);
  assert.ok(!remote.calls.some(({ url }) => url.pathname.endsWith(`/history/${T1}`)));
  const repeated = await sync(remote, { previousState: result.sourceStates });
  assert.equal(repeated.sourceStates[source.id].status, 'ok');
  assert.deepEqual(repeated.updates, []);
});

test('historic snapshot disappearing after history read rebases only on a 404', async () => {
  const remote = monitor({ histories: { [A]: { [T1]: '/old', [T2]: '/new' } }, snapshots: { [A]: { [T2]: 'new text' } } });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.equal(result.sourceStates[source.id].status, 'pending');
  assert.equal(result.sourceStates[source.id].lastTimestamp, T2);
  assert.deepEqual(result.updates, []);
});

test('deleted newest snapshot is an error, not a successful rebase', async () => {
  const remote = monitor({ histories: { [A]: { [T1]: '/old', [T2]: '/new' } }, snapshots: { [A]: { [T1]: 'old text' } } });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.equal(result.sourceStates[source.id].status, 'error');
  assert.equal(result.sourceStates[source.id].lastTimestamp, T1);
  assert.deepEqual(result.updates, []);
});

test('history rollback and empty history do not move the baseline backwards', async () => {
  for (const history of [{ [T1]: '/old' }, {}]) {
    const result = await sync(monitor({ histories: { [A]: history } }), { previousState: { [source.id]: oldState(A, T2) } });
    assert.equal(result.sourceStates[source.id].lastTimestamp, T2);
    assert.equal(result.sourceStates[source.id].status, 'pending');
    assert.deepEqual(result.updates, []);
  }
});

test('unchecked, paused, and invalid watch metadata cannot become successful', async () => {
  for (const [extra, status] of [
    [{ last_checked: 0 }, 'pending'], [{ last_checked: null, last_error: null }, 'pending'],
    [{ paused: true }, 'pending'], [{ last_error: true }, 'error'],
    [{ last_error: {} }, 'error'], [{ last_checked: 'not-a-time' }, 'error'],
  ]) {
    const result = await sync(monitor({ watches: { [A]: watch(source, extra) } }), { previousState: { [source.id]: oldState() } });
    assert.equal(result.sourceStates[source.id].status, status);
    assert.equal(result.sourceStates[source.id].lastTimestamp, T1);
    assert.deepEqual(result.updates, []);
  }
});

test('oversized snapshots are visibly truncated at 30000 characters with valid Unicode', async () => {
  const remote = monitor({ histories: { [A]: { [T1]: '/old', [T2]: '/new' } },
    snapshots: { [A]: { [T1]: 'a'.repeat(100_000), [T2]: '\u{1f600}'.repeat(50_000) } },
  });
  const result = await sync(remote, { previousState: { [source.id]: oldState() } });
  assert.equal(result.updates.length, 1);
  for (const text of [result.updates[0].before, result.updates[0].after]) {
    assert.ok(text.length <= 30_000);
    assert.match(text, /\[Snapshot truncated; review the official source for full text\.\]$/);
    assert.ok(text.isWellFormed());
  }
});

test('HTML responses are rejected rather than misrepresented as plain snapshot text', async () => {
  const remote = monitor({ intercept: ({ url }) => url.pathname.endsWith(`/history/${T1}`)
    ? new Response('<html>Login or access denied</html>', { headers: { 'content-type': 'text/html' } }) : undefined,
  });
  const result = await sync(remote);
  assert.equal(result.sourceStates[source.id].status, 'error');
  assert.equal(result.sourceStates[source.id].lastTimestamp, null);
  assert.deepEqual(result.updates, []);
});

test('fetch deadline is bounded even if fetch ignores AbortSignal', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let announce;
  const started = new Promise((resolve) => { announce = resolve; });
  let signal;
  const pending = syncMonitor({ baseUrl: BASE, apiKey: KEY, sources: [source], fetchImpl: (_url, options) => {
    signal = options.signal;
    announce();
    return new Promise(() => {});
  } });
  await started;
  const rejected = assert.rejects(pending, (error) => {
    safeError(error);
    assert.match(error.message, /timed out/);
    return true;
  });
  t.mock.timers.tick(10_001);
  await rejected;
  assert.equal(signal.aborted, true);
});

test('deadline also covers stalled streamed response bodies and cancels them', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let announce;
  let cancelled = false;
  const started = new Promise((resolve) => { announce = resolve; });
  const body = new ReadableStream({ pull() { announce(); }, cancel() { cancelled = true; } });
  const pending = syncMonitor({ baseUrl: BASE, apiKey: KEY, sources: [source], fetchImpl: async () =>
    new Response(body, { headers: { 'content-type': 'application/json' } }),
  });
  await started;
  // The stream can request a pull before fetch starts; wait until its reader is locked.
  while (!body.locked) await new Promise((resolve) => setImmediate(resolve));
  const rejected = assert.rejects(pending, (error) => {
    safeError(error);
    assert.match(error.message, /timed out/);
    return true;
  });
  t.mock.timers.tick(10_001);
  await rejected;
  assert.equal(cancelled, true);
});
