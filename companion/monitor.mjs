import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_SNAPSHOT_BYTES = 128 * 1024;
const MAX_SNAPSHOT_CHARS = 30_000;
const TRUNCATION_MARKER = '\n\n[Snapshot truncated; review the official source for full text.]';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUMMARY = 'Page content changed. Review the source before acting.';
const REBASE_NOTICE = 'Previous snapshot is unavailable; a new baseline was established without a change comparison.';

class MonitorError extends Error {
  constructor(message, { fatal = false, httpStatus = null } = {}) {
    super(message);
    this.name = 'MonitorError';
    this.fatal = fatal;
    this.httpStatus = httpStatus;
  }
}

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** An explicit port and a literal loopback host are required, before URL normalization. */
export function validateMonitorUrl(raw) {
  const invalid = () => new Error('Monitor URL must be an HTTP loopback origin with an explicit port and no credentials, path, query, or fragment.');
  if (typeof raw !== 'string' || raw.length > 200) throw invalid();
  // Do not let WHATWG URL normalization hide numeric-host aliases, userinfo,
  // backslashes, whitespace, percent escapes, or dot/encoded path segments.
  const match = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})\/?$/i.exec(raw);
  if (!match || match[0] !== raw || Number(match[2]) > 65535) throw invalid();
  try {
    return new URL(raw).origin;
  } catch {
    throw invalid();
  }
}

function validTimestamp(value) {
  const key = typeof value === 'number' ? String(value) : value;
  return typeof key === 'string' && /^(0|[1-9][0-9]{0,11})$/.test(key)
    && Number(key) > 0 && Number(key) <= 253402300799;
}

function isoTimestamp(value) {
  return new Date(Number(value) * 1000).toISOString();
}

function validateSource(source, catalogUrls) {
  const invalid = () => new MonitorError('Source must be a bundled public official HTTPS URL without credentials, templates, or a nonstandard port.');
  if (typeof source.title !== 'string' || !source.title.trim() || source.title.length > 5000
    || typeof source.url !== 'string' || source.url.length > 5000
    || /[\s\\{}\x00-\x1f\x7f]/u.test(source.url)) throw invalid();
  let url;
  try {
    url = new URL(source.url);
  } catch {
    throw invalid();
  }
  const host = url.hostname;
  const official = host.endsWith('.gov') || host === 'berkeley.edu'
    || host.endsWith('.berkeley.edu') || host === 'admission.universityofcalifornia.edu';
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
    || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(host) || !official
    || !catalogUrls.has(source.url)) throw invalid();
}

async function loadCatalogUrls() {
  try {
    const catalog = JSON.parse(await readFile(new URL('./data/sources.json', import.meta.url), 'utf8'));
    if (!Array.isArray(catalog) || !catalog.length
      || catalog.some((source) => !isRecord(source) || typeof source.url !== 'string')) throw new Error();
    return new Set(catalog.map((source) => source.url));
  } catch {
    throw new Error('Bundled source catalog is unavailable or invalid.');
  }
}

function cancelBody(response) {
  if (response?.body && !response.body.locked) {
    void response.body.cancel().catch(() => {});
  }
}

async function boundedText(response, snapshot, signal) {
  if (response.body === null) return '';
  if (typeof response.body?.getReader !== 'function') {
    throw new MonitorError('Monitor returned an invalid response body.');
  }
  const limit = snapshot ? MAX_SNAPSHOT_BYTES : MAX_JSON_BYTES;
  if (!snapshot && Number(response.headers.get('content-length')) > limit) {
    throw new MonitorError('Monitor response exceeded the size limit.');
  }
  const reader = response.body.getReader();
  const abortRead = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', abortRead, { once: true });
  const decoder = new TextDecoder('utf-8');
  let bytes = 0;
  let text = '';
  let truncated = false;
  let completed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        text += decoder.decode();
        completed = true;
        break;
      }
      if (!(value instanceof Uint8Array)) throw new MonitorError('Monitor returned an invalid response body.');
      if (bytes + value.byteLength > limit && !snapshot) {
        throw new MonitorError('Monitor response exceeded the size limit.');
      }
      const remaining = limit - bytes;
      text += decoder.decode(value.subarray(0, remaining), { stream: true });
      bytes += value.byteLength;
      if (snapshot && (text.length > MAX_SNAPSHOT_CHARS || bytes > limit)) {
        truncated = true;
        break;
      }
    }
  } finally {
    // Cancellation also bounds an endless or unexpectedly large snapshot stream.
    if (!completed) void reader.cancel().catch(() => {});
    signal.removeEventListener('abort', abortRead);
    reader.releaseLock();
  }
  if (snapshot && (truncated || text.length > MAX_SNAPSHOT_CHARS)) {
    let prefix = text.slice(0, MAX_SNAPSHOT_CHARS - TRUNCATION_MARKER.length);
    if (/[\uD800-\uDBFF]$/.test(prefix)) prefix = prefix.slice(0, -1);
    return prefix + TRUNCATION_MARKER;
  }
  return text;
}

function makeRequester(origin, apiKey, fetchImpl) {
  return async function request(path, { method = 'GET', body, snapshot = false, raw = false } = {}) {
    const url = new URL(path, origin);
    if (url.origin !== origin || !url.pathname.startsWith('/api/v1/watch') || url.search || url.hash) {
      throw new MonitorError('Unsafe monitor request URL.');
    }
    const controller = new AbortController();
    let response;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new MonitorError('Monitor request timed out.'));
      }, REQUEST_TIMEOUT_MS);
    });
    try {
      // The deadline covers both headers and streamed body reads, even for a
      // custom fetch implementation that does not honor AbortSignal.
      return await Promise.race([deadline, (async () => {
        response = await fetchImpl(url.href, {
          method,
          headers: {
            'x-api-key': apiKey,
            accept: snapshot || raw ? 'text/plain, application/json' : 'application/json',
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        });
        controller.signal.throwIfAborted();
        if (!response || !Number.isInteger(response.status) || !response.headers?.get) {
          throw new MonitorError('Monitor returned an invalid response.');
        }
        if (response.redirected || (response.url && response.url !== url.href)
          || (response.status >= 300 && response.status < 400)) {
          throw new MonitorError('Monitor redirects are not allowed.');
        }
        if (response.status === 401 || response.status === 403) {
          throw new MonitorError('Monitor authentication failed; check the API key locally.', { fatal: true });
        }
        if (response.status < 200 || response.status >= 300) {
          throw new MonitorError(`Monitor request failed (HTTP ${response.status}).`, { httpStatus: response.status });
        }
        if (snapshot && !/^text\/plain(?:;|$)/i.test(response.headers.get('content-type') || '')) {
          throw new MonitorError('Monitor snapshot was not plain text.');
        }
        const text = await boundedText(response, snapshot, controller.signal);
        controller.signal.throwIfAborted();
        if (snapshot || raw) return text;
        try {
          return JSON.parse(text);
        } catch {
          throw new MonitorError('Monitor returned malformed JSON.');
        }
      })()]);
    } catch (error) {
      controller.abort();
      cancelBody(response);
      // Never propagate fetch errors, response bodies, statusText, or causes:
      // those can echo authentication headers and other untrusted content.
      throw error instanceof MonitorError ? error
        : new MonitorError('Monitor request failed; check the local monitor connection.');
    } finally {
      clearTimeout(timer);
    }
  };
}

async function listWatches(request) {
  try {
    const data = await request('/api/v1/watch');
    if (!isRecord(data)) throw new MonitorError('Monitor returned a malformed watch list.');
    const watches = new Map();
    for (const [id, watch] of Object.entries(data)) {
      if (!UUID.test(id) || !isRecord(watch) || typeof watch.url !== 'string'
        || (watch.uuid !== undefined && watch.uuid !== id)) {
        throw new MonitorError('Monitor returned a malformed watch list.');
      }
      watches.set(id, watch);
    }
    return watches;
  } catch (error) {
    throw new MonitorError(`Unable to list monitor watches. ${error instanceof MonitorError ? error.message : 'Monitor unavailable.'}`, { fatal: true });
  }
}

function findWatch(watches, url, preferredId) {
  if (watches.get(preferredId)?.url === url) return preferredId;
  return [...watches.keys()].sort().find((id) => watches.get(id).url === url) ?? null;
}

function historyKeys(history) {
  if (!isRecord(history) || Object.entries(history).some(([key, path]) =>
    !validTimestamp(key) || typeof path !== 'string' || !path.length)) {
    throw new MonitorError('Monitor returned malformed snapshot history.');
  }
  // Paths in history are opaque server filenames, NEVER URLs to fetch.
  return Object.keys(history).sort((a, b) => Number(a) - Number(b));
}

/** Explicit opt-in only: no remote work, timers, or watch registration on import. */
export async function syncMonitor({ baseUrl, apiKey, sources, previousState = {}, fetchImpl = globalThis.fetch } = {}) {
  const origin = validateMonitorUrl(baseUrl);
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]{1,4096}$/.test(apiKey)) {
    throw new Error('A valid monitor API key is required.');
  }
  if (typeof fetchImpl !== 'function' || !Array.isArray(sources) || !isRecord(previousState)
    || sources.some((source) => !isRecord(source) || typeof source.id !== 'string' || !source.id.length || source.id.length > 200)
    || new Set(sources.map((source) => source.id)).size !== sources.length) {
    throw new Error('Monitor sync requires a sources array with unique IDs, a state map, and a fetch function.');
  }
  const sourceStates = Object.fromEntries(sources.map((source) => {
    const old = Object.hasOwn(previousState, source.id) && isRecord(previousState[source.id]) ? previousState[source.id] : {};
    return [source.id, {
      watchId: old.watchId ?? null,
      lastTimestamp: old.lastTimestamp ?? null,
      lastCheckedAt: old.lastCheckedAt ?? null,
      status: 'pending',
      error: null,
    }];
  }));
  const updates = [];
  if (!sources.length) return { updates, sourceStates, lastSyncAt: new Date().toISOString() };
  const catalogUrls = await loadCatalogUrls();
  const request = makeRequester(origin, apiKey, fetchImpl);
  let watches = await listWatches(request);
  const registrations = new Set();

  for (const source of sources) {
    const state = sourceStates[source.id];
    const oldWatchId = state.watchId;
    const oldTimestamp = state.lastTimestamp;
    try {
      validateSource(source, catalogUrls);
      if (oldTimestamp !== null && !validTimestamp(oldTimestamp)) {
        throw new MonitorError('Saved monitor baseline has an invalid timestamp.');
      }
      let watchId = findWatch(watches, source.url, oldWatchId);
      if (!watchId && !registrations.has(source.url)) {
        registrations.add(source.url);
        // Only explicitly selected catalog URL/title leave the companion. Never
        // spread source metadata, profiles, headers, proxies, or browser steps.
        const result = await request('/api/v1/watch', {
          method: 'POST',
          body: {
            url: source.url,
            title: source.title,
            time_between_check: { weeks: 0, days: 1, hours: 0, minutes: 0, seconds: 0 },
            time_between_check_use_default: false,
            llm_backend_profile: false,
          },
          raw: true,
        });
        let created;
        try { created = JSON.parse(result); } catch { /* Documented response is plain OK. */ }
        if (isRecord(created) && typeof created.uuid === 'string' && UUID.test(created.uuid)) {
          watchId = created.uuid;
          watches.set(watchId, { url: source.url });
        } else if (result.trim() === 'OK') {
          watches = await listWatches(request);
          watchId = findWatch(watches, source.url, oldWatchId);
        } else {
          throw new MonitorError('Monitor returned an invalid watch registration response.');
        }
      }
      if (!watchId) continue; // Registration accepted but not visible yet; do not poll.
      let watch = watches.get(watchId);
      if (!Object.hasOwn(watch, 'last_error') || !Object.hasOwn(watch, 'last_checked')) {
        watch = await request(`/api/v1/watch/${watchId}`);
        if (!isRecord(watch) || watch.url !== source.url) {
          throw new MonitorError('Monitor watch does not match the selected source.');
        }
        watches.set(watchId, watch);
      }
      const lastError = watch.last_error;
      if (!(lastError === null || typeof lastError === 'boolean' || typeof lastError === 'string')
        || !(watch.last_checked === null || watch.last_checked === 0 || validTimestamp(watch.last_checked))) {
        throw new MonitorError('Monitor returned invalid watch check metadata.');
      }
      if (validTimestamp(watch.last_checked)) state.lastCheckedAt = isoTimestamp(watch.last_checked);
      if (lastError) {
        throw new MonitorError('The monitor reports a blocked or failed source fetch; review the official source directly.');
      }
      const sameWatch = watchId === oldWatchId;
      const commit = (timestamp, status = 'ok', error = null) => {
        state.watchId = watchId;
        state.lastTimestamp = timestamp;
        state.status = status;
        state.error = error;
      };
      if (!validTimestamp(watch.last_checked) || lastError === null || watch.paused) {
        commit(sameWatch ? oldTimestamp : null, 'pending');
        if (!sameWatch) state.lastCheckedAt = validTimestamp(watch.last_checked) ? isoTimestamp(watch.last_checked) : null;
        continue;
      }
      const keys = historyKeys(await request(`/api/v1/watch/${watchId}/history`));
      if (!keys.length) {
        commit(sameWatch ? oldTimestamp : null, 'pending');
        continue;
      }
      const latest = keys.at(-1);
      const from = sameWatch && oldTimestamp !== null ? String(oldTimestamp) : null;
      if (from !== null && Number(latest) < Number(from)) {
        commit(oldTimestamp, 'pending', 'Available history is older than the saved baseline; no comparison was made.');
        continue;
      }
      const after = await request(`/api/v1/watch/${watchId}/history/${latest}`, { snapshot: true });
      if (from === null || from === latest) {
        commit(latest);
        continue;
      }
      if (!keys.includes(from)) {
        commit(latest, 'pending', REBASE_NOTICE);
        continue;
      }
      let before;
      try {
        before = await request(`/api/v1/watch/${watchId}/history/${from}`, { snapshot: true });
      } catch (error) {
        if (error instanceof MonitorError && error.httpStatus === 404) {
          commit(latest, 'pending', REBASE_NOTICE);
          continue;
        }
        throw error;
      }
      updates.push({
        id: `monitor-${createHash('sha256').update(JSON.stringify([source.id, from, latest])).digest('hex')}`,
        sourceId: source.id,
        title: source.title,
        summary: SUMMARY,
        before,
        after,
        detectedAt: isoTimestamp(latest),
        status: 'unreviewed',
        policyType: 'unclassified',
        isDemo: false,
      });
      commit(latest);
    } catch (error) {
      if (error instanceof MonitorError && error.fatal) throw error;
      state.watchId = oldWatchId;
      state.lastTimestamp = oldTimestamp;
      state.status = 'error';
      state.error = error instanceof MonitorError ? error.message : 'Unable to sync this source with the local monitor.';
    }
  }
  return { updates, sourceStates, lastSyncAt: new Date().toISOString() };
}
