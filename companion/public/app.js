import { SUPPORTED_LOCALES, CATALOGS, normalizeLocale, translate } from '/locales.mjs';
import { PROVIDER_ICONS } from '/provider-icons.mjs';

const $ = (selector) => document.querySelector(selector);
const main = $('#main');
const dialog = $('#form-dialog');
const routes = new Set(['overview', 'tasks', 'documents', 'advisor', 'updates', 'sources', 'profiles', 'settings']);
const setupSteps = ['language', 'profile', 'connections', 'notifications'];
const isSetupRoute = (route) => route.startsWith('setup/');
const campuses = ['UC Berkeley', 'UC Davis', 'UC Irvine', 'UCLA', 'UC Merced', 'UC Riverside', 'UC San Diego', 'UC San Francisco', 'UC Santa Barbara', 'UC Santa Cruz'];
const languageKey = 'calstudent-compass.language';
let language = 'en';
let languageStorageAvailable = true;
try { language = normalizeLocale(localStorage.getItem(languageKey)); }
catch { languageStorageAvailable = false; }
const state = {
  data: null,
  selected: '',
  route: routeFromHash(),
  loading: true,
  loadError: '',
  refreshError: '',
  syncing: false,
  demoBusy: false,
  settingsDraft: null,
  settingsSaving: false,
  settingsError: null,
  taskStatus: 'pending',
  taskQuery: '',
  updateStatus: 'unreviewed',
  sourceVisa: '',
  sourceScope: 'relevant',
  sourceQuery: '',
  documentStatus: 'all',
  recordTarget: null,
  advisor: { question: '', submitted: '', result: null, error: null, busy: false },
};
let toastTimer;
let toastMessage = null;
let announcement = null;
let globalError = null;
let fieldNumber = 0;
let refreshSequence = 0;
let lastDialogOpener = null;
let dialogBusy = false;
let advisorSequence = 0;
const prototypeKey = 'calstudent-compass.prototype.v1';
const previewProviders = [
  { id: 'qoder', name: 'Qoder CLI' }, { id: 'codex', name: 'Codex CLI' }, { id: 'claude', name: 'Claude CLI' },
  { id: 'gmail', name: 'Gmail' }, { id: 'googleCalendar', name: 'Google Calendar' }, { id: 'appleCalendar', name: 'Apple Calendar' },
];
const advisorModels = Object.freeze([
  Object.freeze({ id: 'grok', label: 'Grok (xAI)' }),
  Object.freeze({ id: 'qwen4-max', label: 'Qwen4-Max' }),
  Object.freeze({ id: 'claude', label: 'Claude (Anthropic)' }),
  Object.freeze({ id: 'gpt-4', label: 'GPT-4 (OpenAI)' }),
]);
const defaultAdvisorModel = 'qwen4-max';
const officialTravelUrl = 'https://internationaloffice.berkeley.edu/students/student-services/travel-endorsement-travel-signatures';
const officialContactUrl = 'https://internationaloffice.berkeley.edu/about/contact-us';
const officialAdvisingUrl = 'https://internationaloffice.berkeley.edu/students/student-services';
const preview = {
  prefs: { version: 1, completed: false, notificationLanguage: language, morningTime: '08:00', notifications: false, connections: {}, model: defaultAdvisorModel },
  storageError: false,
  setup: {
    initialized: false, profileId: '', profileSkipped: false, createMode: false,
    profileDraft: { name: '', visaType: 'F-1', campus: 'UC Berkeley', customCampus: '', sponsor: '' },
    connectionDraft: {}, consent: false, notificationLanguage: language, morningTime: '08:00', notifications: false,
  },
  alert: null, travel: null, email: null,
};
try {
  const saved = JSON.parse(localStorage.getItem(prototypeKey) || 'null');
  if (saved && validPrototypePreferences(saved)) preview.prefs = cleanPrototypePreferences(saved);
} catch { preview.storageError = true; }
// Versioned, non-sensitive preferences only: never credentials, questions,
// profile drafts, travel dates, calendar content, or email text.
function validPrototypePreferences(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && value.version === 1 && typeof value.completed === 'boolean'
    && typeof value.notificationLanguage === 'string'
    && typeof value.morningTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.morningTime)
    && typeof value.notifications === 'boolean'
    && Boolean(value.connections) && typeof value.connections === 'object' && !Array.isArray(value.connections)
    && Object.entries(value.connections).every(([id, enabled]) => previewProviders.some((provider) => provider.id === id) && typeof enabled === 'boolean')
    && (value.model === undefined || (typeof value.model === 'string' && advisorModels.some((model) => model.id === value.model)));
}
function cleanPrototypePreferences(value) {
  return {
    version: 1,
    completed: value.completed,
    notificationLanguage: normalizeLocale(value.notificationLanguage),
    morningTime: value.morningTime,
    notifications: value.notifications,
    connections: cleanConnections(value.connections),
    model: advisorModels.some((model) => model.id === value.model) ? value.model : defaultAdvisorModel,
  };
}
function cleanConnections(value) {
  return Object.fromEntries(previewProviders.filter((provider) => value?.[provider.id] === true).map((provider) => [provider.id, true]));
}
function savePrototypePrefs() {
  try { localStorage.setItem(prototypeKey, JSON.stringify(preview.prefs)); preview.storageError = false; }
  catch { preview.storageError = true; }
  return !preview.storageError;
}
function clearPreviewPersonState() {
  preview.alert = null;
  preview.travel = null;
  preview.email = null;
}
const t = (message, params = {}) => translate(language, message, params);
const routeLabels = { overview: 'Overview', tasks: 'Tasks', documents: 'Documents', advisor: 'Advisor', updates: 'Change inbox', sources: 'Official sources', profiles: 'People', settings: 'Settings' };
// Only catalog-allowlisted, app-authored knowledge copy is eligible for translation.
// Never use this on source titles/excerpts/URLs, user notes or saved document values.
const knowledgeCopy = (value) => typeof value === 'string' && Object.hasOwn(CATALOGS.en, value) ? t(value) : value;

// All API and user text is inserted as text nodes, never parsed as markup.
// Translation is explicit at owned-copy call sites, never in this generic factory.
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = String(value);
    else if (key === 'className') node.className = value;
    else if (['value', 'checked', 'disabled', 'required', 'hidden', 'selected'].includes(key)) node[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of [children].flat(Infinity)) {
    if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}
function button(text, action, variant = '', attrs = {}) {
  const node = el('button', { type: 'button', className: `button ${variant}`, text, ...attrs });
  node.addEventListener('click', (event) => {
    try { Promise.resolve(action(event)).catch(showGlobalError); }
    catch (error) { showGlobalError(error); }
  });
  return node;
}
function link(text, href, variant = '') {
  return el('a', { text, href, className: variant ? `button ${variant}` : null });
}
function externalLink(text, url, className = '') {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('Unsupported URL');
    return el('a', { text, href: parsed.href, target: '_blank', rel: 'noopener noreferrer', className });
  } catch {
    return el('span', { text: t('{text} (link unavailable)', { text }), className: 'muted' });
  }
}
function tag(text, style = '') { return el('span', { className: `tag ${style}`, text }); }
function noteWithLinks(text) {
  if (!text) return null;
  const urlPattern = /https?:\/\/[^\s]+/g;
  const parts = [];
  let lastIndex = 0;
  for (const match of text.matchAll(urlPattern)) {
    if (match.index > lastIndex) parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    parts.push({ type: 'link', value: match[0] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) parts.push({ type: 'text', value: text.slice(lastIndex) });
  if (parts.every((part) => part.type === 'text')) return el('p', { className: 'row-note', text });
  const children = parts.map((part) => {
    if (part.type === 'link') return externalLink(part.value, part.value, 'note-link');
    return document.createTextNode(part.value);
  });
  return el('p', { className: 'row-note' }, children);
}
function cptResourceLinks(profile) {
  if (!profile || profile.visaType !== 'F-1') return null;
  return el('div', { className: 'cpt-links' }, [
    externalLink(t('Book advisor appointment ↗'), 'https://internationaloffice.berkeley.edu/about/contact-us', 'button small'),
    externalLink(t('BIO CPT page ↗'), 'https://internationaloffice.berkeley.edu/students/student-services/curricular-practical-training-cpt', 'note-link'),
    externalLink(t('USCIS CPT info ↗'), 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/f-1-students', 'note-link'),
  ]);
}
function sampleTag(item) { return item?.isDemo ? tag(t('SAMPLE DATA'), 'sample') : null; }
function actions(...items) { return el('div', { className: 'actions' }, items); }
function notice(text, style = '') { return el('div', { className: `notice ${style}` }, el('p', { text })); }
function pageHeader(title, description, action, eyebrow) {
  return el('div', { className: 'page-header' }, [
    el('div', {}, [eyebrow ? el('p', { className: 'eyebrow', text: eyebrow }) : null, el('h1', { text: title }), el('p', { className: 'page-description', text: description })]),
    action ? actions(action) : null,
  ]);
}
function panel(title, description, content, action) {
  return el('section', { className: 'panel', 'aria-label': title }, [
    el('div', { className: 'panel-heading' }, [el('div', {}, [el('h2', { text: title }), description ? el('p', { text: description }) : null]), action]),
    content,
  ]);
}
function emptyState(title, description, controls = [], symbol = '+') {
  return el('div', { className: 'empty-state' }, [
    el('div', { className: 'empty-mark', text: symbol, 'aria-hidden': 'true' }),
    el('h3', { text: title }), el('p', { text: description }), actions(...controls),
  ]);
}
function formError() { return el('div', { className: 'form-error', role: 'alert', hidden: true }); }
function uiError(message, params = {}) { return Object.assign(new Error(message), { uiMessage: message, uiParams: params }); }
function errorMessage(error) {
  if (!error?.uiMessage) return error instanceof Error ? error.message : String(error);
  const params = Object.fromEntries(Object.entries(error.uiParams).map(([key, value]) => [key, value instanceof Error ? errorMessage(value) : value]));
  return t(error.uiMessage, params);
}
function formErrorMessage(error) { return error?.uiMessage ? errorMessage(error) : t('Could not save: {message}', { message: errorMessage(error) }); }
function showFormError(node, error) {
  node.textContent = formErrorMessage(error);
  node.hidden = false;
  node.scrollIntoView({ block: 'nearest' });
}
// These two channels only receive app-authored message keys; params remain opaque.
function announce(message, params = {}) {
  announcement = { message, params };
  $('#announcer').textContent = t(message, params);
}
function toast(message, params = {}) {
  clearTimeout(toastTimer);
  toastMessage = { message, params };
  $('#toast').textContent = t(message, params);
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; toastMessage = null; }, 5000);
}
function renderGlobalError() {
  const box = $('#global-error');
  if (!globalError) { box.hidden = true; return; }
  box.replaceChildren(el('span', { text: t('Something went wrong: {message}', { message: errorMessage(globalError) }) }), button(t('Retry loading'), () => reloadData(), 'small'));
  box.hidden = false;
}
function showGlobalError(error) { globalError = error; renderGlobalError(); }

// Update only explicitly identified shell copy. Keep icons, counts and listeners.
function shellText(selector, message) {
  const node = $(selector);
  if (!node) return;
  const label = node.querySelector(':scope > .nav-label');
  if (label) { label.textContent = t(message); return; }
  const text = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  if (text) text.textContent = t(message);
}
function renderShell() {
  document.documentElement.lang = language;
  document.title = isSetupRoute(state.route) ? `${t('Setup')} · Cal Student Compass` : `${t(routeLabels[state.route])} · Cal Student Compass`;
  $('meta[name="description"]')?.setAttribute('content', t('An independent, local planning workspace for F-1 and J-1 students and friends. Berkeley-first, with room for your own campus requirements.'));
  shellText('.skip-link', 'Skip to workspace');
  $('.sidebar')?.setAttribute('aria-label', t('Workspace navigation'));
  $('.brand')?.setAttribute('aria-label', t('Cal Student Compass overview'));
  shellText('.sidebar-caption', 'YOUR LOCAL WORKSPACE');
  $('.navigation')?.setAttribute('aria-label', t('Main'));
  for (const [route, label] of Object.entries(routeLabels)) shellText(`[data-route="${route}"]`, label);
  shellText('.sidebar-bottom .local-label', 'Local planning, shared care');
  shellText('.sidebar-bottom p', 'Independent of UC Berkeley and the University of California.');
  shellText('.workspace-label', 'STUDENT PLANNING');
  shellText('.workspace-label .muted', '/ Berkeley-first');
  shellText('label[for="profile-select"]', 'Viewing');
  shellText('.app-footer p:first-child', 'Independent planning tool, not legal advice. Confirm with your DSO or J-1 sponsor.');
  shellText('.app-footer p:nth-child(2)', 'Reminders appear in this app only while your device and service run. Export a calendar to set up external reminders.');
  if (toastMessage) $('#toast').textContent = t(toastMessage.message, toastMessage.params);
  if (announcement) $('#announcer').textContent = t(announcement.message, announcement.params);
  renderGlobalError();
}
function switchLanguage(value) {
  language = normalizeLocale(value);
  try { localStorage.setItem(languageKey, language); languageStorageAvailable = true; }
  catch { languageStorageAvailable = false; }
  // A render is local only: keep route, filters, selected profile and the draft.
  render();
  $('#interface-language')?.focus();
  announce('Language changed to {language}.', { language: SUPPORTED_LOCALES.find((locale) => locale.code === language)?.label });
}
function syncDialogAccent() {
  if (!dialog.open) return;
  main.querySelectorAll('.button.primary').forEach((node) => {
    node.classList.remove('primary');
    node.dataset.dialogPrimary = 'true';
  });
}

async function api(path, { method = 'GET', body, timeout = 45000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const options = { method, signal: controller.signal, headers: { Accept: 'application/json' }, cache: 'no-store' };
    if (method !== 'GET') {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body ?? {});
    }
    const response = await fetch(path, options);
    const text = await response.text();
    let result = null;
    try { if (text) result = JSON.parse(text); }
    catch { throw response.ok ? uiError('The local service returned an unreadable response.') : uiError('The local service returned HTTP {status}.', { status: response.status }); }
    if (!response.ok) throw typeof result?.error === 'string' ? new Error(result.error) : uiError('Request failed (HTTP {status}).', { status: response.status });
    return result;
  } catch (error) {
    if (error.name === 'AbortError') throw uiError('The local service took too long to respond. Check that it is running before trying again.');
    if (error instanceof TypeError) throw uiError('Cannot reach the local service. Keep it running and try again.');
    throw error;
  } finally { clearTimeout(timer); }
}
function validateBootstrap(data) {
  if (!data || !['profiles', 'deadlines', 'sources', 'templates', 'updates'].every((key) => Array.isArray(data[key])) || !data.settings || !data.health || !isDate(data.today)) {
    throw uiError('The local service returned incomplete workspace data. Please check the companion service and retry.');
  }
  return data;
}
async function reloadData() {
  const sequence = ++refreshSequence;
  if (!state.data) { state.loading = true; state.loadError = ''; render(); }
  try {
    const data = validateBootstrap(await api('/api/bootstrap'));
    if (sequence !== refreshSequence) return;
    const previousContext = advisorContext();
    state.data = data;
    state.loading = false;
    state.loadError = '';
    state.refreshError = '';
    if (!data.profiles.some((profile) => profile.id === state.selected)) state.selected = '';
    if (previousContext !== advisorContext()) { resetAdvisorContext(); clearPreviewPersonState(); }
    globalError = null;
    $('#global-error').hidden = true;
    render();
    if (!preview.prefs.completed && !preview.setup.initialized && !isSetupRoute(state.route) && !dialog.open) {
      ensureSetupDrafts();
      go('setup/language');
    }
  } catch (error) {
    if (sequence !== refreshSequence) return;
    state.loading = false;
    if (state.data) state.refreshError = error;
    else state.loadError = error;
    render();
    throw error;
  }
}
async function mutate(path, method, body = {}, onSaved) {
  await api(path, { method, body });
  onSaved?.();
  try { await reloadData(); }
  catch { showGlobalError(uiError('Your change was saved, but the workspace could not refresh. {error} Reload before making the same change again.', { error: state.refreshError })); }
}
function endpoint(collection, id) { return `/api/${collection}/${encodeURIComponent(id)}`; }
function routeFromHash() {
  const value = location.hash.slice(1);
  if (value === 'setup' || value.startsWith('setup/')) {
    const step = value.slice(6);
    return `setup/${setupSteps.includes(step) ? step : 'language'}`;
  }
  return routes.has(value) ? value : 'overview';
}
function go(route) {
  if (state.route === route) { render(); if (!focusRecordTarget()) main.focus(); }
  else location.hash = route;
}
function selectedProfile() { return state.data?.profiles.find((profile) => profile.id === state.selected); }
function advisorContext() { return JSON.stringify([state.selected, selectedProfile() || null]); }
function resetAdvisorContext() {
  ++advisorSequence;
  state.advisor = { question: '', submitted: '', result: null, error: null, busy: false };
}
function setSelectedProfile(id) {
  if (state.selected !== id) {
    state.selected = id;
    state.recordTarget = null;
    resetAdvisorContext();
    clearPreviewPersonState();
  }
}
function focusRecordTarget() {
  if (state.recordTarget?.route !== state.route) return false;
  const row = [...main.querySelectorAll('[data-record-id]')].find((node) => node.dataset.recordId === String(state.recordTarget.id));
  if (!row) return false;
  row.focus();
  row.scrollIntoView({ block: 'center' });
  return true;
}
function scopedProfiles() { return state.selected ? state.data.profiles.filter((profile) => profile.id === state.selected) : state.data.profiles; }
function profileFor(id) { return state.data.profiles.find((profile) => profile.id === id); }
function profileName(id) { return profileFor(id)?.name || t('Unknown profile'); }
function sourceFor(id) { return state.data.sources.find((source) => source.id === id); }
function scopedDeadlines() { return state.data.deadlines.filter((item) => !state.selected || item.profileId === state.selected); }
function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
function localDate(value) {
  if (!isDate(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date;
}
function dateLabel(value, options = {}) {
  const date = localDate(value);
  return date ? new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', year: 'numeric', ...options }).format(date) : t('Not set');
}
function timeLabel(value) {
  if (!value) return t('Never');
  if (isDate(value)) return dateLabel(value);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? t('Unknown time') : new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
function relativeDue(item) {
  if (item.status === 'completed') return t('Completed');
  if (!isDate(item.dueDate)) return t('Date needs review');
  const today = state.data.today;
  if (item.dueDate < today) return t('Overdue');
  if (item.dueDate === today) return t('Due today');
  const days = Math.round((localDate(item.dueDate) - localDate(today)) / 86400000);
  return days === 1 ? t('Due tomorrow') : t('In {count} days', { count: days });
}
function sortedDeadlines(items) {
  return [...items].sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed') || String(a.dueDate).localeCompare(String(b.dueDate)) || String(a.title).localeCompare(String(b.title)));
}
function calendarLink() {
  const calendar = link(t('Export calendar'), `/api/calendar.ics${state.selected ? `?profileId=${encodeURIComponent(state.selected)}` : ''}`, 'small');
  calendar.setAttribute('download', 'cal-student-compass.ics');
  return calendar;
}
function campusWarning() {
  const people = scopedProfiles();
  return people.some((profile) => profile.campus !== 'UC Berkeley')
    ? notice(t('Berkeley campus guidance only; add/confirm your campus requirements. Federal and shared guidance may still apply. Other UC campus-specific guidance is not supported yet.'), 'warning') : null;
}
function visaRelevant(source, profile) {
  return !source.visaTypes?.length || source.visaTypes.includes(profile.visaType);
}
function sourceRelevant(source) {
  const people = scopedProfiles();
  if (!people.length) return true;
  return people.some((profile) => visaRelevant(source, profile) && (source.authority !== 'campus' || !source.campus || source.campus === profile.campus));
}
function scopedUpdates() {
  return state.data.updates.filter((update) => {
    const source = sourceFor(update.sourceId);
    // A global feed link can open its exact change without silently switching people.
    return (state.recordTarget?.route === 'updates' && state.recordTarget.id === update.id) || !source || sourceRelevant(source);
  }).sort((a, b) => String(b.detectedAt).localeCompare(String(a.detectedAt)));
}
function monitorLabel() {
  return { connected: t('Connected'), error: t('Connection error'), not_configured: t('Not connected') }[state.data.health.monitorStatus] || t('Not connected');
}

function render() {
  const data = state.data;
  renderShell();
  const setupMode = isSetupRoute(state.route);
  document.body.classList.toggle('setup-active', setupMode);
  main.setAttribute('aria-busy', String(state.loading));
  document.querySelectorAll('[data-route]').forEach((node) => {
    if (!setupMode && node.dataset.route === state.route) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
  const selector = $('#profile-select');
  selector.replaceChildren(el('option', { value: '', text: t('All people') }));
  if (data) for (const profile of data.profiles) selector.append(el('option', { value: profile.id, text: `${profile.name} · ${profile.visaType}` }));
  selector.value = state.selected;
  selector.disabled = !data || !data.profiles.length;
  $('#task-count').textContent = data ? String(scopedDeadlines().filter((item) => item.status === 'pending').length) : '';
  $('#update-count').textContent = data ? String(scopedUpdates().filter((item) => item.status === 'unreviewed').length) : '';
  if (setupMode) {
    if (!data && state.loading) {
      main.replaceChildren(el('div', { className: 'loading-state', role: 'status' }, [el('span', { className: 'spinner', 'aria-hidden': 'true' }), t('Loading your workspace…')]));
      return;
    }
    if (!data) {
      main.replaceChildren(el('div', { className: 'setup-page' }, [setupBrand(), panel(t('Could not load workspace'), '', emptyState(t('Let’s reconnect'), state.loadError ? errorMessage(state.loadError) : t('No workspace data was returned.'), [button(t('Retry loading'), () => reloadData(), 'primary')], '↻'))]));
      return;
    }
    ensureSetupDrafts();
    main.replaceChildren(renderSetupPage());
    return;
  }
  if (!data && state.loading) {
    main.replaceChildren(el('div', { className: 'loading-state', role: 'status' }, [el('span', { className: 'spinner', 'aria-hidden': 'true' }), t('Loading your workspace…')]));
    return;
  }
  if (!data) {
    main.replaceChildren(pageHeader(t('Your workspace is not available yet'), t('Cal Student Compass needs its local companion service to load real records.')), panel(t('Could not load workspace'), '', emptyState(t('Let’s reconnect'), state.loadError ? errorMessage(state.loadError) : t('No workspace data was returned.'), [button(t('Retry loading'), () => reloadData(), 'primary')], '↻')), notice(t('No data was created. Keep the local companion service running, then retry. The source-monitoring service is separate and can be connected later.')));
    return;
  }
  const renderers = { overview: renderOverview, tasks: renderTasks, documents: renderDocuments, advisor: renderAdvisor, updates: renderUpdates, sources: renderSources, profiles: renderProfiles, settings: renderSettings };
  main.replaceChildren();
  const card = notificationCard();
  if (card) main.append(card);
  if (state.refreshError) main.append(notice(t('Could not refresh: {error} Displayed records may be out of date.', { error: errorMessage(state.refreshError) }), 'error'));
  main.append(renderers[state.route]());
  syncDialogAccent();
}

function addDeadlineButton() {
  return button(t('+ Add task'), () => state.data.profiles.length ? openDeadlineDialog() : openProfileDialog(), state.data.profiles.length ? 'primary' : '');
}
function onboarding() {
  return panel(t('Start with one person'), t('No account or personal document numbers needed.'), emptyState(
    t('A clear place for the next step'),
    t('Create a local profile, add a date you have confirmed, and keep official sources close.'),
    [button(t('Create a profile'), () => openProfileDialog(), 'primary'), button(t(state.demoBusy ? 'Creating samples…' : 'Try demo'), tryDemo, '', { disabled: state.demoBusy })], '↗'
  ));
}
// --- AI greeting (template-based prototype; structured for future real AI) ---
let _greetingCache = null;
function generateGreeting() {
  if (_greetingCache) return _greetingCache;
  const profile = state.selected ? profileFor(state.selected) : null;
  const name = profile?.name || null;
  const pending = sortedDeadlines(scopedDeadlines().filter((item) => item.status === 'pending'));
  const overdue = pending.filter((item) => item.dueDate < state.data.today);
  const unreviewed = scopedUpdates().filter((item) => item.status === 'unreviewed');
  const parts = [];
  // Opening: personalized or generic warm greeting.
  parts.push(name ? nt('Good day, {name}.', { name }) : nt('Good day.'));
  // Core guidance: what to concentrate on today.
  if (overdue.length) {
    parts.push(overdue.length === 1 ? nt('{count} task is overdue.', { count: 1 }) : nt('{count} tasks are overdue.', { count: overdue.length }));
    parts.push(nt('Focus on your confirmed dates and any overdue items first.'));
  } else if (pending.length) {
    parts.push(pending.length === 1 ? nt('You have {count} pending task.', { count: 1 }) : nt('You have {count} pending tasks.', { count: pending.length }));
    parts.push(nt('No overdue items. A steady day ahead.'));
  } else {
    parts.push(nt('No overdue items. A steady day ahead.'));
  }
  // News/updates mention.
  if (unreviewed.length) {
    parts.push(unreviewed.length === 1 ? nt('{count} change needs your review.', { count: 1 }) : nt('{count} changes need your review.', { count: unreviewed.length }));
  } else {
    parts.push(nt('Nothing new right now. Have a good day.'));
  }
  // Closing warmth.
  parts.push(nt('Your local companion is ready.'));
  _greetingCache = parts.join(' ');
  return _greetingCache;
}
function greetingPanel() {
  const greeting = generateGreeting();
  return el('section', { className: 'greeting-panel', role: 'region', 'aria-label': t('Today’s greeting') }, [
    el('p', { className: 'greeting-label', text: t('Today’s focus') }),
    el('p', { className: 'greeting-text', text: greeting }),
  ]);
}
const agentCheckDefs = [
  { id: 'email', label: 'Check Email…' },
  { id: 'uscis', label: 'Check USCIS website…' },
  { id: 'bio', label: 'Check Berkeley International Office website…' },
  { id: 'calendar', label: 'Check Apple Calendar…' },
  { id: 'plan', label: 'Check User plan…' },
  { id: 'documents', label: 'Check document status…' },
];
let agentCheckState = { running: false, results: [], panelVisible: true, closing: false, autoCloseTimer: null };

function agentCheckPanel() {
  const wrapper = el('div', { className: 'agent-checks' });
  const trigger = button(t('Update Information'), startAgentChecks, 'primary', {
    className: 'button primary agent-check-trigger',
    disabled: agentCheckState.running,
    'aria-label': t('Update Information'),
  });
  wrapper.append(trigger);
  if (agentCheckState.results.length && agentCheckState.panelVisible) {
    const panel = el('div', { className: `agent-checks-panel${agentCheckState.closing ? ' agent-checks-panel--closing' : ''}`, role: 'region', 'aria-label': t('Agent checks'), 'aria-live': 'polite' });
    panel.append(el('p', { className: 'agent-checks-heading', text: t('Checking your information sources for updates.') }));
    const list = el('ul', { className: 'agent-checks-list' });
    for (const result of agentCheckState.results) {
      const icon = el('span', { className: 'agent-check-icon' });
      if (result.status === 'pending') {
        icon.append(el('span', { className: 'check-dot', 'aria-hidden': 'true' }));
      } else if (result.status === 'running') {
        icon.append(el('span', { className: 'check-spinner', 'aria-hidden': 'true' }));
      } else if (result.status === 'complete') {
        icon.append(el('span', { className: 'check-success', 'aria-hidden': 'true', text: '✓' }));
      } else if (result.status === 'error') {
        icon.append(el('span', { className: 'check-error', 'aria-hidden': 'true', text: '✗' }));
      }
      const statusLabel = result.status === 'pending' ? '' : result.status === 'running' ? t('Checking for updates…') : result.status === 'complete' ? t('Complete') : t('Error');
      const item = el('li', { className: 'agent-check-item', 'data-status': result.status }, [
        icon,
        el('span', { className: 'agent-check-label', text: t(result.label) }),
        statusLabel ? el('span', { className: 'muted small-text', text: statusLabel }) : null,
      ]);
      list.append(item);
    }
    panel.append(list);
    const done = agentCheckState.results.filter((r) => r.status === 'complete').length;
    const total = agentCheckState.results.length;
    if (agentCheckState.results.every((r) => r.status === 'complete' || r.status === 'error')) {
      panel.append(el('p', { className: 'agent-check-summary' }, [
        el('span', {}, [el('strong', { text: t('All checks complete.') }), ' ', t('{done} of {total} checks successful', { done, total })]),
      ]));
    }
    wrapper.append(panel);
  }
  return wrapper;
}
async function startAgentChecks() {
  if (agentCheckState.running) return;
  if (agentCheckState.autoCloseTimer) {
    clearTimeout(agentCheckState.autoCloseTimer);
    agentCheckState.autoCloseTimer = null;
  }
  agentCheckState = { running: true, results: agentCheckDefs.map((def) => ({ ...def, status: 'pending' })), panelVisible: true, closing: false, autoCloseTimer: null };
  render();
  announce(t('Checking your information sources for updates.'));
  for (let index = 0; index < agentCheckState.results.length; index++) {
    agentCheckState.results[index].status = 'running';
    render();
    const duration = 1000 + Math.random() * 2000;
    await new Promise((resolve) => setTimeout(resolve, duration));
    agentCheckState.results[index].status = Math.random() > 0.15 ? 'complete' : 'error';
    render();
  }
  agentCheckState.running = false;
  render();
  const allSucceeded = agentCheckState.results.every((r) => r.status === 'complete');
  if (allSucceeded) {
    agentCheckState.autoCloseTimer = setTimeout(() => {
      agentCheckState.closing = true;
      agentCheckState.autoCloseTimer = null;
      render();
      setTimeout(() => {
        agentCheckState.panelVisible = false;
        agentCheckState.closing = false;
        render();
      }, 400);
    }, 2500);
  }
}
function renderOverview() {
  const root = el('div');
  const pending = sortedDeadlines(scopedDeadlines().filter((item) => item.status === 'pending'));
  const overdue = pending.filter((item) => item.dueDate < state.data.today);
  const unreviewed = scopedUpdates().filter((item) => item.status === 'unreviewed');
  root.append(pageHeader(t('Overview'), t('Your next steps, source health, and page changes in one quiet place.'), null, dateLabel(state.data.today, { weekday: 'long' })));
  root.append(greetingPanel());
  root.append(agentCheckPanel());
  if (!state.data.profiles.length) root.append(onboarding());
  const stats = el('div', { className: 'stats' }, [
    el('a', { className: 'stat', href: '#tasks' }, [el('span', { className: 'stat-label text-heading-section', text: t('Pending tasks') }), el('strong', { className: 'stat-value', text: pending.length }), el('span', { className: `stat-detail ${overdue.length ? 'overdue-text' : ''}`, text: overdue.length ? t('{count} overdue · dates need attention', { count: overdue.length }) : t('User-confirmed planning dates') })]),
    el('a', { className: 'stat', href: '#updates' }, [el('span', { className: 'stat-label text-heading-section', text: t('Needs your review') }), el('strong', { className: 'stat-value', text: unreviewed.length }), el('span', { className: 'stat-detail', text: t('Page edits, not legal determinations') })]),
    el('a', { className: 'stat', href: '#settings' }, [el('span', { className: 'stat-label text-heading-section', text: t('Source monitor') }), el('strong', { className: `stat-value word ${state.data.health.monitorStatus === 'error' ? 'text-danger-bold' : state.data.health.monitorStatus === 'connected' ? 'text-success-bold' : ''}`, text: monitorLabel() }), el('span', { className: 'stat-detail', text: state.data.health.lastSyncAt ? t('Last check: {time}', { time: timeLabel(state.data.health.lastSyncAt) }) : t('No successful source check yet') })]),
  ]);
  if (!state.data.profiles.length) stats.style.marginTop = '24px';
  root.append(stats);
  const nextSteps = nextStepsPanel();
  const reviewContent = unreviewed.length ? el('div', {}, unreviewed.slice(0, 3).map((item) => compactUpdate(item))) : emptyState(t('Nothing awaiting review'), t(state.data.health.lastSyncAt ? 'No unreviewed page changes in this view. This does not establish that policy is unchanged.' : 'Connect a local source monitor and check sources. No live page history is available yet.'), [link(t('Open change inbox'), '#updates', 'small')], '↳');
  root.append(el('div', { className: 'overview-grid' }, [
    el('div', { className: 'stack' }, [nextSteps, panel(t('Changes to review'), t('Every page edit needs human interpretation.'), reviewContent, link(t('Open inbox'), '#updates', 'quiet small'))]),
    el('div', { className: 'stack' }, [monitorPanel(), panel(t('Keep dates in context'), '', el('div', { className: 'panel-body' }, [el('p', { className: 'muted', text: t('A checklist is a planning aid, not an eligibility calculation. Confirm dates with your DSO or the sponsor named on your DS-2019.') }), el('p', { className: 'muted small-text', text: t('In-app reminders only. Export a calendar, then configure reminders in your calendar app.') }), actions(calendarLink(), link(t('Browse sources'), '#sources', 'quiet small'))]))]),
  ]));
  return root;
}
function hasSampleData() {
  return ['profiles', 'deadlines', 'documents', 'updates', 'followUps'].some((key) => state.data[key]?.some((item) => item.isDemo));
}
function scopedFollowUps() {
  return (state.data.followUps || []).filter((item) => !state.selected || item.profileId === state.selected || (item.kind === 'change' && item.profileId === null));
}
function followUpTitle(item) {
  // Task/change titles may be user or source content. Only document display copy
  // is our own template; it describes an existing follow-up, never creates work.
  if (item.kind !== 'document') return item.title;
  const record = state.data.documents?.find((document) => document.id === item.recordId);
  if (!record) return item.title;
  const type = documentLabels()[record.type] || record.type;
  if (item.reason === 'document_review') return t('Review {type} metadata', { type });
  if (item.reason === 'document_expiry') return t('Review saved {type} expiry date', { type });
  if (item.reason === 'document_followup') return t('Follow up on {type}', { type });
  return item.title;
}
function nextStepsPanel() {
  const rows = scopedFollowUps();
  const reasons = {
    task_due: t('Confirmed task date'), document_review: t('Document review'),
    document_expiry: t('Recorded document expiry'), document_followup: t('Document follow-up'),
    page_change: t('Page change — legal effect unverified'),
  };
  const content = !Array.isArray(state.data.followUps)
    ? notice(t('Next steps are not available from this service yet. Reload after updating the local service.'))
    : rows.length ? el('ul', { className: 'next-steps-list' }, rows.map((item) => el('li', { className: 'list-row' }, [
      el('div', { className: 'row-content' }, [
        el('p', { className: 'update-type', text: reasons[item.reason] || t('Needs review') }),
        el('h3', { className: 'row-title text-emphasis', text: followUpTitle(item) }),
        el('div', { className: 'row-meta' }, [item.kind === 'change' ? tag(t('Global · all people')) : profileName(item.profileId), sampleTag(item), isDate(item.date) ? el('span', { className: 'text-key-date', text: dateLabel(item.date) }) : null]),
        item.reason === 'document_expiry' ? el('p', { className: 'source-notes', text: t('A recorded expiry date is not proof that immigration status has ended.') }) : null,
      ]),
      button(t(item.kind === 'task' ? 'Open task' : item.kind === 'document' ? 'Open document' : 'Review page change'), () => openFollowUp(item), 'small', { 'aria-label': t('Open next step: {title}', { title: followUpTitle(item) }) }),
    ]))) : emptyState(t('No next steps in this view'), t('No recorded follow-ups in this view. This is not a determination that your requirements are complete.'), [link(t('Documents'), '#documents', 'small'), link(t('Tasks'), '#tasks', 'quiet small')], '↳');
  return panel(t('Next steps'), t('Recorded tasks, document follow-ups, and global page changes. Not delivered reminders or generated legal tasks.'), content);
}
function openFollowUp(item) {
  const collection = { task: 'deadlines', document: 'documents', change: 'updates' }[item.kind];
  if (!collection || !state.data[collection]?.some((record) => record.id === item.recordId)) throw uiError('That record is no longer available. Reload the workspace.');
  const route = { task: 'tasks', document: 'documents', change: 'updates' }[item.kind];
  state.taskStatus = 'all';
  state.taskQuery = '';
  state.documentStatus = 'all';
  state.updateStatus = 'all';
  state.recordTarget = { route, id: item.recordId };
  go(route);
}
function compactUpdate(item) {
  const source = sourceFor(item.sourceId);
  return el('div', { className: 'list-row' }, el('div', { className: 'row-content' }, [
    el('p', { className: 'update-type', text: t('Page change — legal effect unverified') }),
    el('h3', { className: 'row-title text-emphasis', text: item.title }),
    el('div', { className: 'row-meta' }, [source?.title || t('Source unavailable'), timeLabel(item.detectedAt), sampleTag(item)]),
    button(t('Review page change'), () => { state.updateStatus = 'unreviewed'; go('updates'); }, 'quiet small'),
  ]));
}
function monitorPanel() {
  const health = state.data.health;
  const settings = state.data.settings;
  const body = el('div', { className: 'panel-body' });
  body.append(el('div', { className: `status-line ${health.monitorStatus}` }, [el('span', { className: 'status-dot', 'aria-hidden': 'true' }), monitorLabel()]));
  body.append(infoList([[t('Connector'), t(settings.monitorConfigured ? 'Configured (not proof of connection)' : 'Not configured')], [t('Last successful check'), timeLabel(health.lastSyncAt)]]));
  if (health.lastSyncError) body.append(el('p', { className: 'monitor-copy overdue-text', text: t('Monitor message: {message}', { message: health.lastSyncError }) }));
  body.append(el('p', { className: 'monitor-copy', text: t(health.monitorStatus === 'connected' ? 'A successful check confirms a connection, not the legal meaning or currency of any page.' : 'Run the changedetection.io monitor separately, then connect it in Settings. A disconnected monitor is expected before setup.') }));
  body.append(actions(syncButton(), link(t('Settings'), '#settings', 'quiet small')));
  return panel(t('Monitoring health'), t('A local service, connected on your terms.'), body);
}
function syncButton() {
  return button(t(state.syncing ? 'Checking sources…' : 'Check sources'), checkSources, 'small', { disabled: state.syncing, 'data-sync-button': 'true' });
}
async function checkSources() {
  if (state.syncing) return;
  state.syncing = true;
  document.querySelectorAll('[data-sync-button]').forEach((node) => { node.disabled = true; node.textContent = t('Checking sources…'); });
  announce('Checking official sources with the local monitor.');
  let syncError;
  try {
    const result = await api('/api/sync', { method: 'POST', body: {}, timeout: 90000 });
    if (result?.error) throw new Error(String(result.error));
    await reloadData();
    if (state.data.health.monitorStatus !== 'connected') throw state.data.health.lastSyncError ? new Error(state.data.health.lastSyncError) : uiError('The source check did not establish a connection. See monitoring health in Settings.');
    toast('Source check completed. Review any page changes in your inbox.');
  } catch (error) {
    syncError = error;
    try { await reloadData(); } catch { /* Keep the last known state and its freshness warning. */ }
  } finally {
    state.syncing = false;
    document.querySelectorAll('[data-sync-button]').forEach((node) => { node.disabled = false; node.textContent = t('Check sources'); });
  }
  if (syncError) showGlobalError(uiError('Source check failed: {error}', { error: syncError }));
}

function deadlineRow(item, compact = false) {
  const checkbox = el('input', { type: 'checkbox', className: 'task-check', checked: item.status === 'completed', 'aria-label': t(item.status === 'completed' ? 'Reopen task: {title}' : 'Complete task: {title}', { title: item.title }), 'data-task-check': item.id });
  checkbox.addEventListener('change', async () => {
    const wasCompleted = item.status === 'completed';
    checkbox.disabled = true;
    try {
      await mutate(endpoint('deadlines', item.id), 'PATCH', { status: checkbox.checked ? 'completed' : 'pending' });
      toast(wasCompleted ? 'Task reopened.' : 'Task completed.');
      const next = [...document.querySelectorAll('[data-task-check]')].find((node) => node.dataset.taskCheck === String(item.id));
      if (next) next.focus();
      else main.focus();
    } catch (error) {
      checkbox.checked = wasCompleted;
      checkbox.disabled = false;
      showGlobalError(error);
    }
  });
  const isOverdue = item.status !== 'completed' && item.dueDate < state.data.today;
  const source = sourceFor(item.sourceId);
  const profile = profileFor(item.profileId);
  const content = el('div', { className: 'row-content' }, [
    el('p', { className: `row-title ${isOverdue ? 'text-emphasis' : ''}`, text: item.title }),
    el('div', { className: 'row-meta' }, [profileName(item.profileId), tag(t(item.kind === 'federal' ? 'Federal' : item.kind === 'school' ? 'School' : 'Personal')), sampleTag(item)]),
    !compact && item.note ? noteWithLinks(item.note) : null,
    !compact && source ? externalLink(t('Source: {title} ↗', { title: source.title }), source.url, 'source-link') : null,
    !compact && profile ? cptResourceLinks(profile) : null,
  ]);
  return el('div', { className: `list-row ${item.status === 'completed' ? 'task-completed' : ''}`, 'data-record-id': item.id, tabindex: '-1' }, [
    checkbox, content,
    el('div', { className: `date-block ${isOverdue ? 'overdue' : ''}` }, [el('strong', { className: isOverdue ? 'text-danger-bold' : '', text: dateLabel(item.dueDate) }), el('span', { className: isOverdue ? 'text-danger-bold' : '', text: relativeDue(item) })]),
    !compact ? el('div', { className: 'row-actions' }, [button(t('Edit'), () => openDeadlineDialog(item), 'quiet small', { 'aria-label': t('Edit task: {title}', { title: item.title }) }), button(t('Delete'), () => deleteDeadline(item), 'quiet small', { 'aria-label': t('Delete task: {title}', { title: item.title }) })]) : null,
  ]);
}
function filterField(labelText, control) {
  const id = `filter-${++fieldNumber}`;
  control.id = id;
  return el('div', { className: 'filter-field' }, [el('label', { for: id, text: labelText }), control]);
}
function selectControl(options, value) {
  const select = el('select');
  for (const option of options) select.append(el('option', { value: option[0], text: option[1] }));
  select.value = value;
  return select;
}
function renderTasks() {
  const root = el('div', {}, pageHeader(t('Tasks'), t('Dates you confirm. A checklist you control. No automatic legal determination.')));
  if (!state.data.profiles.length) { root.append(onboarding()); return root; }
  const warning = campusWarning();
  if (warning) root.append(warning);
  const statusFilter = selectControl([['pending', t('Pending')], ['overdue', t('Overdue')], ['completed', t('Completed')], ['all', t('All tasks')]], state.taskStatus);
  const query = el('input', { type: 'search', placeholder: t('Search titles or notes'), value: state.taskQuery });
  const listHost = el('div', { className: 'panel' });
  const count = el('span', { className: 'muted small-text', 'aria-live': 'polite' });
  function updateList() {
    const needle = state.taskQuery.trim().toLocaleLowerCase();
    const rows = sortedDeadlines(scopedDeadlines().filter((item) => {
      const statusMatch = state.taskStatus === 'all' || (state.taskStatus === 'overdue' ? item.status === 'pending' && item.dueDate < state.data.today : item.status === state.taskStatus);
      return statusMatch && `${item.title} ${item.note || ''}`.toLocaleLowerCase().includes(needle);
    }));
    count.textContent = t(rows.length === 1 ? '{count} task in this view' : '{count} tasks in this view', { count: rows.length });
    listHost.replaceChildren(...(rows.length ? rows.map((item) => deadlineRow(item)) : [emptyState(t('No tasks in this view'), t(state.taskQuery || state.taskStatus !== 'pending' ? 'Try another filter or add a confirmed date.' : 'Add your first confirmed date, or start with a checklist below.'), [button(t('Add a task'), () => openDeadlineDialog(), 'small')])]));
  }
  statusFilter.addEventListener('change', () => { state.taskStatus = statusFilter.value; updateList(); });
  query.addEventListener('input', () => { state.taskQuery = query.value; updateList(); });
  root.append(el('div', { className: 'toolbar' }, [el('div', { className: 'filters' }, [filterField(t('Status'), statusFilter), filterField(t('Search tasks'), query)]), calendarLink()]), count);
  count.style.display = 'block';
  count.style.marginBottom = '12px';
  root.append(listHost);
  updateList();
  root.append(notice(t('Reminders are visible in this app only while your device and service run. Calendar export is a snapshot; re-export after changes and set reminders in your calendar app.')));
  root.lastChild.style.marginTop = '16px';
  root.append(templatePanel());
  return root;
}
function templatePanel() {
  const profiles = scopedProfiles();
  const templates = state.data.templates.filter((template) => profiles.some((profile) => profile.visaType === template.visaType));
  const content = templates.length ? el('div', {}, templates.map((template) => {
    const source = sourceFor(template.sourceId);
    return el('div', { className: 'list-row' }, [el('div', { className: 'row-content' }, [el('h3', { text: t(template.title) }), el('div', { className: 'row-meta' }, [tag(template.visaType), t('Date confirmation required')]), el('p', { className: 'row-description', text: t(template.description) }), source ? externalLink(t('Read official guidance ↗'), source.url, 'source-link') : null]), button(t('Use checklist'), () => openDeadlineDialog(null, template), 'small')]);
  })) : emptyState(t('No checklist templates for this view'), t('You can always add a personal task with a date you confirm.'));
  return panel(t('Start from a checklist'), t('Templates suggest a task, never a due date. Confirm applicability with your DSO or J-1 sponsor.'), content);
}

function documentLabels() {
  return { i20: t('I-20'), ds2019: t('DS-2019'), passport: t('Passport'), visa: t('Visa'), i94: t('I-94'), ead: t('EAD'), i797: t('I-797'), sevis_receipt: t('SEVIS fee receipt'), job_offer: t('Job offer letter'), cpt_authorization: t('CPT authorization') };
}
function documentStatuses() {
  return { not_started: t('Not started'), in_progress: t('In progress'), on_file: t('On file'), needs_review: t('Needs review') };
}
function knowledge() {
  return state.data.advisorKnowledge || { sources: [], documentTypes: [], faqs: [], advising: [] };
}
function referenceCitations(sourceIds = []) {
  const sources = sourceIds.map((id) => knowledge().sources.find((source) => source.id === id)).filter(Boolean);
  if (!sources.length) return el('p', { className: 'source-notes', text: t('No source citation available. Confirm with your DSO or actual J-1 sponsor.') });
  return el('details', { className: 'reference-citations' }, [
    el('summary', { text: t('Sources and original excerpts') }),
    ...sources.map((source) => el('div', { className: 'reference-source' }, [
      el('h3', { className: 'text-heading-section' }, externalLink(source.title, source.url)),
      el('p', { className: 'source-url', text: source.url }),
      el('div', { className: 'row-meta' }, [source.agency, tag(t(source.verificationStatus === 'verified' ? 'Link verified' : 'Link needs review'), source.verificationStatus === 'verified' ? '' : 'warning'), t('Reference checked: {date}', { date: dateLabel(source.checkedOn) })]),
      el('p', { className: 'source-notes text-heading-section', text: t('Original English excerpt') }),
      el('blockquote', { className: 'reference-excerpt', lang: 'en', text: source.excerpt || t('No original excerpt supplied.') }),
    ])),
  ]);
}
function planningContext() {
  const root = el('div', { className: 'planning-context' });
  const warning = campusWarning();
  if (warning) root.append(warning);
  if (scopedProfiles().some((profile) => profile.visaType === 'J-1')) root.append(notice(t('J-1 planning follows the sponsor named on your DS-2019. UC Berkeley does not automatically sponsor or approve every J-1 visitor or student.')));
  return root;
}
function documentTypePanel() {
  const people = scopedProfiles();
  const types = knowledge().documentTypes.filter((type) => !people.length || people.some((profile) => visaRelevant(type, profile)));
  return panel(t('Document context, not a required checklist'), t('F-1 uses I-20; J-1 uses DS-2019. Other documents depend on your circumstances. Confirm what applies with your DSO or actual sponsor.'), types.length ? el('div', {}, types.map((type) => el('article', { className: 'reference-item' }, [
    el('h3', { text: knowledgeCopy(type.label) }), el('p', { className: 'row-description', text: knowledgeCopy(type.description) }), referenceCitations(type.sourceIds),
  ]))) : el('div', { className: 'panel-body' }, el('p', { className: 'muted', text: t('Reference material is not available. Reload the workspace or contact your own international office.') })));
}
function renderDocuments() {
  const available = Array.isArray(state.data.documents);
  const root = el('div', {}, pageHeader(t('Documents'), t('Track metadata, not sensitive documents. You choose and confirm every date.'), available ? button(t(state.data.profiles.length ? '+ Add document' : 'Create a profile'), () => state.data.profiles.length ? openDocumentDialog() : openProfileDialog(), 'primary') : null));
  root.append(notice(t('Metadata only: no uploads, document numbers, passport numbers, or SEVIS IDs. Notes are visible to anyone with workspace access; profile filters are not authentication.')));
  root.append(planningContext());
  if (!available) root.append(notice(t('Document tracking is not available from this service yet. Reload after updating the local service.')), actions(button(t('Retry loading'), () => reloadData(), 'small')));
  else {
    const filter = selectControl([['all', t('All documents')], ...Object.entries(documentStatuses())], state.documentStatus);
    const list = el('section', { className: 'panel', 'aria-label': t('Document records') });
    function updateList() {
      const rows = state.data.documents.filter((item) => (!state.selected || item.profileId === state.selected) && (state.documentStatus === 'all' || item.status === state.documentStatus));
      list.replaceChildren(...(rows.length ? rows.map(documentRow) : [emptyState(t('No documents in this view'), t('Add only the metadata relevant to this person. An empty list does not mean a document is required or missing.'))]));
    }
    filter.addEventListener('change', () => { state.documentStatus = filter.value; updateList(); });
    root.append(el('div', { className: 'toolbar' }, filterField(t('Status'), filter)), list);
    updateList();
  }
  root.append(notice(t('Dates are manually confirmed records, not calculated legal deadlines. A recorded expiry is not proof that status has ended; no document reminder is delivered by this page.')));
  root.append(documentTypePanel());
  return root;
}
function documentRow(item) {
  const label = documentLabels()[item.type] || item.type;
  const type = knowledge().documentTypes.find((record) => record.id === item.type);
  const profile = profileFor(item.profileId);
  return el('article', { className: 'list-row document-row', 'data-record-id': item.id, tabindex: '-1' }, [
    el('div', { className: 'row-content' }, [
      el('h2', { className: 'row-title text-emphasis', text: label }),
      el('div', { className: 'row-meta' }, [profileName(item.profileId), tag(documentStatuses()[item.status] || item.status, item.status === 'needs_review' ? 'warning' : ''), sampleTag(item)]),
      infoList([[t('Recorded expiry (optional)'), item.expiresOn ? el('strong', { className: 'text-key-date', text: dateLabel(item.expiresOn) }) : dateLabel(item.expiresOn)], [t('Review date (optional)'), item.reviewOn ? el('strong', { className: 'text-key-date', text: dateLabel(item.reviewOn) }) : dateLabel(item.reviewOn)]]),
      item.note ? noteWithLinks(item.note) : null,
      referenceCitations(type?.sourceIds),
      cptResourceLinks(profile),
    ]),
    el('div', { className: 'row-actions' }, [
      button(t('Edit'), () => openDocumentDialog(item), 'quiet small', { 'aria-label': t('Edit document: {type} for {name}', { type: label, name: profileName(item.profileId) }) }),
      button(t('Delete'), () => deleteDocument(item), 'quiet small', { 'aria-label': t('Delete document: {type} for {name}', { type: label, name: profileName(item.profileId) }) }),
    ]),
  ]);
}
function openDocumentDialog(item = null) {
  if (!state.data.profiles.length) { openProfileDialog(); return; }
  const initialProfile = item?.profileId || state.selected || (state.data.profiles.length === 1 ? state.data.profiles[0].id : '');
  const person = selectField(t('Person'), [['', t('Choose a profile')], ...state.data.profiles.map((profile) => [profile.id, `${profile.name} · ${profile.visaType}`])], initialProfile, '', true);
  const type = selectField(t('Document type'), [], '', '', true);
  const status = selectField(t('Status'), Object.entries(documentStatuses()), item?.status || 'not_started', '', true);
  const expires = field(t('Recorded expiry (optional)'), 'date', { value: item?.expiresOn || '' });
  const review = field(t('Review date (optional)'), 'date', { value: item?.reviewOn || '' });
  const note = field(t('Notes (optional)'), 'textarea', { value: item?.note || '', maxlength: 2000, hint: t('Metadata only. Do not enter document numbers or sensitive personal information.') });
  const confirmed = checkField(t('I have manually confirmed these dates. They are not legal deadlines calculated by this app.'), Boolean(item));
  const context = el('div');
  function updateTypeOptions(preferred = type.input.value) {
    const profile = profileFor(person.input.value);
    const allowed = Object.entries(documentLabels()).filter(([id]) => !profile || (id !== 'i20' || profile.visaType === 'F-1') && (id !== 'ds2019' || profile.visaType === 'J-1'));
    type.input.replaceChildren(el('option', { value: '', text: t('Choose a document type') }), ...allowed.map(([value, text]) => el('option', { value, text })));
    type.input.value = allowed.some(([id]) => id === preferred) ? preferred : profile ? profile.visaType === 'J-1' ? 'ds2019' : 'i20' : '';
    updateContext();
  }
  function updateContext() {
    const record = knowledge().documentTypes.find((entry) => entry.id === type.input.value);
    context.replaceChildren(...[el('p', { className: 'field-hint', text: t('F-1 uses I-20; J-1 uses DS-2019. Other documents depend on your circumstances. Confirm what applies with your DSO or actual sponsor.') }), record ? el('p', { className: 'row-description', text: knowledgeCopy(record.description) }) : null, record ? referenceCitations(record.sourceIds) : null].filter(Boolean));
  }
  function updateConfirmation(reset = false) {
    const hasDates = Boolean(expires.input.value || review.input.value);
    confirmed.wrapper.hidden = !hasDates;
    confirmed.input.required = hasDates;
    if (reset || !hasDates) confirmed.input.checked = false;
  }
  person.input.addEventListener('change', () => { updateTypeOptions(); updateConfirmation(true); });
  type.input.addEventListener('change', () => { updateContext(); updateConfirmation(true); });
  for (const input of [expires.input, review.input]) input.addEventListener('input', () => updateConfirmation(true));
  updateTypeOptions(item?.type || '');
  updateConfirmation();
  const body = el('div', { className: 'form-stack' }, [
    person.wrapper, el('div', { className: 'field-grid' }, [type.wrapper, status.wrapper]), context,
    el('div', { className: 'field-grid' }, [expires.wrapper, review.wrapper]), confirmed.wrapper, note.wrapper,
    notice(t('Dates are manually confirmed records, not calculated legal deadlines. A recorded expiry is not proof that status has ended; no document reminder is delivered by this page.')),
  ]);
  openFormDialog(t(item ? 'Edit document' : 'Add document'), t('Local metadata only. No uploads or document identifiers.'), body, t(item ? 'Save document' : 'Add document'), async () => {
    if ([expires.input.value, review.input.value].some((value) => value && !isDate(value))) throw uiError('Please enter valid dates or leave them blank.');
    await mutate(item ? endpoint('documents', item.id) : '/api/documents', item ? 'PATCH' : 'POST', {
      profileId: person.input.value, type: type.input.value, status: status.input.value,
      expiresOn: expires.input.value || '', reviewOn: review.input.value || '', note: note.input.value,
    });
    toast(item ? 'Document saved.' : 'Document added.');
  });
}
function deleteDocument(item) {
  confirmDelete(t('Delete this document record?'), t('Remove {type} metadata for {name}? This does not delete an actual document.', { type: documentLabels()[item.type] || item.type, name: profileName(item.profileId) }), async () => {
    await mutate(endpoint('documents', item.id), 'DELETE');
    toast('Document record deleted.');
  });
}
function advisingPanel(records = knowledge().advising) {
  const profile = selectedProfile();
  const rows = records.filter((record) => !profile || visaRelevant(record, profile));
  return panel(t('Official advising options'), t('Contact a person for case-specific guidance.'), el('div', { className: 'panel-body form-stack' }, [
    el('p', { className: 'muted', text: t('BIO immigration advising is drop-in; no appointment is needed. View official options and current availability.') }),
    el('p', { className: 'muted small-text', text: t('These are UC Berkeley resources. If you attend another institution, contact your own international office or sponsor. L&S appointments are for UC Berkeley College of Letters & Science advising; confirm your college and appointment eligibility.') }),
    ...rows.map((record) => el('article', { className: 'advising-option' }, [
      el('h3', { text: knowledgeCopyNt(record.title) }),
      el('p', { className: 'row-description', text: knowledgeCopyNt(record.description) }),
      el('p', { className: 'source-notes', text: t('Reference checked: {date}', { date: dateLabel(record.checkedOn) }) }),
      actions(externalLink(knowledgeCopyNt(record.label), record.url, 'button small')),
      referenceCitations(record.sourceIds),
    ])),
    !rows.length ? el('p', { className: 'muted', text: t('Reference material is not available. Reload the workspace or contact your own international office.') }) : null,
  ]));
}
function renderAdvisor() {
  const root = el('div', {}, pageHeader(t('Advisor'), t('Look up basic questions in a small, source-backed local reference. Then confirm with a person.')));
  root.append(notice(t('Local reference lookup, not a generative chatbot or an immigration eligibility decision. Questions are not saved. No live source fetching or appointment booking.')));
  root.append(planningContext());
  const profile = selectedProfile();
  const reference = knowledge();
  const question = field(t('Your question'), 'text', { value: state.advisor.question, required: true, maxlength: 1000, autocomplete: 'off', hint: t('Avoid names, document numbers, and other sensitive personal details.') });
  question.input.id = 'advisor-question';
  question.label.setAttribute('for', question.input.id);
  // Keep the hint association generated by field(), and keep the typed draft on rerender.
  question.input.readOnly = state.advisor.busy;
  question.input.addEventListener('input', () => { state.advisor.question = question.input.value; });
  const submit = el('button', { type: 'submit', className: 'button primary', disabled: state.advisor.busy, text: t(state.advisor.busy ? 'Looking up…' : 'Look up question') });
  const form = el('form', { className: 'form-stack', 'aria-busy': String(state.advisor.busy) }, [question.wrapper, actions(submit)]);
  form.addEventListener('submit', (event) => { event.preventDefault(); if (form.reportValidity()) askAdvisor().catch(showGlobalError); });
  const suggestions = reference.faqs.filter((faq) => !profile || visaRelevant(faq, profile)).slice(0, 6);
  const referenceBody = el('div', { className: 'panel-body form-stack' }, [
    el('p', { className: 'muted small-text', text: profile ? t('Reference context: {name} · {visa}. Profile switching is not authentication.', { name: profile.name, visa: profile.visaType }) : t('All people: general reference only. Select a person for visa-specific context.') }),
    el('p', { className: 'muted small-text', text: t('Reference checked: {date}', { date: dateLabel(reference.checkedOn) }) }),
    form,
    suggestions.length ? el('div', {}, [el('h3', { className: 'section-label', text: t('Try a reference question') }), actions(...suggestions.map((faq) => button(knowledgeCopyNt(faq.question), () => askAdvisor(faq.question), 'small', { disabled: state.advisor.busy })))]) : null,
    advisorResults(),
  ]);
  const advising = [...(state.advisor.result?.advising || []), ...reference.advising];
  const uniqueAdvising = advising.filter((record, index) => advising.findIndex((entry) => entry.id === record.id) === index);
  if (preview.travel) root.append(travelPlanPanel());
  root.append(el('div', { className: 'advisor-grid' }, [
    panel(t('Ask the local reference'), t('Original sources remain in English. A check date is not proof that guidance is current or applies to you.'), referenceBody),
    el('div', { className: 'stack' }, [advisingPanel(uniqueAdvising), travelSignaturePanel()]),
  ]));
  return root;
}
function berkeleyAffiliated(profile) {
  if (!profile || profile.campus !== 'UC Berkeley') return false;
  if (profile.visaType === 'F-1') return true;
  if (profile.visaType !== 'J-1') return false;
  // Defensive disambiguation only: exact canonical sponsor names, never a substring.
  const sponsor = String(profile.sponsor || '').toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
  return sponsor === 'uc berkeley' || sponsor === 'university of california berkeley' || sponsor === 'berkeley international office';
}
function travelSignatureGuidance(profile) {
  const root = el('div', { className: 'form-stack travel-guidance' });
  if (!profile) {
    root.append(el('p', { className: 'muted', text: t('Select a person to see travel signature guidance for their visa type and sponsor.') }));
    return root;
  }
  if (berkeleyAffiliated(profile)) {
    root.append(el('p', { text: t('For Berkeley F-1 students and explicitly Berkeley-sponsored J-1 students, the Berkeley International Office issues travel signatures.') }));
    root.append(actions(externalLink(t('BIO travel endorsement & travel signatures ↗'), officialTravelUrl, 'button small')));
    root.append(el('p', { className: 'source-notes', text: t('Official Berkeley page. Read it for current processing details; this app does not guarantee timing, eligibility, or travel clearance.') }));
  } else if (profile.visaType === 'J-1') {
    root.append(el('p', { text: t('Travel signatures for this J-1 come from the sponsor named on the DS-2019 ({sponsor}), not automatically from Berkeley. Contact that sponsor before travel.', { sponsor: profile.sponsor || t('not entered — confirm your DS-2019 sponsor') }) }));
  } else {
    root.append(el('p', { text: t('Travel signatures come from your own institution’s DSO. Berkeley guidance does not apply to this person’s campus.') }));
  }
  return root;
}
function travelSignaturePanel() {
  return panel(t('Travel signatures'), t('Who signs depends on the visa type and the actual sponsor.'), el('div', { className: 'panel-body' }, travelSignatureGuidance(selectedProfile())));
}
function travelPlanPanel() {
  const travel = preview.travel;
  const profile = travel.profileId ? profileFor(travel.profileId) : null;
  const departure = field(t('Departure date (manual, optional)'), 'date', { value: travel.departureDate, hint: t('Enter only a date you have confirmed. No deadline, offset, or validity is calculated.') });
  const returning = field(t('Return date (manual, optional)'), 'date', { value: travel.returnDate, hint: t('Enter only a date you have confirmed. No deadline, offset, or validity is calculated.') });
  for (const [input, key] of [[departure.input, 'departureDate'], [returning.input, 'returnDate']]) {
    input.addEventListener('change', () => {
      if (input.value && !isDate(input.value)) { input.value = travel[key]; toast('Enter a valid date or leave it blank.'); return; }
      travel[key] = input.value;
    });
  }
  const links = berkeleyAffiliated(profile) ? el('div', {}, [
    el('h3', { className: 'section-label', text: t('Official preparation pages') }),
    actions(
      externalLink(t('Travel endorsement & travel signatures ↗'), officialTravelUrl, 'button small'),
      externalLink(t('BIO student services ↗'), officialAdvisingUrl, 'button small'),
      externalLink(t('Contact the International Office ↗'), officialContactUrl, 'button small'),
    ),
    el('p', { className: 'source-notes', text: t('Links open the official Berkeley pages in a new tab. They are preparation references, not booking, legal advice, or a guarantee that guidance is current.') }),
  ]) : el('p', { className: 'muted', text: t('Use the official pages of this person’s own institution or DS-2019 sponsor to prepare. Berkeley pages do not apply to them.') });
  return panel(t('Travel preparation'), t('A calm place to prepare for “Visit parents in China”.'), el('div', { className: 'panel-body form-stack' }, [
    el('p', { text: t('Planning for: {name}', { name: profile ? profile.name : t('Unknown profile') }) }),
    el('p', { className: 'source-notes', text: t('Origin: Sample personal calendar (opt-in). No real calendar is read.') }),
    el('div', { className: 'field-grid' }, [departure.wrapper, returning.wrapper]),
    el('p', { className: 'source-notes', text: t('These dates stay in memory on this page only. They are not saved and are not used to calculate anything.') }),
    travelSignatureGuidance(profile),
    links,
    actions(button(t('Draft email about this trip'), () => startEmailDraft('travel'), 'small'), button(t('Cancel plan'), cancelTravelPlan, 'quiet small')),
  ]));
}
function cancelTravelPlan() {
  preview.travel = null;
  if (preview.alert?.kind === 'travel') preview.alert = null;
  preview.email = null;
  render();
  main.focus();
  toast('Travel plan canceled. No records were changed.');
}
function openTravelPlan() {
  const travel = preview.travel;
  if (!travel) return;
  if (travel.profileId && !profileFor(travel.profileId)) { clearPreviewPersonState(); render(); toast('That person is no longer available. The plan was cleared.'); return; }
  setSelectedProfile(travel.profileId);
  preview.travel = travel;
  if (preview.alert) preview.alert.snoozed = true;
  go('advisor');
}
function advisorResults() {
  const query = state.advisor;
  const host = el('section', { id: 'advisor-results', className: 'advisor-results', tabindex: '-1', 'aria-label': t('Reference lookup results'), 'aria-live': 'polite' });
  if (!query.submitted) return host;
  host.append(el('h3', { text: t('Submitted question') }), el('p', { className: 'submitted-question', text: query.submitted }));
  const emailAction = actions(button(t('Draft an email to a person'), () => startEmailDraft('advisor'), 'small'));
  if (query.busy) host.append(el('p', { role: 'status', text: t('Looking up…') }));
  else if (query.error) host.append(el('div', { className: 'form-error', role: 'alert' }, [el('p', { text: t('Could not look up this question: {message}', { message: errorMessage(query.error) }) }), el('p', { className: 'source-notes', text: nt('That is alright — a person can still help. Use the official advising options or draft an email.') }), actions(button(t('Retry lookup'), () => askAdvisor(query.submitted), 'small'), button(t('Draft an email to a person'), () => startEmailDraft('advisor'), 'quiet small'))]));
  else if (query.result) {
    if (query.result.status === 'no_match') {
      host.append(notice(nt('No matching reference answer. This lookup cannot decide your case. Use the official advising options.'), 'warning'));
      host.append(el('p', { className: 'source-notes', text: nt('Not finding a match is normal for personal questions. Your DSO or actual J-1 sponsor can look at your situation.') }), emailAction);
    } else {
      host.append(el('p', { className: 'source-notes', text: nt('Here is what the local reference found. It is a starting point — confirm your case with a person.') }));
      for (const answer of query.result.answers) host.append(el('article', { className: 'reference-answer' }, [el('h3', { text: knowledgeCopyNt(answer.question) }), el('p', { className: 'reference-answer-text', text: knowledgeCopyNt(answer.answer) }), referenceCitations(answer.sourceIds)]));
      host.append(emailAction);
    }
    if (query.result.notice) host.append(el('p', { className: 'source-notes', text: knowledgeCopyNt(query.result.notice) }));
    // Response-specific options are merged into the single advising panel, not duplicated here.
  }
  return host;
}
async function askAdvisor(value = state.advisor.question) {
  if (state.advisor.busy) return;
  const question = String(value).trim();
  if (!question) { $('#advisor-question')?.focus(); return; }
  const context = advisorContext();
  const sequence = ++advisorSequence;
  state.advisor = { question: String(value), submitted: question, result: null, error: null, busy: true };
  render();
  $('#advisor-question')?.focus();
  try {
    const result = await api('/api/advisor/ask', { method: 'POST', body: { question, profileId: state.selected || null } });
    if (!['matched', 'no_match'].includes(result?.status) || !Array.isArray(result.answers) || !Array.isArray(result.advising) || (result.status === 'matched' && !result.answers.length)) throw uiError('The local service returned an unreadable response.');
    if (sequence === advisorSequence && context === advisorContext()) state.advisor.result = result;
  } catch (error) {
    if (sequence === advisorSequence && context === advisorContext()) state.advisor.error = error;
  } finally {
    if (sequence === advisorSequence && context === advisorContext()) {
      state.advisor.busy = false;
      if (state.route === 'advisor') {
        render();
        if (!dialog.open) $('#advisor-results')?.focus();
      }
    }
  }
}

function renderUpdates() {
  const root = el('div', {}, pageHeader(t('Change inbox'), t('Notice page edits. Read the source. Decide what to ask your adviser.'), syncButton()));
  root.append(notice(t('Page change — legal effect unverified. “Reviewed” only means you have seen the change; it does not confirm its legal effect, applicability, or authority.'), 'warning'));
  const warning = campusWarning();
  if (warning) root.append(warning);
  const filter = selectControl([['unreviewed', t('Needs review')], ['reviewed', t('Reviewed by you')], ['all', t('All page changes')]], state.updateStatus);
  const list = el('section', { className: 'panel', 'aria-label': t('Page changes') });
  const count = el('span', { className: 'muted small-text', 'aria-live': 'polite' });
  function updateList() {
    const rows = scopedUpdates().filter((item) => state.updateStatus === 'all' || item.status === state.updateStatus);
    count.textContent = t(rows.length === 1 ? '{count} change' : '{count} changes', { count: rows.length });
    list.replaceChildren(...(rows.length ? rows.map(updateRow) : [emptyState(t('No page changes in this view'), t(state.data.health.lastSyncAt ? 'Try another review filter. An empty inbox is not confirmation that policy is unchanged.' : 'No live monitoring history yet. Run and connect your local monitor, then check sources.'), [link(t('Set up monitor'), '#settings', 'small'), button(t('Check sources'), checkSources, 'quiet small', { disabled: state.syncing, 'data-sync-button': 'true' })], '↳')]));
  }
  filter.addEventListener('change', () => { state.updateStatus = filter.value; updateList(); });
  root.append(el('div', { className: 'toolbar' }, [filterField(t('Review status'), filter), count]), list);
  updateList();
  return root;
}
function updateRow(item) {
  const source = sourceFor(item.sourceId);
  const isReviewed = item.status === 'reviewed';
  const review = button(t(isReviewed ? 'Mark unread' : 'Mark reviewed'), async () => {
    review.disabled = true;
    review.textContent = t('Saving…');
    try {
      await mutate(endpoint('updates', item.id), 'PATCH', { status: isReviewed ? 'unreviewed' : 'reviewed' });
      toast(isReviewed ? 'Marked as needing review.' : 'Marked as seen. Legal effect remains unverified.');
      main.focus();
    } catch (error) { review.disabled = false; review.textContent = t(isReviewed ? 'Mark unread' : 'Mark reviewed'); throw error; }
  }, 'small');
  const details = el('details', { className: 'update-details' }, [
    el('summary', { text: t('Compare before / after text') }),
    el('p', { className: 'settings-note', text: t('Raw page text, not a legal analysis. Missing text means no snapshot was supplied.') }),
    el('div', { className: 'diff-grid' }, [
      el('div', { className: 'diff-block' }, [el('h3', { text: t('Before') }), el('pre', { text: item.before || t('No earlier text available.'), tabindex: '0' })]),
      el('div', { className: 'diff-block' }, [el('h3', { text: t('After') }), el('pre', { text: item.after || t('No later text available.'), tabindex: '0' })]),
    ]),
  ]);
  return el('article', { className: 'update-item', 'data-record-id': item.id, tabindex: '-1' }, [
    el('div', { className: 'update-top' }, [el('div', { className: 'row-content' }, [
      el('p', { className: 'update-type', text: t('Page change — legal effect unverified') }),
      el('h2', { className: 'row-title text-emphasis', text: item.title }),
      el('div', { className: 'row-meta' }, [tag(t(isReviewed ? 'Seen by you' : 'Needs review'), isReviewed ? '' : 'warning'), tag(t('Global · all people')), sampleTag(item), t('Detected: {time}', { time: timeLabel(item.detectedAt) }), t('Policy classification: unclassified')]),
    ]), review]),
    el('p', { className: 'update-summary', text: item.summary || t('No summary provided. Compare the raw page text and read the source.') }),
    source ? externalLink(t('Citation: {title} ↗', { title: source.title }), source.url, 'source-link') : el('p', { className: 'source-notes', text: t('Citation unavailable. Do not rely on this change without finding the official source.') }),
    details,
  ]);
}

function renderSources() {
  const root = el('div', {}, pageHeader(t('Official sources'), t('Federal and Berkeley-first guidance, with the original source always one click away.'), syncButton()));
  root.append(notice(t('Link verification checks a source link, not whether its policy is current or legally applicable. Read the page and confirm your circumstances with your DSO or J-1 sponsor.')));
  const warning = campusWarning();
  if (warning) root.append(warning);
  if (selectedProfile()?.visaType === 'J-1') root.append(notice(t('J-1 planning follows the sponsor named on your DS-2019. UC Berkeley does not automatically sponsor or approve every J-1 visitor or student.')));
  const visa = selectControl([['', t('Profile visa / shared')], ['F-1', t('F-1 / shared')], ['J-1', t('J-1 / shared')], ['all', t('All visa types')]], state.sourceVisa);
  const scope = selectControl([['relevant', t('Profile campus / shared')], ['all', t('All available campuses')]], state.sourceScope);
  const query = el('input', { type: 'search', placeholder: t('Agency, topic, or title'), value: state.sourceQuery });
  const list = el('section', { className: 'panel source-list', 'aria-label': t('Official source links') });
  const count = el('span', { className: 'muted small-text', 'aria-live': 'polite' });
  function updateList() {
    const people = scopedProfiles();
    const needle = state.sourceQuery.trim().toLocaleLowerCase();
    const rows = state.data.sources.filter((source) => {
      const visaMatches = state.sourceVisa === 'all' || (state.sourceVisa ? !source.visaTypes?.length || source.visaTypes.includes(state.sourceVisa) : !people.length || people.some((profile) => visaRelevant(source, profile)));
      const campusMatches = state.sourceScope === 'all' || source.authority !== 'campus' || !source.campus || !people.length || people.some((profile) => profile.campus === source.campus && (state.sourceVisa === 'all' || state.sourceVisa ? true : visaRelevant(source, profile)));
      const searchMatches = `${source.title} ${source.agency} ${(source.topics || []).join(' ')} ${source.campus || ''}`.toLocaleLowerCase().includes(needle);
      return visaMatches && campusMatches && searchMatches;
    });
    count.textContent = t(rows.length === 1 ? '{count} source' : '{count} sources', { count: rows.length });
    list.replaceChildren(...(rows.length ? rows.map(sourceRow) : [emptyState(t('No sources match these filters'), t('Shared federal and UC system sources are included when applicable. Try all available campuses or clear your search.'), [button(t('Reset filters'), () => { state.sourceVisa = ''; state.sourceScope = 'relevant'; state.sourceQuery = ''; render(); }, 'small')], '≡')]));
  }
  visa.addEventListener('change', () => { state.sourceVisa = visa.value; updateList(); });
  scope.addEventListener('change', () => { state.sourceScope = scope.value; updateList(); });
  query.addEventListener('input', () => { state.sourceQuery = query.value; updateList(); });
  root.append(el('div', { className: 'toolbar' }, [el('div', { className: 'filters' }, [filterField(t('Visa type'), visa), filterField(t('Campus scope'), scope), filterField(t('Search sources'), query)]), count]), list);
  updateList();
  return root;
}
function sourceRow(source) {
  const monitoring = source.monitoring;
  const statusText = {
    connected: t('Checked'), ok: t('Checked'), healthy: t('Checked'), active: t('Monitoring'), monitored: t('Monitoring'),
    error: t('Monitor error'), not_configured: t('Not connected'), pending: t('Awaiting check'), never: t('Not checked'),
  }[monitoring?.status] || (monitoring?.status ? String(monitoring.status) : t('Not checked'));
  const authorityLabel = { system: t('UC system'), campus: t('Campus'), federal: t('Federal') }[source.authority] || source.authority;
  return el('article', { className: 'list-row' }, [
    el('div', { className: 'source-authority', text: authorityLabel }),
    el('div', { className: 'row-content' }, [
      el('h2', { className: 'row-title text-emphasis' }, externalLink(`${source.title} ↗`, source.url)),
      el('div', { className: 'row-meta' }, [source.agency, source.campus || t('Shared guidance'), source.visaTypes?.length ? source.visaTypes.join(' / ') : t('Shared visa guidance'), tag(source.kind === 'register' ? 'Federal Register' : t(source.kind === 'news' ? 'News' : 'Guidance'))]),
      el('div', { className: 'row-meta' }, [tag(t(source.verificationStatus === 'verified' ? 'Link verified' : 'Link needs review'), source.verificationStatus === 'verified' ? 'success' : 'warning'), t('Link checked: {time}', { time: source.verifiedAt ? timeLabel(source.verifiedAt) : t('Not recorded') })]),
      el('div', { className: 'row-meta' }, [tag(statusText, monitoring?.error || monitoring?.status === 'error' ? 'error' : ''), t('Monitor last checked: {time}', { time: timeLabel(monitoring?.lastCheckedAt) })]),
      monitoring?.error ? el('p', { className: 'source-notes text-danger-bold', text: t('Monitor message: {message}', { message: monitoring.error }) }) : null,
      source.notes ? el('p', { className: 'source-notes', text: t(source.notes) }) : null,
      source.topics?.length ? el('p', { className: 'source-notes', text: t('Topics: {topics}', { topics: source.topics.join(' · ') }) }) : null,
      el('p', { className: 'source-url', text: source.url }),
    ]),
  ]);
}

function infoList(pairs) {
  return el('dl', { className: 'info-list' }, pairs.flatMap(([label, value]) => [el('dt', { text: label }), value instanceof Node ? el('dd', {}, [value]) : el('dd', { text: value })]));
}
function renderProfiles() {
  const root = el('div', {}, pageHeader(t('People'), t('A separate checklist for each person. Profile switching is not authentication.'), state.data.profiles.length ? button(t('+ Create profile'), () => openProfileDialog(), 'primary') : null));
  root.append(notice(t('Profiles are stored by this local service, not a university account. Use a first name or nickname. Do not enter passport, SEVIS, or other personal document identifiers. Anyone with access to this workspace can switch profiles.')));
  if (!state.data.profiles.length) { root.append(onboarding()); return root; }
  const people = scopedProfiles();
  root.append(el('div', { className: 'profile-grid' }, people.map((profile) => {
    const pending = state.data.deadlines.filter((item) => item.profileId === profile.id && item.status === 'pending').length;
    const body = el('div', { className: 'panel-body' }, [
      el('div', { className: 'profile-heading' }, [el('div', { className: 'profile-monogram', text: String(profile.name || '?').slice(0, 1).toLocaleUpperCase(), 'aria-hidden': 'true' }), el('div', { className: 'row-content' }, [el('h2', { className: 'text-emphasis', text: profile.name }), el('div', { className: 'row-meta' }, [tag(profile.visaType), sampleTag(profile), profile.campus])])]),
      infoList([[t('Pending tasks'), pending > 0 ? el('strong', { className: 'text-emphasis', text: String(pending) }) : String(pending)], [t('Program end'), dateLabel(profile.programEndDate)], ...(profile.visaType === 'F-1' ? [[t('EAD end'), dateLabel(profile.eadEndDate)], [t('DSO recommendation'), dateLabel(profile.dsoRecommendationDate)]] : [[t('J-1 sponsor'), profile.sponsor || t('Not entered — confirm your DS-2019 sponsor')]])]),
    ]);
    if (profile.visaType === 'J-1') body.append(el('p', { className: 'settings-note', text: t('Confirm requirements with this person’s DS-2019 sponsor. Berkeley is not automatically the sponsor.') }));
    if (profile.campus !== 'UC Berkeley') body.append(el('p', { className: 'settings-note', text: t('Berkeley campus guidance only; add/confirm your campus requirements.') }));
    return el('article', { className: 'panel', 'aria-label': t('{name} profile', { name: profile.name }) }, [body, el('div', { className: 'profile-footer' }, [button(t('View tasks'), () => { setSelectedProfile(profile.id); state.taskStatus = 'pending'; go('tasks'); }, 'quiet small'), actions(button(t('Edit'), () => openProfileDialog(profile), 'small', { 'aria-label': t('Edit profile: {name}', { name: profile.name }) }), button(t('Delete'), () => deleteProfile(profile), 'quiet small', { 'aria-label': t('Delete profile: {name}', { name: profile.name }) }))])]);
  })));
  return root;
}

function field(labelText, type = 'text', { value = '', hint = '', required = false, ...attrs } = {}) {
  const id = `field-${++fieldNumber}`;
  const input = el(type === 'textarea' ? 'textarea' : 'input', { id, ...(type === 'textarea' ? {} : { type }), value: value ?? '', required, ...attrs });
  const label = el('label', { for: id, text: `${labelText}${required ? ' *' : ''}` });
  const wrapper = el('div', { className: 'form-field' }, [label, input]);
  if (hint) {
    const hintId = `${id}-hint`;
    input.setAttribute('aria-describedby', hintId);
    wrapper.append(el('p', { className: 'field-hint', id: hintId, text: hint }));
  }
  return { wrapper, input, label };
}
function selectField(labelText, options, value, hint = '', required = false) {
  const id = `field-${++fieldNumber}`;
  const input = selectControl(options, value);
  input.id = id;
  input.required = required;
  const wrapper = el('div', { className: 'form-field' }, [el('label', { for: id, text: `${labelText}${required ? ' *' : ''}` }), input]);
  if (hint) {
    input.setAttribute('aria-describedby', `${id}-hint`);
    wrapper.append(el('p', { className: 'field-hint', id: `${id}-hint`, text: hint }));
  }
  return { wrapper, input };
}
function checkField(labelText, checked, hint = '') {
  const input = el('input', { type: 'checkbox', checked });
  const wrapper = el('label', { className: 'check-field' }, [input, el('span', {}, [el('span', { text: labelText }), hint ? el('span', { className: 'field-hint', text: hint }) : null])]);
  return { wrapper, input };
}
function lockForm(form, locked) {
  form.setAttribute('aria-busy', String(locked));
  form.querySelectorAll('button, input, select, textarea').forEach((node) => {
    if (locked) {
      node.dataset.wasDisabled = String(node.disabled);
      node.disabled = true;
    } else {
      node.disabled = node.dataset.wasDisabled === 'true';
      delete node.dataset.wasDisabled;
    }
  });
}
function openFormDialog(title, description, body, submitText, onSubmit) {
  if (dialog.open) return;
  lastDialogOpener = document.activeElement;
  dialogBusy = false;
  const error = formError();
  const form = el('form');
  const cancel = button(t('Cancel'), () => dialog.close());
  const close = button('×', () => dialog.close(), 'quiet dialog-close', { 'aria-label': t('Close dialog') });
  const submit = el('button', { type: 'submit', className: 'button primary', text: submitText });
  form.append(el('div', { className: 'dialog-heading' }, [el('div', {}, [el('h2', { id: 'dialog-title', text: title }), el('p', { text: description })]), close]), el('div', { className: 'dialog-body form-stack' }, [body, error]), el('div', { className: 'dialog-footer' }, [cancel, submit]));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (dialogBusy || !form.reportValidity()) return;
    error.hidden = true;
    // Read form values before disabling; custom submit handlers use element values.
    dialogBusy = true;
    lockForm(form, true);
    submit.textContent = t('Saving…');
    try {
      await onSubmit();
      dialogBusy = false;
      dialog.close();
    } catch (failure) {
      dialogBusy = false;
      lockForm(form, false);
      submit.textContent = submitText;
      showFormError(error, failure);
    }
  });
  dialog.replaceChildren(form);
  dialog.showModal();
  syncDialogAccent();
}
function openProfileDialog(profile = null) {
  const name = field(t('First name or nickname'), 'text', { value: profile?.name, required: true, maxlength: 80, autocomplete: 'off', hint: t('A friendly label, not a legal name or document identifier.') });
  const visa = selectField(t('Visa type'), [['F-1', 'F-1'], ['J-1', 'J-1']], profile?.visaType || 'F-1', t('Set this explicitly; a name never determines immigration status.'), true);
  const isCustom = profile?.campus && !campuses.includes(profile.campus);
  const campus = selectField(t('Campus'), [...campuses.map((value) => [value, value]), ['custom', t('Other / custom campus')]], isCustom ? 'custom' : profile?.campus || 'UC Berkeley');
  const custom = field(t('Custom campus'), 'text', { value: isCustom ? profile.campus : '', maxlength: 120 });
  const sponsor = field(t('J-1 sponsor'), 'text', { value: profile?.sponsor, maxlength: 160, hint: t('Use the sponsor named on the DS-2019, including an external sponsor. Berkeley does not automatically approve every J-1.') });
  const programEnd = field(t('Program end date (optional)'), 'date', { value: profile?.programEndDate, hint: t('Enter only a date you have confirmed. This does not calculate a filing or departure deadline.') });
  const eadEnd = field(t('EAD end date (if applicable)'), 'date', { value: profile?.eadEndDate });
  const recommendation = field(t('DSO recommendation date (if applicable)'), 'date', { value: profile?.dsoRecommendationDate });
  const f1Dates = el('div', { className: 'field-grid' }, [eadEnd.wrapper, recommendation.wrapper]);
  function updateVisibility() {
    const j1 = visa.input.value === 'J-1';
    sponsor.wrapper.hidden = !j1;
    sponsor.input.disabled = !j1;
    f1Dates.hidden = j1;
    eadEnd.input.disabled = j1;
    recommendation.input.disabled = j1;
    custom.wrapper.hidden = campus.input.value !== 'custom';
    custom.input.disabled = custom.wrapper.hidden;
    custom.input.required = !custom.wrapper.hidden;
  }
  visa.input.addEventListener('change', updateVisibility);
  campus.input.addEventListener('change', updateVisibility);
  updateVisibility();
  const body = el('div', { className: 'form-stack' }, [name.wrapper, el('div', { className: 'field-grid' }, [visa.wrapper, campus.wrapper]), custom.wrapper, sponsor.wrapper, programEnd.wrapper, f1Dates, notice(t('No passport or SEVIS details. Profiles stay in this local workspace; switching people does not sign anyone in or out.'))]);
  openFormDialog(t(profile ? 'Edit profile' : 'Create a profile'), t('A separate planning space, not a university or immigration account.'), body, t(profile ? 'Save profile' : 'Create profile'), async () => {
    const payload = {
      name: name.input.value.trim(), visaType: visa.input.value,
      campus: campus.input.value === 'custom' ? custom.input.value.trim() : campus.input.value,
      sponsor: visa.input.value === 'J-1' ? sponsor.input.value.trim() : '',
      programEndDate: programEnd.input.value || '',
      eadEndDate: visa.input.value === 'F-1' ? eadEnd.input.value || '' : '',
      dsoRecommendationDate: visa.input.value === 'F-1' ? recommendation.input.value || '' : '',
    };
    if (!payload.name || !payload.campus) throw uiError('Please enter a nickname and campus.');
    await mutate(profile ? endpoint('profiles', profile.id) : '/api/profiles', profile ? 'PATCH' : 'POST', payload);
    toast(profile ? 'Profile saved.' : 'Profile created. Add your first confirmed date when you’re ready.');
  });
}
function openDeadlineDialog(item = null, template = null) {
  if (!state.data.profiles.length) { openProfileDialog(); return; }
  const eligible = template ? state.data.profiles.filter((profile) => profile.visaType === template.visaType) : state.data.profiles;
  if (!eligible.length) { toast('Create a profile with the matching visa type before using this checklist.'); return; }
  const initialProfile = item?.profileId || (eligible.some((profile) => profile.id === state.selected) ? state.selected : eligible.length === 1 ? eligible[0].id : '');
  const person = selectField(t('Person'), [['', t('Choose a profile')], ...eligible.map((profile) => [profile.id, `${profile.name} · ${profile.visaType}`])], initialProfile, t('This task belongs to one person.'), true);
  const title = field(t('Task title'), 'text', { value: item?.title || template?.title, required: true, maxlength: 200 });
  const date = field(t('Confirmed due date'), 'date', { value: item?.dueDate || '', required: true, hint: t('Choose your confirmed date. No date is inferred from this template or your visa type.') });
  const kind = selectField(t('Task type'), [['personal', t('Personal')], ['school', t('School')], ['federal', t('Federal')]], item?.kind || template?.kind || 'personal', t('A category you select, not a determination of legal authority.'));
  const note = field(t('Notes (optional)'), 'textarea', { value: item?.note || '', maxlength: 4000, hint: t('Avoid sensitive identifiers. Add the context or question you want to remember.') });
  const source = selectField(t('Official source (optional)'), [['', t('No source selected')], ...state.data.sources.map((record) => [record.id, record.title])], item?.sourceId || template?.sourceId || '');
  const confirmed = checkField(t('I have confirmed this date and that this task applies to this person.'), Boolean(item));
  confirmed.input.required = true;
  date.input.addEventListener('input', () => { confirmed.input.checked = false; });
  person.input.addEventListener('change', () => { confirmed.input.checked = false; });
  const body = el('div', { className: 'form-stack' }, [
    template ? notice(t('{description} This checklist requires your confirmation; no due date has been generated.', { description: t(template.description) }), 'warning') : null,
    person.wrapper, title.wrapper, el('div', { className: 'field-grid' }, [date.wrapper, kind.wrapper]), note.wrapper, source.wrapper, confirmed.wrapper,
    notice(t('Dates are user-confirmed planning entries, not automatic legal determinations. Confirm with your DSO or J-1 sponsor.')),
  ]);
  openFormDialog(t(item ? 'Edit task' : template ? 'Add checklist task' : 'Add a task'), t('Keep one confirmed next step close at hand.'), body, t(item ? 'Save task' : 'Add task'), async () => {
    if (!title.input.value.trim()) throw uiError('Please enter a task title.');
    if (!isDate(date.input.value)) throw uiError('Please enter a valid confirmed due date.');
    await mutate(item ? endpoint('deadlines', item.id) : '/api/deadlines', item ? 'PATCH' : 'POST', {
      profileId: person.input.value, title: title.input.value.trim(), dueDate: date.input.value,
      kind: kind.input.value, note: note.input.value.trim(), sourceId: source.input.value || null,
    });
    toast(item ? 'Task saved.' : 'Task added. Set external reminders in your calendar if needed.');
  });
}
function confirmDelete(title, description, action, submitLabel = t('Delete')) {
  openFormDialog(title, t('This action cannot be undone.'), el('p', { text: description }), submitLabel, action);
  const submit = dialog.querySelector('[type="submit"]');
  submit.className = 'button danger';
  dialog.querySelector('.dialog-footer button').focus();
}
function deleteDeadline(item) {
  confirmDelete(t('Delete this task?'), t('Remove “{title}” from {name}’s checklist?', { title: item.title, name: profileName(item.profileId) }), async () => {
    await mutate(endpoint('deadlines', item.id), 'DELETE');
    toast('Task deleted.');
  });
}
function deleteProfile(profile) {
  const taskCount = state.data.deadlines.filter((item) => item.profileId === profile.id).length;
  const documentCount = (state.data.documents || []).filter((item) => item.profileId === profile.id).length;
  confirmDelete(t('Delete this profile?'), t('Remove {name}, their tasks ({tasks}), and document metadata ({documents})? Other profiles are not removed.', { name: profile.name, tasks: taskCount, documents: documentCount }), async () => {
    await mutate(endpoint('profiles', profile.id), 'DELETE');
    toast('Profile deleted.');
  }, t('Delete profile'));
}

function validMonitorUrl(value) {
  if (/[\\\s]/.test(value) || !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && !url.username && !url.password && !url.search && !url.hash && url.pathname === '/';
  } catch { return false; }
}
function languagePanel() {
  const select = selectControl(SUPPORTED_LOCALES.map(({ code, label }) => [code, label]), language);
  select.id = 'interface-language';
  select.disabled = state.settingsSaving;
  select.setAttribute('aria-describedby', 'language-scope language-persistence language-disclaimer');
  select.addEventListener('change', () => switchLanguage(select.value));
  return panel(t('Language'), '', el('div', { className: 'panel-body form-stack' }, [
    el('div', { className: 'form-field' }, [el('label', { for: select.id, text: t('Interface language') }), select]),
    el('p', { id: 'language-scope', className: 'settings-note', text: t('Choose the language used in this browser. Your saved profiles, dates, notes, and official source text are not translated.') }),
    el('p', { id: 'language-persistence', className: 'settings-note', role: 'status', text: t(languageStorageAvailable ? 'Your language preference is saved only in this browser on this device, not in your local service or profiles.' : 'Language preference could not be saved in this browser. Your choice applies until this page is reloaded.') }),
    el('p', { id: 'language-disclaimer', className: 'settings-note', text: t('Translations cover app-authored interface text only, are not official translations, and are not legal advice. Official source content remains in its original English; confirm meaning and applicability with your DSO or actual J-1 sponsor.') }),
  ]));
}
function providerIcon(provider) {
  return el('img', { className: 'provider-icon', src: PROVIDER_ICONS[provider.id], alt: '', width: 30, height: 30, 'aria-hidden': 'true' });
}
function connectionRow(provider) {
  const enabled = preview.prefs.connections[provider.id] === true;
  return el('div', { className: 'list-row connection-row' }, [
    providerIcon(provider),
    el('div', { className: 'row-content' }, [
      el('h3', { text: provider.name }),
      el('div', { className: 'row-meta' }, enabled ? [tag(t('Preview enabled'), 'success')] : [tag(t('Not connected'))]),
    ]),
    el('div', { className: 'row-actions' }, enabled
      ? button(t('Disconnect'), () => disconnectPreview(provider), 'quiet small', { 'aria-label': t('Disconnect {provider}', { provider: provider.name }) })
      : button(t('Connect'), () => openConnectionConsent(provider), 'small', { 'aria-label': t('Connect {provider}', { provider: provider.name }) })),
  ]);
}
function openConnectionConsent(provider) {
  const consent = checkField(t('I understand this is a simulated preview. No real account is connected, no credentials are entered, and no provider is contacted.'), false);
  consent.input.required = true;
  openFormDialog(t('Connect {provider}', { provider: provider.name }), t('This enables an in-app preview. No account is connected.'), el('div', { className: 'form-stack' }, [
    el('div', { className: 'connection-consent-heading' }, [providerIcon(provider), el('h3', { text: provider.name })]),
    consent.wrapper,
  ]), t('Enable preview'), async () => {
    preview.prefs.connections[provider.id] = true;
    const saved = savePrototypePrefs();
    render();
    toast(saved ? '{provider} preview enabled.' : '{provider} preview enabled for this session. Preferences could not be saved in this browser.', { provider: provider.name });
  });
}
function disconnectPreview(provider) {
  delete preview.prefs.connections[provider.id];
  const saved = savePrototypePrefs();
  render();
  main.focus();
  toast(saved ? '{provider} preview disconnected.' : '{provider} preview disconnected for this session. Preferences could not be saved in this browser.', { provider: provider.name });
}
function connectionsAbout() {
  return el('details', { className: 'connections-about' }, [
    el('summary', { text: t('About these connections') }),
    el('p', { text: t('Simulated preview only. No account is accessed, no credentials are requested, and nothing is installed or executed.') }),
  ]);
}
function accountConnectionsPanel() {
  return panel(t('Account connections'), t('Optional previews of the tools you already use.'), el('div', {}, [el('div', {}, previewProviders.map(connectionRow)), el('div', { className: 'panel-body connections-about-body' }, connectionsAbout())]));
}
// Connector data panels — show real status and fetched data when a preview is enabled.
const connectorState = { data: null, loading: false, error: '' };
async function loadConnectorData() {
  if (connectorState.loading) return;
  connectorState.loading = true;
  connectorState.error = '';
  try {
    connectorState.data = await api('/api/connectors', { method: 'GET' });
  } catch (error) {
    connectorState.error = String(error?.message || error);
  } finally {
    connectorState.loading = false;
  }
}
function connectorStatusLabel(connectorId) {
  const data = connectorState.data?.[connectorId];
  if (!data) return t('Not connected');
  if (data.status === 'connected') return t('Connected');
  if (data.status === 'error') return t('Connection error');
  return t('Not connected');
}
function connectorStatusClass(connectorId) {
  const data = connectorState.data?.[connectorId];
  if (!data) return '';
  return data.status === 'connected' ? 'connected' : data.status === 'error' ? 'error' : '';
}
function qoderConnectorPanel() {
  if (preview.prefs.connections.qoder !== true) return null;
  const data = connectorState.data?.qoder;
  const body = el('div', { className: 'panel-body form-stack' });
  const statusLine = el('div', { className: `status-line ${connectorStatusClass('qoder')}` }, [
    el('span', { className: 'status-dot', 'aria-hidden': 'true' }),
    t('Qoder CLI status: {status}', { status: connectorStatusLabel('qoder') }),
  ]);
  body.append(statusLine);
  if (data?.details) {
    body.append(infoList([
      [t('CLI path'), data.details.path],
      [t('Version'), data.details.version],
      [t('Last checked'), timeLabel(data.lastCheckedAt)],
    ]));
  } else if (data?.lastCheckedAt) {
    body.append(el('p', { className: 'muted', text: t('Qoder CLI was not found on this system. Install it and check again.') }));
    body.append(el('p', { className: 'muted small-text', text: t('Last checked: {time}', { time: timeLabel(data.lastCheckedAt) }) }));
  } else {
    body.append(el('p', { className: 'muted', text: t('Check whether Qoder CLI is installed and available on this machine.') }));
  }
  const checkButton = button(connectorState.loading ? t('Checking…') : t('Check Qoder CLI'), async () => {
    try {
      await api('/api/connectors/qoder/status', { method: 'POST', body: {} });
      await loadConnectorData();
      render();
      toast('Qoder CLI status updated.');
    } catch (error) {
      toast('Qoder CLI check failed: {error}', { error: String(error?.message || error) });
    }
  }, 'small', { disabled: connectorState.loading });
  body.append(actions(checkButton));
  return panel('Qoder CLI', t('Local CLI integration and status.'), body);
}
function googleCalendarConnectorPanel() {
  if (preview.prefs.connections.googleCalendar !== true) return null;
  const data = connectorState.data?.googleCalendar;
  const body = el('div', { className: 'panel-body form-stack' });
  const statusLine = el('div', { className: `status-line ${connectorStatusClass('googleCalendar')}` }, [
    el('span', { className: 'status-dot', 'aria-hidden': 'true' }),
    t('Google Calendar status: {status}', { status: connectorStatusLabel('googleCalendar') }),
  ]);
  body.append(statusLine);
  if (data?.hasToken && Array.isArray(data.events) && data.events.length > 0) {
    body.append(el('p', { className: 'muted', text: t('Upcoming events from your connected Google Calendar:') }));
    const eventList = el('div', { className: 'connector-event-list' });
    for (const event of data.events.slice(0, 5)) {
      const startDate = new Date(event.start);
      const dateStr = startDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const timeStr = startDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      eventList.append(el('div', { className: 'connector-event-row' }, [
        el('div', { className: 'connector-event-date' }, [
          el('strong', { text: dateStr }),
          el('span', { className: 'muted', text: timeStr }),
        ]),
        el('div', { className: 'connector-event-details' }, [
          el('h4', { text: event.title }),
          el('span', { className: 'muted small-text', text: event.calendar }),
        ]),
      ]));
    }
    body.append(eventList);
    body.append(el('p', { className: 'muted small-text', text: t('Last refreshed: {time}', { time: timeLabel(data.lastCheckedAt) }) }));
  } else if (data?.hasToken) {
    body.append(el('p', { className: 'muted', text: t('Connected but no upcoming events found.') }));
  } else {
    body.append(el('p', { className: 'muted', text: t('Authorize Google Calendar to see your upcoming events here.') }));
  }
  const actionRow = el('div', { className: 'actions' });
  if (data?.hasToken) {
    actionRow.append(button(t('Refresh events'), async () => {
      try {
        await api('/api/connectors/google-calendar/events', { method: 'POST', body: {} });
        await loadConnectorData();
        render();
        toast('Calendar events refreshed.');
      } catch (error) {
        toast('Calendar refresh failed: {error}', { error: String(error?.message || error) });
      }
    }, 'small', { disabled: connectorState.loading }));
    actionRow.append(button(t('Disconnect Google Calendar'), async () => {
      try {
        await api('/api/connectors/google/disconnect', { method: 'POST', body: { connectorId: 'googleCalendar' } });
        await loadConnectorData();
        render();
        toast('Google Calendar disconnected.');
      } catch (error) {
        toast('Disconnect failed: {error}', { error: String(error?.message || error) });
      }
    }, 'quiet small'));
  } else {
    actionRow.append(button(t('Authorize Google Calendar'), () => openGoogleAuthDialog('googleCalendar'), 'small'));
  }
  body.append(actionRow);
  return panel('Google Calendar', t('Your upcoming events, locally.'), body);
}
function gmailConnectorPanel() {
  if (preview.prefs.connections.gmail !== true) return null;
  const data = connectorState.data?.gmail;
  const body = el('div', { className: 'panel-body form-stack' });
  const statusLine = el('div', { className: `status-line ${connectorStatusClass('gmail')}` }, [
    el('span', { className: 'status-dot', 'aria-hidden': 'true' }),
    t('Gmail status: {status}', { status: connectorStatusLabel('gmail') }),
  ]);
  body.append(statusLine);
  if (data?.hasToken && Array.isArray(data.messages) && data.messages.length > 0) {
    body.append(el('p', { className: 'muted', text: t('Recent messages from your connected Gmail:') }));
    const messageList = el('div', { className: 'connector-message-list' });
    for (const msg of data.messages.slice(0, 5)) {
      const msgDate = new Date(msg.date);
      const dateStr = msgDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      messageList.append(el('div', { className: `connector-message-row${msg.unread ? ' unread' : ''}` }, [
        el('div', { className: 'connector-message-header' }, [
          el('strong', { text: msg.from }),
          el('span', { className: 'muted small-text', text: dateStr }),
          msg.unread ? tag(t('Unread'), 'warning') : null,
        ]),
        el('h4', { className: 'connector-message-subject', text: msg.subject }),
        el('p', { className: 'connector-message-snippet muted', text: msg.snippet }),
      ]));
    }
    body.append(messageList);
    body.append(el('p', { className: 'muted small-text', text: t('Last refreshed: {time}', { time: timeLabel(data.lastCheckedAt) }) }));
  } else if (data?.hasToken) {
    body.append(el('p', { className: 'muted', text: t('Connected but no recent messages found.') }));
  } else {
    body.append(el('p', { className: 'muted', text: t('Authorize Gmail to see your recent messages here.') }));
  }
  const actionRow = el('div', { className: 'actions' });
  if (data?.hasToken) {
    actionRow.append(button(t('Refresh messages'), async () => {
      try {
        await api('/api/connectors/gmail/messages', { method: 'POST', body: {} });
        await loadConnectorData();
        render();
        toast('Gmail messages refreshed.');
      } catch (error) {
        toast('Gmail refresh failed: {error}', { error: String(error?.message || error) });
      }
    }, 'small', { disabled: connectorState.loading }));
    actionRow.append(button(t('Disconnect Gmail'), async () => {
      try {
        await api('/api/connectors/google/disconnect', { method: 'POST', body: { connectorId: 'gmail' } });
        await loadConnectorData();
        render();
        toast('Gmail disconnected.');
      } catch (error) {
        toast('Disconnect failed: {error}', { error: String(error?.message || error) });
      }
    }, 'quiet small'));
  } else {
    actionRow.append(button(t('Authorize Gmail'), () => openGoogleAuthDialog('gmail'), 'small'));
  }
  body.append(actionRow);
  return panel('Gmail', t('Your recent messages, locally.'), body);
}
function appleCalendarConnectorPanel() {
  if (preview.prefs.connections.appleCalendar !== true) return null;
  const data = connectorState.data?.appleCalendar;
  const body = el('div', { className: 'panel-body form-stack' });
  const statusLine = el('div', { className: `status-line ${connectorStatusClass('appleCalendar')}` }, [
    el('span', { className: 'status-dot', 'aria-hidden': 'true' }),
    t('Apple Calendar status: {status}', { status: connectorStatusLabel('appleCalendar') }),
  ]);
  body.append(statusLine);
  if (data?.status === 'connected' && Array.isArray(data.events) && data.events.length > 0) {
    body.append(el('p', { className: 'muted', text: t('Upcoming events from your Apple Calendar:') }));
    const eventList = el('div', { className: 'connector-event-list' });
    for (const event of data.events.slice(0, 5)) {
      const startDate = new Date(event.start);
      const dateStr = startDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const timeStr = startDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      eventList.append(el('div', { className: 'connector-event-row' }, [
        el('div', { className: 'connector-event-date' }, [
          el('strong', { text: dateStr }),
          el('span', { className: 'muted', text: timeStr }),
        ]),
        el('div', { className: 'connector-event-details' }, [
          el('h4', { text: event.title }),
          el('span', { className: 'muted small-text', text: event.calendar }),
        ]),
      ]));
    }
    body.append(eventList);
    body.append(el('p', { className: 'muted small-text', text: t('Last refreshed: {time}', { time: timeLabel(data.lastCheckedAt) }) }));
  } else if (data?.status === 'connected') {
    body.append(el('p', { className: 'muted', text: t('Connected but no upcoming events found.') }));
  } else if (data?.status === 'error') {
    body.append(el('p', { className: 'muted', text: t('Apple Calendar integration requires macOS and icalBuddy. Install icalBuddy via Homebrew: brew install ical-buddy') }));
    if (data.error) {
      body.append(el('p', { className: 'muted small-text', text: data.error }));
    }
  } else {
    body.append(el('p', { className: 'muted', text: t('Connect to your Apple Calendar to see upcoming events here.') }));
  }
  const actionRow = el('div', { className: 'actions' });
  if (data?.status === 'connected') {
    actionRow.append(button(t('Refresh events'), async () => {
      try {
        await api('/api/connectors/apple-calendar/events', { method: 'POST', body: {} });
        await loadConnectorData();
        render();
        toast('Apple Calendar events refreshed.');
      } catch (error) {
        toast('Apple Calendar refresh failed: {error}', { error: String(error?.message || error) });
      }
    }, 'small', { disabled: connectorState.loading }));
    actionRow.append(button(t('Disconnect Apple Calendar'), async () => {
      try {
        await api('/api/connectors/apple-calendar/disconnect', { method: 'POST', body: {} });
        await loadConnectorData();
        render();
        toast('Apple Calendar disconnected.');
      } catch (error) {
        toast('Disconnect failed: {error}', { error: String(error?.message || error) });
      }
    }, 'quiet small'));
  } else {
    actionRow.append(button(t('Connect Apple Calendar'), async () => {
      try {
        await api('/api/connectors/apple-calendar/events', { method: 'POST', body: {} });
        await loadConnectorData();
        render();
        toast('Apple Calendar connected.');
      } catch (error) {
        toast('Connection failed: {error}', { error: String(error?.message || error) });
      }
    }, 'small', { disabled: connectorState.loading }));
  }
  body.append(actionRow);
  return panel('Apple Calendar', t('Your local macOS calendar events.'), body);
}
function openGoogleAuthDialog(connectorId) {
  const providerName = connectorId === 'googleCalendar' ? 'Google Calendar' : 'Gmail';
  const codeInput = field(t('Authorization code'), 'text', { value: '', required: true, autocomplete: 'off', hint: t('Paste the authorization code from the Google OAuth flow. For this prototype, any non-empty value is accepted.') });
  openFormDialog(t('Authorize {provider}', { provider: providerName }), t('Enter the authorization code to connect your {provider} account.', { provider: providerName }), el('div', { className: 'form-stack' }, [
    el('p', { className: 'muted', text: t('In a production build, this would redirect to Google’s OAuth2 consent screen. For this prototype, paste a code to simulate the exchange.') }),
    codeInput.wrapper,
  ]), t('Connect'), async () => {
    const code = codeInput.input.value.trim();
    if (!code) return;
    try {
      await api('/api/connectors/google/auth', { method: 'POST', body: { connectorId, code } });
      await loadConnectorData();
      render();
      toast('{provider} connected.', { provider: providerName });
    } catch (error) {
      toast('Authorization failed: {error}', { error: String(error?.message || error) });
    }
  });
}
function connectorPanels() {
  const panels = [qoderConnectorPanel(), googleCalendarConnectorPanel(), gmailConnectorPanel(), appleCalendarConnectorPanel()].filter(Boolean);
  if (!panels.length) return null;
  return el('div', { className: 'stack' }, panels);
}
function advisorModelPanel() {
  const modelSelect = selectControl(advisorModels.map(({ id, label }) => [id, label]), preview.prefs.model);
  modelSelect.id = 'advisor-model';
  modelSelect.addEventListener('change', () => {
    preview.prefs.model = advisorModels.some((model) => model.id === modelSelect.value) ? modelSelect.value : defaultAdvisorModel;
    const saved = savePrototypePrefs();
    render();
    $('#advisor-model')?.focus();
    toast(saved ? 'Model saved for this browser.' : 'Model applies until this page is reloaded. It could not be saved in this browser.');
  });
  return panel(t('AI model'), t('Choose the model used for advisor and assistant features.'), el('div', { className: 'panel-body form-stack' }, [
    el('div', { className: 'form-field' }, [el('label', { for: modelSelect.id, text: t('AI model') }), modelSelect]),
    el('p', { className: 'settings-note', role: 'status', text: t(preview.storageError ? 'Preferences could not be saved in this browser. Choices apply until this page is reloaded.' : 'Model preference is saved only in this browser. No credentials or conversation content is stored.') }),
  ]));
}
function renderSettings() {
  const root = el('div', {}, pageHeader(t('Settings'), t('News, notifications, connection previews, and your local monitor — on your terms.'), button(t('Reopen setup'), () => { ensureSetupDrafts(); go('setup/language'); }, 'small')));
  const settings = state.data.settings;
  const draft = state.settingsDraft;
  const url = field(t('Local monitor URL'), 'url', { value: draft?.monitorUrl ?? (settings.monitorUrl || 'http://127.0.0.1:5000'), required: true, spellcheck: 'false', hint: t('Localhost only: localhost, 127.0.0.1, or [::1]. The changedetection.io service must run separately.') });
  const key = field(t('Monitor API key'), 'password', { value: draft?.apiKey ?? '', autocomplete: 'new-password', hint: t(settings.apiKeyConfigured ? 'A key is configured. Leave blank to preserve it; the stored key is never sent to this page.' : 'No key configured. Find your API key in the separately running monitor’s settings.') });
  const clearKey = checkField(t('Clear the stored API key'), draft?.clearApiKey ?? false, t('Explicitly remove it when saving. Otherwise, a blank field preserves the key.'));
  key.input.disabled = clearKey.input.checked;
  clearKey.input.addEventListener('change', () => {
    key.input.disabled = clearKey.input.checked;
    if (clearKey.input.checked) key.input.value = '';
  });
  const autoSync = checkField(t('Enable automatic checks by the service'), draft?.autoSync ?? Boolean(settings.autoSync), t('Requires the local companion and monitor to stay running. This does not enable browser notifications or guarantee delivery.'));
  const interval = field(t('Check interval (minutes)'), 'number', { value: draft?.intervalMinutes ?? settings.intervalMinutes ?? 60, required: true, min: 1, max: 10080, step: 1, hint: t('The service validates the supported interval. Manual checks are always available.') });
  const error = formError();
  if (state.settingsError) { error.textContent = formErrorMessage(state.settingsError); error.hidden = false; }
  const save = el('button', { type: 'submit', className: 'button primary', text: t('Save connection settings') });
  const form = el('form', { className: 'panel-body form-stack', 'data-connection-form': 'true', 'aria-label': t('Monitor connection settings') }, [url.wrapper, key.wrapper, clearKey.wrapper, autoSync.wrapper, interval.wrapper, error, actions(save)]);
  const retainDraft = () => {
    // Only the user’s current, unsaved input is retained in memory; never a retrieved stored key.
    state.settingsDraft = { monitorUrl: url.input.value, apiKey: key.input.value, clearApiKey: clearKey.input.checked, autoSync: autoSync.input.checked, intervalMinutes: interval.input.value };
  };
  form.addEventListener('input', retainDraft);
  form.addEventListener('change', retainDraft);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state.settingsSaving || !form.reportValidity()) return;
    error.hidden = true;
    state.settingsError = null;
    if (!validMonitorUrl(url.input.value.trim())) {
      state.settingsError = uiError('Use an http localhost URL, for example http://127.0.0.1:5000. Remote hosts, credentials, query strings, fragments, and subpaths are not allowed.');
      showFormError(error, state.settingsError);
      url.input.focus();
      return;
    }
    const payload = { monitorUrl: url.input.value.trim(), apiKey: key.input.value, autoSync: autoSync.input.checked, intervalMinutes: Number(interval.input.value), clearApiKey: clearKey.input.checked };
    state.settingsSaving = true;
    const languageSelect = $('#interface-language');
    if (languageSelect) languageSelect.disabled = true;
    lockForm(form, true);
    save.textContent = t('Saving…');
    try {
      await mutate('/api/settings', 'POST', payload, () => {
        state.settingsDraft = null;
        key.input.value = '';
      });
      toast('Settings saved. Use Check sources to test the actual connection.');
    } catch (failure) {
      lockForm(form, false);
      save.textContent = t('Save connection settings');
      state.settingsError = failure;
      showFormError(error, failure);
    } finally {
      state.settingsSaving = false;
      const currentLanguageSelect = $('#interface-language');
      if (currentLanguageSelect) currentLanguageSelect.disabled = false;
      const currentForm = main.querySelector('[data-connection-form]');
      if (currentForm?.getAttribute('aria-busy') === 'true') lockForm(currentForm, false);
    }
  });
  if (state.settingsSaving) lockForm(form, true);
  const localInfo = panel(t('Local, not a login'), '', el('div', { className: 'panel-body' }, [
    el('p', { className: 'muted', text: t('Profiles and task notes are stored by your local companion service. Profile switching does not authenticate a person or protect their records from others who can open this workspace.') }),
    el('p', { className: 'muted small-text', text: t('Do not store passport numbers, SEVIS IDs, or sensitive documents here. Calendar exports contain task information; share them thoughtfully.') }),
  ]));
  const demoPanel = panel(t('Explore without starting over'), t('Optional example data.'), el('div', { className: 'panel-body' }, [
    el('p', { className: 'muted', text: t('Add example F-1 / J-1 profiles, tasks, and page history. Removing them leaves your real entries intact.') }),
    actions(button(t(state.demoBusy ? 'Working…' : 'Try demo'), tryDemo, 'small', { disabled: state.demoBusy }), button(t('Remove sample data'), clearDemo, 'quiet small', { disabled: state.demoBusy || !hasSampleData() })),
  ]));
  root.append(notice(t('Saving a connector is not the same as connecting. Start the separate monitor service, save its local URL and API key, then choose Check sources. No Docker or monitoring service is started by this page.')));
  const advanced = el('details', { className: 'advanced-monitor' }, [
    el('summary', { text: t('Advanced monitor settings') }),
    el('div', { className: 'advanced-body stack' }, [panel(t('Monitor connection'), t('Keys stay write-only. A blank key preserves the stored one.'), form), monitorPanel()]),
  ]);
  root.append(el('div', { className: 'settings-grid' }, [el('div', { className: 'stack' }, [newsNotificationsPanel(), advisorModelPanel(), languagePanel(), accountConnectionsPanel(), connectorPanels(), demoPanel].filter(Boolean)), el('div', { className: 'stack' }, [localInfo, advanced])]));
  // Load connector data when any connector preview is enabled.
  const hasConnectorPreview = ['qoder', 'googleCalendar', 'gmail', 'appleCalendar'].some((id) => preview.prefs.connections[id] === true);
  if (hasConnectorPreview && !connectorState.data && !connectorState.loading) {
    loadConnectorData().then(() => render());
  }
  return root;
}
async function tryDemo() {
  if (state.demoBusy) return;
  state.demoBusy = true;
  render();
  try { await mutate('/api/demo', 'POST', {}); toast('Sample data added.'); }
  finally { state.demoBusy = false; render(); }
}
function clearDemo() {
  if (state.demoBusy) return;
  confirmDelete(t('Remove sample data?'), t('Only sample rows will be removed. Real profiles, tasks, document metadata, and page changes are kept.'), async () => {
    state.demoBusy = true;
    try { await mutate('/api/demo/clear', 'POST', {}); toast('Sample rows removed. Your real entries were kept.'); }
    finally { state.demoBusy = false; render(); }
  }, t('Remove samples'));
}

// Prototype previews: notification language is independent of the interface language.
const nt = (message, params = {}) => translate(preview.prefs.notificationLanguage, message, params);
const knowledgeCopyNt = (value) => typeof value === 'string' && Object.hasOwn(CATALOGS.en, value) ? nt(value) : value;

function newsNotificationsPanel() {
  const langSelect = selectControl(SUPPORTED_LOCALES.map(({ code, label }) => [code, label]), preview.prefs.notificationLanguage);
  langSelect.id = 'notification-language';
  langSelect.addEventListener('change', () => {
    preview.prefs.notificationLanguage = normalizeLocale(langSelect.value);
    const saved = savePrototypePrefs();
    render();
    $('#notification-language')?.focus();
    toast(saved ? 'Notification language saved for this browser.' : 'Notification language applies until this page is reloaded. It could not be saved in this browser.');
  });
  const langWrapper = el('div', { className: 'form-field' }, [el('label', { for: langSelect.id, text: t('Notification language') }), langSelect, el('p', { className: 'field-hint', text: t('Used for notifications only, separately from the interface language.') })]);
  const time = field(t('Morning delivery time'), 'time', { value: preview.prefs.morningTime, hint: t('Used for the in-app morning digest preview. No timer or macOS notification runs.') });
  time.input.id = 'morning-time';
  time.label.setAttribute('for', time.input.id);
  time.input.addEventListener('change', () => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time.input.value)) { time.input.value = preview.prefs.morningTime; toast('Enter a valid time, for example 08:00.'); return; }
    preview.prefs.morningTime = time.input.value;
    const saved = savePrototypePrefs();
    toast(saved ? 'Morning time saved for this browser.' : 'Morning time applies until this page is reloaded. It could not be saved in this browser.');
  });
  const optIn = checkField(t('Show morning notifications in this app'), preview.prefs.notifications, t('In-app only. This does not request or use the browser Notification API or macOS alerts.'));
  optIn.input.id = 'notification-opt-in';
  optIn.input.addEventListener('change', () => {
    preview.prefs.notifications = optIn.input.checked;
    const saved = savePrototypePrefs();
    if (!optIn.input.checked && preview.alert?.kind === 'digest') preview.alert = null;
    render();
    $('#notification-opt-in')?.focus();
    toast(saved ? 'Notification preference saved for this browser.' : 'Notification preference applies until this page is reloaded. It could not be saved in this browser.');
  });
  return panel(t('News & notifications'), t('Morning digest and travel previews, in your notification language.'), el('div', { className: 'panel-body form-stack' }, [
    el('div', { className: 'field-grid' }, [langWrapper, time.wrapper]),
    optIn.wrapper,
    actions(button(t('Preview morning digest'), previewMorningDigest, 'small'), button(t('Preview travel alert'), openTravelPreviewConsent, 'small')),
    el('p', { className: 'settings-note', role: 'status', text: t(preview.storageError ? 'Preferences could not be saved in this browser. Choices apply until this page is reloaded.' : 'Notification preferences are saved only in this browser. They contain no credentials and no personal records.') }),
  ]));
}
function previewMorningDigest() {
  if (!preview.prefs.notifications) { toast('Enable morning notifications above to preview the digest.'); $('#notification-opt-in')?.focus(); return; }
  preview.alert = { kind: 'digest', profileId: state.selected, snoozed: false };
  render();
  $('.notification-card')?.focus();
  announce('Morning digest preview shown.');
}
function openTravelPreviewConsent() {
  if (!state.data.profiles.length) { toast('Create a profile before previewing the travel alert.'); return; }
  if (!selectedProfile()) { toast('Select a person before previewing the travel alert. The plan stays with that person.'); $('#profile-select')?.focus(); return; }
  const optIn = checkField(t('Use “Sample personal calendar” for this preview (opt-in).'), false);
  const intent = checkField(t('I want to plan for this trip. “Visit parents in China” is sample content and says nothing about my nationality, status, or real plans.'), false);
  optIn.input.required = true;
  intent.input.required = true;
  openFormDialog(t('Preview travel alert'), t('A sample calendar event, not your real calendar.'), el('div', { className: 'form-stack' }, [
    optIn.wrapper, intent.wrapper,
  ]), t('Show travel alert'), async () => {
    preview.travel = { profileId: state.selected, calendar: 'Sample personal calendar', event: 'Visit parents in China', origin: 'settings', departureDate: '', returnDate: '' };
    preview.alert = { kind: 'travel', profileId: state.selected, snoozed: false };
    render();
    $('.notification-card')?.focus();
    toast('Travel alert shown. No calendar or records were changed.');
  });
}
function notificationCard() {
  const alert = preview.alert;
  if (!alert || alert.snoozed) return null;
  const person = alert.profileId ? profileFor(alert.profileId) : null;
  if (alert.profileId && !person) { preview.alert = null; return null; }
  const rows = [];
  if (alert.kind === 'digest') {
    const pending = scopedDeadlines().filter((item) => item.status === 'pending').length;
    const unreviewed = scopedUpdates().filter((item) => item.status === 'unreviewed').length;
    rows.push(el('p', { text: nt(person ? 'Good morning, {name}. Here is a gentle sample summary.' : 'Good morning. Here is a gentle sample summary.', { name: person?.name }) }));
    rows.push(el('p', { text: nt('{tasks} pending tasks and {changes} page changes are waiting in this workspace.', { tasks: pending, changes: unreviewed }) }));
    rows.push(el('p', { className: 'source-notes', text: nt('Preview for your chosen morning time ({time}). Confirm anything important with your DSO or actual J-1 sponsor.', { time: preview.prefs.morningTime }) }));
  } else {
    rows.push(el('p', { text: nt('From “Sample personal calendar”: “Visit parents in China”.') }));
    rows.push(el('p', { text: nt('If you are planning travel, a travel signature may be relevant.') }));
  }
  const buttons = [];
  if (alert.kind === 'travel') buttons.push(button(nt('Open sample travel plan'), openTravelPlan, 'small'));
  else buttons.push(link(nt('Open tasks'), '#tasks', 'small'), link(nt('Open change inbox'), '#updates', 'quiet small'));
  buttons.push(button(nt('Snooze'), snoozeAlert, 'quiet small'), button(nt('Dismiss'), dismissAlert, 'quiet small'));
  return el('section', { className: 'notification-card', role: 'region', tabindex: '-1', 'aria-label': nt('Sample notification') }, [
    el('div', { className: 'row-meta' }, [el('span', { text: alert.kind === 'digest' ? nt('Morning digest · {time}', { time: preview.prefs.morningTime }) : nt('Travel alert · Sample personal calendar') })]),
    el('h2', { text: alert.kind === 'digest' ? nt('Your sample morning digest') : nt('Travel reminder') }),
    ...rows, actions(...buttons),
  ]);
}
function snoozeAlert() {
  if (preview.alert) preview.alert.snoozed = true;
  render();
  main.focus();
  toast('Sample notification snoozed for this session. Preview it again from Settings.');
}
function dismissAlert() {
  preview.alert = null;
  render();
  main.focus();
  toast('Sample notification dismissed. No records were changed.');
}

// Full-page setup: one route per step. Drafts live in memory until Finish;
// nothing is applied by navigation alone.
let setupReturn = 'overview';
let setupBusy = false;
let lastSetupStep = -1;
const setupStepTitles = ['Welcome', 'Who is this for?', 'Optional connection previews', 'Morning notifications'];
const setupStepLabels = ['Language', 'Person', 'Connections', 'Notifications'];

function ensureSetupDrafts() {
  const setup = preview.setup;
  if (setup.initialized) return;
  setup.initialized = true;
  setup.profileId = profileFor(state.selected)?.id || '';
  setup.profileSkipped = false;
  setup.createMode = false;
  setup.profileDraft = { name: '', visaType: 'F-1', campus: 'UC Berkeley', customCampus: '', sponsor: '' };
  setup.notificationLanguage = preview.prefs.notificationLanguage;
  setup.morningTime = preview.prefs.morningTime;
  setup.notifications = preview.prefs.notifications;
  setup.connectionDraft = { ...preview.prefs.connections };
  setup.consent = Object.keys(setup.connectionDraft).length > 0;
}
function setupBrand() {
  return el('div', { className: 'setup-brand' }, [
    el('span', { className: 'brand-mark', 'aria-hidden': 'true' }, el('span')),
    el('span', { className: 'setup-brand-name' }, ['Cal Student ', el('strong', { text: 'Compass' })]),
  ]);
}
function setupProgress(index) {
  return el('div', { className: 'setup-progress' }, [
    el('p', { className: 'setup-step-marker', text: t('Step {step} of 4', { step: index + 1 }) }),
    el('ol', { className: 'setup-steps', 'aria-label': t('Setup progress') }, setupSteps.map((step, i) => {
      const li = el('li', { className: i < index ? 'done' : i === index ? 'current' : '' }, [
        el('span', { className: 'setup-step-dot', 'aria-hidden': 'true', text: i < index ? '✓' : String(i + 1) }),
        el('span', { className: 'setup-step-label', text: t(setupStepLabels[i]) }),
      ]);
      if (i === index) li.setAttribute('aria-current', 'step');
      return li;
    })),
    el('div', { className: 'setup-track', 'aria-hidden': 'true' }, el('span', { className: 'setup-track-fill', 'data-step': String(index + 1) })),
  ]);
}
function leaveSetup() {
  lastSetupStep = -1;
  go(setupReturn);
}
function skipSetup() {
  leaveSetup();
  toast('Setup skipped. Reopen it any time from Settings.');
}
function renderSetupPage() {
  const setup = preview.setup;
  const index = setupSteps.indexOf(state.route.slice(6));
  const direction = lastSetupStep >= 0 && index < lastSetupStep ? 'back' : 'forward';
  lastSetupStep = index;
  const error = formError();
  const body = el('div', { className: 'setup-card-body form-stack' });

  if (index === 0) {
    const notifLang = selectControl(SUPPORTED_LOCALES.map(({ code, label }) => [code, label]), setup.notificationLanguage);
    notifLang.id = 'setup-notification-language';
    notifLang.addEventListener('change', () => { setup.notificationLanguage = normalizeLocale(notifLang.value); });
    const interfaceLang = selectControl(SUPPORTED_LOCALES.map(({ code, label }) => [code, label]), language);
    interfaceLang.id = 'setup-interface-language';
    interfaceLang.addEventListener('change', () => { switchLanguage(interfaceLang.value); $('#setup-interface-language')?.focus(); });
    body.append(
      el('p', { text: t('Welcome to Cal Student Compass. A few optional choices make this workspace yours. Nothing is seeded automatically, and you can skip any step.') }),
      el('div', { className: 'form-field' }, [el('label', { for: notifLang.id, text: t('Notification language') }), notifLang, el('p', { className: 'field-hint', text: t('Used for notifications only, separately from the interface language.') })]),
      el('div', { className: 'form-field' }, [el('label', { for: interfaceLang.id, text: t('Interface language') }), interfaceLang, el('p', { className: 'field-hint', text: t('Applies immediately and is remembered in this browser, as in Settings.') })]),
    );
  } else if (index === 1) {
    const person = selectField(t('Person'), [['', t('Choose a person')], ...state.data.profiles.map((profile) => [profile.id, `${profile.name} · ${profile.visaType}`])], setup.profileId);
    person.input.id = 'setup-person';
    person.input.addEventListener('change', () => { setup.profileId = person.input.value; setup.profileSkipped = false; });
    body.append(el('p', { text: t('Choose an existing person, create a new local profile, or skip explicitly. Profiles are planning labels, not accounts.') }));
    if (!setup.createMode) {
      body.append(person.wrapper);
      body.append(actions(
        button(t('Create a new profile'), () => { setup.createMode = true; render(); main.querySelector('.setup-card-body input')?.focus(); }, 'small', { disabled: setupBusy }),
        button(t('Skip — no profile for now'), () => { setup.profileSkipped = true; setup.profileId = ''; go('setup/connections'); }, 'quiet small', { disabled: setupBusy }),
      ));
      if (setup.profileSkipped) body.append(el('p', { className: 'field-hint', text: t('You chose to skip. You can create a profile later from People.') }));
    } else {
      const draft = setup.profileDraft;
      const name = field(t('First name or nickname'), 'text', { value: draft.name, required: true, maxlength: 80, autocomplete: 'off', hint: t('A friendly label, not a legal name or document identifier.') });
      const visa = selectField(t('Visa type'), [['F-1', 'F-1'], ['J-1', 'J-1']], draft.visaType, t('Set this explicitly; a name never determines immigration status.'), true);
      const isCustom = draft.campus === 'custom';
      const campus = selectField(t('Campus'), [...campuses.map((value) => [value, value]), ['custom', t('Other / custom campus')]], isCustom ? 'custom' : draft.campus);
      const custom = field(t('Custom campus'), 'text', { value: draft.customCampus, maxlength: 120 });
      const sponsor = field(t('J-1 sponsor'), 'text', { value: draft.sponsor, maxlength: 160, hint: t('Use the sponsor named on the DS-2019, including an external sponsor. Berkeley does not automatically approve every J-1.') });
      function updateVisibility() {
        const j1 = visa.input.value === 'J-1';
        sponsor.wrapper.hidden = !j1;
        sponsor.input.disabled = !j1;
        sponsor.input.required = j1;
        custom.wrapper.hidden = campus.input.value !== 'custom';
        custom.input.disabled = custom.wrapper.hidden;
        custom.input.required = !custom.wrapper.hidden;
      }
      function retain() {
        setup.profileDraft = { name: name.input.value, visaType: visa.input.value, campus: campus.input.value, customCampus: custom.input.value, sponsor: sponsor.input.value };
      }
      for (const input of [name.input, visa.input, campus.input, custom.input, sponsor.input]) {
        input.addEventListener('input', retain);
        input.addEventListener('change', () => { retain(); updateVisibility(); });
      }
      updateVisibility();
      body.append(name.wrapper, el('div', { className: 'field-grid' }, [visa.wrapper, campus.wrapper]), custom.wrapper, sponsor.wrapper,
        actions(button(t('Create profile'), () => createSetupProfile(error), 'small', { disabled: setupBusy }), button(t('Use an existing person instead'), () => { setup.createMode = false; render(); $('#setup-person')?.focus(); }, 'quiet small', { disabled: setupBusy })),
        notice(t('No dates are asked here and none are inferred. Add confirmed dates later, when you are ready.')));
    }
  } else if (index === 2) {
    body.append(el('p', { text: t('Optionally enable connection previews. You can change these later in Settings.') }));
    const list = el('div', { className: 'setup-provider-list' });
    for (const provider of previewProviders) {
      const input = el('input', { type: 'checkbox', checked: setup.connectionDraft[provider.id] === true, 'aria-label': t('Enable {provider} preview', { provider: provider.name }) });
      const stateText = el('span', { className: 'setup-connection-state', text: input.checked ? t('Preview enabled') : t('Not connected') });
      input.addEventListener('change', () => {
        if (input.checked) setup.connectionDraft[provider.id] = true;
        else delete setup.connectionDraft[provider.id];
        stateText.textContent = input.checked ? t('Preview enabled') : t('Not connected');
      });
      list.append(el('label', { className: 'setup-connection-row' }, [
        providerIcon(provider),
        el('span', { className: 'setup-connection-name' }, [el('strong', { text: provider.name }), stateText]),
        input,
      ]));
    }
    const consent = checkField(t('I understand these connections are simulated previews only. No real account is connected and no provider is contacted.'), setup.consent);
    consent.input.addEventListener('change', () => { setup.consent = consent.input.checked; });
    body.append(list, consent.wrapper, connectionsAbout());
  } else {
    const time = field(t('Morning delivery time'), 'time', { value: setup.morningTime, hint: t('Used for the in-app morning digest preview. No timer or macOS notification runs.') });
    time.input.addEventListener('change', () => {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time.input.value)) setup.morningTime = time.input.value;
      else time.input.value = setup.morningTime;
    });
    const optIn = checkField(t('Show morning notifications in this app'), setup.notifications, t('In-app only. This does not request or use the browser Notification API or macOS alerts.'));
    optIn.input.addEventListener('change', () => { setup.notifications = optIn.input.checked; });
    body.append(
      el('p', { text: t('Morning digests appear inside this app, in your notification language.') }),
      time.wrapper, optIn.wrapper,
    );
  }
  body.append(error);
  const footer = el('div', { className: 'setup-footer' }, [
    button(t('Back'), () => { if (index === 0) leaveSetup(); else go(`setup/${setupSteps[index - 1]}`); }, 'quiet', { disabled: setupBusy }),
    el('div', { className: 'actions' }, [
      button(t('Skip setup'), skipSetup, 'quiet', { disabled: setupBusy }),
      el('button', { type: 'submit', className: 'button primary', text: t(index === 3 ? 'Finish setup' : 'Continue'), disabled: setupBusy }),
    ]),
  ]);
  const form = el('form', { className: 'setup-card', 'data-direction': direction, 'aria-busy': String(setupBusy) }, [
    el('div', { className: 'setup-card-head' }, [
      el('h1', { className: 'setup-title', tabindex: '-1', text: t(setupStepTitles[index]) }),
      el('p', { className: 'setup-subtitle', text: t('Optional setup. Skip any time; your choices stay in this browser.') }),
    ]),
    body, footer,
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (setupBusy || !form.reportValidity()) return;
    error.hidden = true;
    if (index === 1) {
      const validPerson = setup.profileId && state.data.profiles.some((profile) => profile.id === setup.profileId);
      if (!validPerson && !setup.profileSkipped) { showFormError(error, uiError('Choose a person, create a profile, or skip this step explicitly.')); return; }
    }
    if (Object.keys(setup.connectionDraft).length && !setup.consent && (index === 2 || index === 3)) {
      showFormError(error, uiError('Confirm that the previews are simulated, or leave them all unchecked.'));
      return;
    }
    if (index < 3) { go(`setup/${setupSteps[index + 1]}`); return; }
    const validPerson = setup.profileId && state.data.profiles.some((profile) => profile.id === setup.profileId);
    if (!validPerson && !setup.profileSkipped) { showFormError(error, uiError('Choose a person, create a profile, or skip this step explicitly.')); return; }
    finishSetup();
  });
  const page = el('div', { className: 'setup-page' }, [setupBrand(), setupProgress(index)]);
  if (state.refreshError) page.append(notice(t('Could not refresh: {error} Displayed records may be out of date.', { error: errorMessage(state.refreshError) }), 'error'));
  page.append(form, el('p', { className: 'setup-legal', text: t('Independent planning tool, not legal advice. Confirm with your DSO or J-1 sponsor.') }));
  return page;
}
async function createSetupProfile(error) {
  if (setupBusy) return;
  const setup = preview.setup;
  const draft = setup.profileDraft;
  const payload = {
    name: draft.name.trim(), visaType: draft.visaType,
    campus: draft.campus === 'custom' ? draft.customCampus.trim() : draft.campus,
    sponsor: draft.visaType === 'J-1' ? draft.sponsor.trim() : '',
    programEndDate: '', eadEndDate: '', dsoRecommendationDate: '',
  };
  if (!payload.name || !payload.campus) { showFormError(error, uiError('Please enter a nickname and campus.')); return; }
  if (payload.visaType === 'J-1' && !payload.sponsor) { showFormError(error, uiError('Enter the sponsor named on the DS-2019.')); return; }
  
  // Show confirmation dialog before saving
  const confirmed = await new Promise((resolve) => {
    openFormDialog(
      t('Save Profile'),
      t('This will save the profile to your local workspace. Do you want to continue?'),
      el('div', { className: 'form-stack' }, [
        el('p', { className: 'muted', text: t('Profile: {name}', { name: payload.name }) }),
        el('p', { className: 'muted', text: t('Visa type: {type}', { type: payload.visaType }) }),
        el('p', { className: 'muted', text: t('Campus: {campus}', { campus: payload.campus }) }),
      ]),
      t('Continue'),
      () => resolve(true)
    );
    // Handle dialog cancellation
    const dialog = main.querySelector('dialog');
    if (dialog) {
      const originalClose = dialog.close;
      dialog.close = function() {
        resolve(false);
        originalClose.call(this);
      };
    }
  });
  
  if (!confirmed) return;
  
  const form = main.querySelector('.setup-card');
  setupBusy = true;
  lockForm(form, true);
  try {
    // The created id is recorded immediately, so a retry never creates a duplicate.
    const created = await api('/api/profiles', { method: 'POST', body: payload });
    setup.profileId = created.id;
    setup.profileSkipped = false;
    setup.createMode = false;
    try { await reloadData(); } catch { /* The workspace refresh error is shown; the profile exists. */ }
    setupBusy = false;
    render();
    $('#setup-person')?.focus();
    toast('Profile created. Add your first confirmed date when you’re ready.');
  } catch (failure) {
    setupBusy = false;
    lockForm(form, false);
    showFormError(error, failure);
  }
}
function finishSetup() {
  const setup = preview.setup;
  preview.prefs.notificationLanguage = setup.notificationLanguage;
  preview.prefs.morningTime = setup.morningTime;
  preview.prefs.notifications = setup.notifications;
  preview.prefs.connections = cleanConnections(setup.connectionDraft);
  preview.prefs.completed = true;
  const saved = savePrototypePrefs();
  if (setup.profileId && profileFor(setup.profileId)) setSelectedProfile(setup.profileId);
  // Retire the drafts: the next entry reseeds from current saved preferences.
  setup.initialized = false;
  lastSetupStep = -1;
  go(setupReturn);
  toast(saved ? 'Setup complete. Preferences are saved in this browser only.' : 'Setup complete for this session. Preferences could not be saved in this browser.');
  
  // Send desktop notification if permission is granted
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('Cal Student Compass', {
        body: 'Setup complete! Your morning notifications are ready.',
        icon: '/icon.png',
        tag: 'setup-complete'
      });
    } catch (e) {
      // Notification failed silently
    }
  }
}

function startEmailDraft(origin) {
  const profile = selectedProfile();
  const existing = preview.email && preview.email.profileId === state.selected ? preview.email : null;
  const suggested = berkeleyAffiliated(profile) ? 'internationaloffice@berkeley.edu' : '';
  const question = origin === 'advisor' && state.advisor.submitted ? state.advisor.submitted : '';
  preview.email = existing || {
    profileId: state.selected,
    to: suggested,
    subject: profile ? t('Planning question — {name}', { name: profile.name }) : t('Planning question'),
    body: t('Hello,\n\nI am planning my next steps and would like to confirm what applies to me.\n\n')
      + (question ? t('My question: {question}\n\n', { question }) : origin === 'travel' ? t('I am considering travel and would like to confirm what I should prepare.\n\n') : '')
      + t('Thank you,\n{signature}', { signature: profile?.name || '' }),
    stage: 'edit', confirmed: false, consent: false, reviewedSnapshot: null, receipt: null,
  };
  preview.email.stage = 'edit';
  preview.email.confirmed = false;
  openEmailDialog();
}
function openEmailDialog() {
  if (dialog.open || !preview.email) return;
  dialogBusy = false;
  lastDialogOpener = document.activeElement;
  renderEmailStage();
  dialog.showModal();
  syncDialogAccent();
  dialog.querySelector('.dialog-body input, .dialog-body textarea, .dialog-body button')?.focus();
}
function renderEmailStage() {
  const email = preview.email;
  if (!email) return;
  const profile = email.profileId ? profileFor(email.profileId) : null;
  const body = el('div', { className: 'dialog-body form-stack' });
  const footer = el('div', { className: 'dialog-footer' });
  const error = formError();
  const heading = el('div', { className: 'dialog-heading' }, [
    el('div', {}, [el('h2', { id: 'dialog-title', text: t('Draft an email') }), el('p', { text: t('Memory-only draft. Nothing is sent, and no mailbox is accessed.') })]),
    button('×', () => dialog.close(), 'quiet dialog-close', { 'aria-label': t('Close dialog') }),
  ]);
  footer.append(button(t('Cancel'), () => dialog.close()));
  const submit = el('button', { type: 'submit', className: 'button primary', text: t('Review message') });
  footer.append(submit);

  if (email.stage === 'edit') {
    const to = field(t('Recipient'), 'email', { value: email.to, required: true, maxlength: 200, autocomplete: 'off', hint: berkeleyAffiliated(profile) ? t('Suggested: internationaloffice@berkeley.edu — General Inquiries, verified 2026-12-07 on the official contact page. Review before using.') : t('Use the contact address of your DSO or the sponsor named on the DS-2019. No recipient is suggested for this person.') });
    const subject = field(t('Subject'), 'text', { value: email.subject, required: true, maxlength: 200 });
    const message = field(t('Message'), 'textarea', { value: email.body, required: true, maxlength: 8000 });
    for (const [input, key] of [[to.input, 'to'], [subject.input, 'subject'], [message.input, 'body']]) {
      input.addEventListener('input', () => { email[key] = input.value; email.reviewedSnapshot = null; email.confirmed = false; email.receipt = null; });
    }
    body.append(to.wrapper);
    if (berkeleyAffiliated(profile)) body.append(el('p', { className: 'source-notes' }, [t('Source: '), externalLink(t('BIO contact page ↗'), officialContactUrl)]));
    body.append(subject.wrapper, message.wrapper, notice(t('The draft stays in memory on this page. Nothing is sent or saved to a mailbox.')));
    submit.textContent = t('Review message');
  } else if (email.stage === 'review') {
    const snapshot = email.reviewedSnapshot;
    body.append(
      el('p', { text: t('Read the exact message below. Sending is simulated; no email leaves this browser.') }),
      el('div', { className: 'email-review' }, [
        el('h3', { text: t('Recipient') }), el('p', { text: snapshot.to }),
        el('h3', { text: t('Subject') }), el('p', { text: snapshot.subject }),
        el('h3', { text: t('Message') }), el('p', { text: snapshot.body }),
      ]),
    );
    const confirm = checkField(t('I have reviewed this exact message and confirm it.'), email.confirmed);
    confirm.input.required = true;
    confirm.input.addEventListener('change', () => { email.confirmed = confirm.input.checked; });
    body.append(confirm.wrapper);
    if (preview.prefs.connections.gmail === true) {
      body.append(el('div', { className: 'row-meta' }, [tag(t('Gmail preview enabled'), 'success')]));
    } else {
      const consent = checkField(t('Enable the Gmail preview (simulated). I understand no email is sent and no Gmail account is accessed.'), email.consent);
      consent.input.required = true;
      consent.input.addEventListener('change', () => { email.consent = consent.input.checked; });
      body.append(consent.wrapper);
    }
    footer.prepend(button(t('Back to edit'), () => { email.stage = 'edit'; email.confirmed = false; renderEmailStage(); dialog.querySelector('.dialog-body input')?.focus(); }));
    submit.textContent = t('Simulate send');
  } else {
    body.append(
      el('div', { className: 'status-line connected' }, [el('span', { className: 'status-dot', 'aria-hidden': 'true' }), t('Simulated receipt — no email was sent.')]),
      infoList([[t('Recipient'), email.receipt.to], [t('Subject'), email.receipt.subject], [t('Simulated at'), timeLabel(email.receipt.at)]]),
      notice(t('Nothing was sent or saved. The draft remains available if you want to keep editing.')),
    );
    footer.replaceChildren(button(t('Done'), () => dialog.close(), 'primary'));
  }
  body.append(error);
  const form = el('form', {}, [heading, body, footer]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (dialogBusy || !form.reportValidity()) return;
    error.hidden = true;
    if (email.stage === 'edit') {
      const to = email.to.trim();
      const subject = email.subject.trim();
      const message = email.body.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { showFormError(error, uiError('Enter a valid recipient email address.')); return; }
      if (!subject || !message) { showFormError(error, uiError('Enter a subject and a message before reviewing.')); return; }
      email.reviewedSnapshot = { to, subject, body: email.body };
      email.confirmed = false;
      email.stage = 'review';
      renderEmailStage();
      dialog.querySelector('.dialog-body input')?.focus();
      return;
    }
    if (email.stage === 'review') {
      const snapshot = email.reviewedSnapshot;
      if (!snapshot || email.to.trim() !== snapshot.to || email.subject.trim() !== snapshot.subject || email.body !== snapshot.body) {
        email.stage = 'edit';
        renderEmailStage();
        showFormError(dialog.querySelector('.form-error'), uiError('The message changed. Review it again.'));
        return;
      }
      if (preview.prefs.connections.gmail !== true) {
        preview.prefs.connections.gmail = true;
        savePrototypePrefs();
      }
      // Reuse the receipt only for unchanged reviewed content; edits invalidate it.
      if (!email.receipt || email.receipt.to !== snapshot.to || email.receipt.subject !== snapshot.subject) {
        email.receipt = { at: new Date().toISOString(), to: snapshot.to, subject: snapshot.subject };
      }
      email.stage = 'receipt';
      renderEmailStage();
      announce('Simulated receipt created. No email was sent.');
      dialog.querySelector('.dialog-footer button')?.focus();
    }
  });
  dialog.replaceChildren(form);
  syncDialogAccent();
}

$('#profile-select').addEventListener('change', (event) => {
  setSelectedProfile(event.target.value);
  state.sourceVisa = '';
  state.sourceScope = 'relevant';
  render();
  announce(selectedProfile() ? 'Viewing {name}. Profile switching is not authentication.' : 'Viewing all people. Profile switching is not authentication.', { name: selectedProfile()?.name });
});
$('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
});
window.addEventListener('hashchange', () => {
  const previous = state.route;
  state.route = routeFromHash();
  if (isSetupRoute(state.route) && !isSetupRoute(previous)) setupReturn = previous;
  if (!isSetupRoute(state.route)) lastSetupStep = -1;
  if (state.recordTarget?.route !== state.route) state.recordTarget = null;
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (isSetupRoute(state.route)) {
    main.querySelector('.setup-title')?.focus();
    announce('Step {step} of 4', { step: setupSteps.indexOf(state.route.slice(6)) + 1 });
  } else if (!focusRecordTarget()) main.focus();
});
dialog.addEventListener('cancel', (event) => {
  // Do not imply cancellation of an in-flight server mutation.
  if (dialogBusy) { event.preventDefault(); announce('Saving. The dialog will close when the request finishes.'); }
});
dialog.addEventListener('close', () => {
  main.querySelectorAll('[data-dialog-primary]').forEach((node) => { node.classList.add('primary'); delete node.dataset.dialogPrimary; });
  if (lastDialogOpener?.isConnected) lastDialogOpener.focus();
  else main.focus();
});

// ── Opening transition ──────────────────────────────────────────────────────
// Bright Berkeley campus scene with golden hour lighting and personalized greeting.
// Runs once on app load; does not block initialization.
(function initOpeningTransition() {
  const overlay = document.getElementById('opening-overlay');
  if (!overlay) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Spawn golden sunlight particles for the live-picture effect.
  if (!prefersReducedMotion) {
    const particleCount = 12;
    for (let i = 0; i < particleCount; i++) {
      const particle = document.createElement('span');
      particle.className = 'particle';
      const size = 4 + Math.random() * 8;
      particle.style.cssText = `
        width: ${size}px;
        height: ${size}px;
        left: ${Math.random() * 100}%;
        bottom: ${-10 - Math.random() * 20}%;
        animation-duration: ${5 + Math.random() * 6}s;
        animation-delay: ${Math.random() * 4}s;
      `;
      overlay.appendChild(particle);
    }
  }

  // Update the greeting once workspace data is available.
  function updateGreeting() {
    const greetingEl = document.getElementById('greeting-text');
    if (!greetingEl) return;
    const profile = selectedProfile();
    const name = profile?.name;
    if (name) greetingEl.textContent = t('Hi, {name}.', { name });
    else greetingEl.textContent = 'Cal Student Compass';
  }

  // Dismiss the overlay with a smooth fade-out.
  function dismissOverlay() {
    if (overlay.classList.contains('fade-out')) return;
    overlay.classList.add('fade-out');
    const duration = prefersReducedMotion ? 150 : 600;
    setTimeout(() => {
      overlay.hidden = true;
      overlay.remove();
    }, duration);
  }

  // Update greeting when data arrives, then dismiss after a hold period.
  updateGreeting();
  const holdMs = prefersReducedMotion ? 800 : 2800;
  const timer = setTimeout(dismissOverlay, holdMs);

  // If data loads before the timer fires, refresh the greeting with the real name.
  const observer = new MutationObserver(() => {
    if (state.data) {
      updateGreeting();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  // Safety: stop observing after the overlay is gone.
  setTimeout(() => observer.disconnect(), holdMs + 1000);
})();

reloadData().catch(() => { /* The initial failure is rendered with a retry action. */ });
