// Website prototype mode for the Compass app.
//
// Loaded before app.js on the static site only. It answers the app's /api/*
// requests from snapshot.json, keeps any edits in this browser tab (a reload
// starts over), and explains that live features need the local app.
// The local app (companion/server.mjs) never loads this file.
import { askAdvisor, deriveFollowUps } from './advisor.mjs';

const LIVE_ONLY = 'This website is a click-through prototype with saved sample data. Syncing and settings work in the local app.';
const prototypeKey = 'calstudent-compass.prototype.v1';
const seedKey = 'calstudent-compass.site-prototype';
const SEED_VERSION = '2';
const CONNECTED = { qoder: true, gmail: true, googleCalendar: true, appleCalendar: true };

// Skip first-run setup and turn on the Qoder CLI, Gmail, Google Calendar and
// Apple Calendar previews. Re-applied whenever SEED_VERSION changes.
try {
  if (localStorage.getItem(seedKey) !== SEED_VERSION) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(prototypeKey) || 'null'); } catch {}
    localStorage.setItem(prototypeKey, JSON.stringify({
      version: 1, completed: true,
      notificationLanguage: typeof saved?.notificationLanguage === 'string' ? saved.notificationLanguage : 'en',
      morningTime: typeof saved?.morningTime === 'string' ? saved.morningTime : '08:00',
      notifications: false, connections: { ...CONNECTED },
    }));
    localStorage.setItem(seedKey, SEED_VERSION);
  }
} catch { /* storage blocked: the app shows setup instead */ }

// Fictional connector data shown as "connected" in the prototype.
function sampleConnectors(today) {
  const at = (days, time) => {
    const date = new Date(`${today}T${time}:00`);
    date.setDate(date.getDate() + days);
    return date.toISOString();
  };
  const checkedAt = at(0, '08:00');
  return {
    qoder: { enabled: true, status: 'connected', lastCheckedAt: checkedAt, details: { path: '/usr/local/bin/qoder', version: '1.4.2 (sample)' } },
    googleCalendar: {
      enabled: true, status: 'connected', lastCheckedAt: checkedAt, hasToken: true,
      events: [
        { title: 'Career center: CPT offer letter review', start: at(2, '10:00'), calendar: 'Sample · Google Calendar' },
        { title: 'Meet faculty adviser about CPT course', start: at(5, '14:30'), calendar: 'Sample · Google Calendar' },
        { title: 'Internship recruiter call', start: at(9, '11:00'), calendar: 'Sample · Google Calendar' },
      ],
    },
    gmail: {
      enabled: true, status: 'connected', lastCheckedAt: checkedAt, hasToken: true,
      messages: [
        { from: 'Internship recruiter (sample)', subject: 'Your Summer 2027 offer letter', snippet: 'Attached is your offer letter with start date June 1, 2027, job title and work location.', date: at(-1, '16:20'), unread: true },
        { from: 'International office (sample)', subject: 'CPT request checklist', snippet: 'Before you apply, confirm your course enrollment and bring a complete offer letter.', date: at(-3, '09:05'), unread: false },
        { from: 'Department adviser (sample)', subject: 'CPT course enrollment', snippet: 'Your internship course for Summer 2027 is approved. Please register before May 1.', date: at(-6, '13:40'), unread: false },
      ],
    },
    appleCalendar: {
      enabled: true, status: 'connected', lastCheckedAt: checkedAt, error: null,
      events: [
        { title: 'Winter travel: visit family', start: at(14, '09:00'), calendar: 'Sample · Personal' },
        { title: 'Submit CPT application (reminder)', start: at(30, '09:00'), calendar: 'Sample · Personal' },
      ],
    },
  };
}

const snapshotUrl = new URL('./snapshot.json', import.meta.url);
const ready = fetch(snapshotUrl, { cache: 'no-store' }).then((response) => {
  if (!response.ok) throw new Error(`snapshot.json → HTTP ${response.status}`);
  return response.json();
}).then((snapshot) => {
  const { profiles, deadlines, documents, updates, ...rest } = snapshot.bootstrap;
  return { rest, tables: { profiles, deadlines, documents, updates }, connectors: sampleConnectors(rest.today), calendars: snapshot.calendars ?? {} };
});

const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
const fail = (status, error) => json(status, { error });

function bootstrap(store) {
  const { profiles, deadlines, documents, updates } = store.tables;
  return {
    ...store.rest,
    profiles: structuredClone(profiles), deadlines: structuredClone(deadlines),
    documents: structuredClone(documents), updates: structuredClone(updates),
    followUps: deriveFollowUps({ deadlines, documents, updates }),
  };
}

async function handle(path, method, body) {
  const store = await ready;
  const { tables } = store;
  const find = (table, id) => tables[table].find((row) => row.id === id);

  if (path === '/api/bootstrap' && method === 'GET') return json(200, bootstrap(store));
  if (path === '/api/connectors' && method === 'GET') return json(200, structuredClone(store.connectors));
  const connectorRoutes = {
    '/api/connectors/qoder/status': () => {},
    '/api/connectors/google-calendar/events': () => {},
    '/api/connectors/gmail/messages': () => {},
    '/api/connectors/apple-calendar/events': () => { Object.assign(store.connectors.appleCalendar, sampleConnectors(store.rest.today).appleCalendar); },
    '/api/connectors/apple-calendar/disconnect': () => { Object.assign(store.connectors.appleCalendar, { enabled: false, status: 'disconnected', events: [] }); },
    '/api/connectors/google/auth': () => { Object.assign(store.connectors[body?.connectorId === 'gmail' ? 'gmail' : 'googleCalendar'], sampleConnectors(store.rest.today)[body?.connectorId === 'gmail' ? 'gmail' : 'googleCalendar']); },
    '/api/connectors/google/disconnect': () => { Object.assign(store.connectors[body?.connectorId === 'gmail' ? 'gmail' : 'googleCalendar'], { enabled: false, status: 'disconnected', hasToken: false, events: [], messages: [] }); },
  };
  if (method === 'POST' && Object.hasOwn(connectorRoutes, path)) {
    connectorRoutes[path]();
    return json(200, structuredClone(store.connectors));
  }
  if (path === '/api/advisor/ask' && method === 'POST') {
    const profile = body?.profileId ? find('profiles', body.profileId) ?? null : null;
    return json(200, askAdvisor(String(body?.question ?? ''), profile, store.rest.advisorKnowledge));
  }
  if (path === '/api/demo' && method === 'POST') return json(200, bootstrap(store));
  if (path === '/api/demo/clear' && method === 'POST') {
    for (const table of Object.keys(tables)) tables[table] = tables[table].filter((row) => !row.isDemo);
    return json(200, bootstrap(store));
  }

  const create = /^\/api\/(profiles|deadlines|documents)$/.exec(path);
  if (create && method === 'POST') {
    const [, table] = create;
    const owner = table === 'profiles' ? null : find('profiles', body?.profileId);
    if (table !== 'profiles' && !owner) return fail(404, 'Item not found.');
    const row = { ...body, id: crypto.randomUUID(), isDemo: owner?.isDemo ?? false };
    if (table === 'deadlines') row.sourceId ??= null;
    tables[table].push(row);
    return json(201, row);
  }

  const item = /^\/api\/(profiles|deadlines|documents|updates)\/([^/]+)$/.exec(path);
  if (item) {
    const [, table, rawId] = item;
    const id = decodeURIComponent(rawId);
    const existing = find(table, id);
    if (!existing) return fail(404, 'Item not found.');
    if (method === 'PATCH') {
      const { id: _ignored, isDemo: _keep, ...changes } = body ?? {};
      Object.assign(existing, changes);
      return json(200, existing);
    }
    if (method === 'DELETE' && table !== 'updates') {
      tables[table] = tables[table].filter((row) => row.id !== id);
      if (table === 'profiles') {
        tables.deadlines = tables.deadlines.filter((row) => row.profileId !== id);
        tables.documents = tables.documents.filter((row) => row.profileId !== id);
      }
      return json(200, { deleted: true });
    }
    return fail(405, 'Method not allowed.');
  }

  if (path.startsWith('/api/')) return fail(501, LIVE_ONLY);
  return null;
}

// Answer the app's API calls; everything else goes to the network as usual.
const networkFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  const path = url.pathname.slice(url.pathname.indexOf('/api/'));
  if (url.origin !== location.origin || !url.pathname.includes('/api/')) return networkFetch(input, init);
  const method = (init.method ?? 'GET').toUpperCase();
  let body = null;
  try { body = init.body ? JSON.parse(init.body) : null; } catch { return fail(400, 'Invalid JSON body.'); }
  return (await handle(path, method, body)) ?? networkFetch(input, init);
};

// "Export calendar" downloads the calendar file saved with the snapshot.
document.addEventListener('click', async (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href*="/api/calendar.ics"]') : null;
  if (!link) return;
  event.preventDefault();
  const { calendars } = await ready;
  const profileId = new URL(link.href, location.href).searchParams.get('profileId');
  const text = (profileId && calendars[profileId]) || calendars.all || 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';
  const download = document.createElement('a');
  download.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  download.download = 'calstudent-deadlines.ics';
  download.click();
  setTimeout(() => URL.revokeObjectURL(download.href), 1000);
}, true);

// A slim bar that says what this is and leads back to the landing page.
function addBanner() {
  const bar = document.createElement('div');
  bar.className = 'site-prototype-bar';
  bar.innerHTML = '<a href="../">← Back to Cal Student Compass</a><span>App prototype · saved sample data · changes reset on reload</span>';
  document.body.prepend(bar);
}
if (document.body) addBanner(); else document.addEventListener('DOMContentLoaded', addBanner, { once: true });
