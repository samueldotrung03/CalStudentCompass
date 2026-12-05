const $ = (selector) => document.querySelector(selector);
const main = $('#main');
const dialog = $('#form-dialog');
const routes = new Set(['overview', 'tasks', 'updates', 'sources', 'profiles', 'settings']);
const campuses = ['UC Berkeley', 'UC Davis', 'UC Irvine', 'UCLA', 'UC Merced', 'UC Riverside', 'UC San Diego', 'UC San Francisco', 'UC Santa Barbara', 'UC Santa Cruz'];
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
  taskStatus: 'pending',
  taskQuery: '',
  updateStatus: 'unreviewed',
  sourceVisa: '',
  sourceScope: 'relevant',
  sourceQuery: '',
};
let toastTimer;
let fieldNumber = 0;
let refreshSequence = 0;
let lastDialogOpener = null;
let dialogBusy = false;

// All API and user text is inserted as text nodes, never parsed as markup.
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
    return el('span', { text: `${text} (link unavailable)`, className: 'muted' });
  }
}
function tag(text, style = '') { return el('span', { className: `tag ${style}`, text }); }
function sampleTag(item) { return item?.isDemo ? tag('SAMPLE DATA', 'sample') : null; }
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
function errorMessage(error) { return error instanceof Error ? error.message : String(error); }
function showFormError(node, error) { node.textContent = errorMessage(error); node.hidden = false; node.scrollIntoView({ block: 'nearest' }); }
function announce(text) { $('#announcer').textContent = text; }
function toast(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 5000);
}
function showGlobalError(error) {
  const box = $('#global-error');
  box.replaceChildren(el('span', { text: errorMessage(error) }), button('Retry loading', () => reloadData(), 'small'));
  box.hidden = false;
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
    catch { throw new Error(response.ok ? 'The local service returned an unreadable response.' : `The local service returned HTTP ${response.status}.`); }
    if (!response.ok) throw new Error(typeof result?.error === 'string' ? result.error : `Request failed (HTTP ${response.status}).`);
    return result;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The local service took too long to respond. Check that it is running before trying again.');
    if (error instanceof TypeError) throw new Error('Cannot reach the local service. Keep it running and try again.');
    throw error;
  } finally { clearTimeout(timer); }
}
function validateBootstrap(data) {
  if (!data || !['profiles', 'deadlines', 'sources', 'templates', 'updates'].every((key) => Array.isArray(data[key])) || !data.settings || !data.health || !isDate(data.today)) {
    throw new Error('The local service returned incomplete workspace data. Please check the companion service and retry.');
  }
  return data;
}
async function reloadData() {
  const sequence = ++refreshSequence;
  if (!state.data) { state.loading = true; state.loadError = ''; render(); }
  try {
    const data = validateBootstrap(await api('/api/bootstrap'));
    if (sequence !== refreshSequence) return;
    state.data = data;
    state.loading = false;
    state.loadError = '';
    state.refreshError = '';
    if (!data.profiles.some((profile) => profile.id === state.selected)) state.selected = '';
    $('#global-error').hidden = true;
    render();
  } catch (error) {
    if (sequence !== refreshSequence) return;
    state.loading = false;
    if (state.data) state.refreshError = errorMessage(error);
    else state.loadError = errorMessage(error);
    render();
    throw error;
  }
}
async function mutate(path, method, body = {}, onSaved) {
  await api(path, { method, body });
  onSaved?.();
  try { await reloadData(); }
  catch { showGlobalError(`Your change was saved, but the workspace could not refresh. ${state.refreshError} Reload before making the same change again.`); }
}
function endpoint(collection, id) { return `/api/${collection}/${encodeURIComponent(id)}`; }
function routeFromHash() { const value = location.hash.slice(1); return routes.has(value) ? value : 'overview'; }
function go(route) {
  if (state.route === route) { render(); main.focus(); }
  else location.hash = route;
}
function selectedProfile() { return state.data.profiles.find((profile) => profile.id === state.selected); }
function scopedProfiles() { return state.selected ? state.data.profiles.filter((profile) => profile.id === state.selected) : state.data.profiles; }
function profileFor(id) { return state.data.profiles.find((profile) => profile.id === id); }
function profileName(id) { return profileFor(id)?.name || 'Unknown profile'; }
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
  return date ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', ...options }).format(date) : 'Not set';
}
function timeLabel(value) {
  if (!value) return 'Never';
  if (isDate(value)) return dateLabel(value);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown time' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
function relativeDue(item) {
  if (item.status === 'completed') return 'Completed';
  if (!isDate(item.dueDate)) return 'Date needs review';
  const today = state.data.today;
  if (item.dueDate < today) return 'Overdue';
  if (item.dueDate === today) return 'Due today';
  const days = Math.round((localDate(item.dueDate) - localDate(today)) / 86400000);
  return days === 1 ? 'Due tomorrow' : `In ${days} days`;
}
function sortedDeadlines(items) {
  return [...items].sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed') || String(a.dueDate).localeCompare(String(b.dueDate)) || String(a.title).localeCompare(String(b.title)));
}
function calendarLink() {
  const calendar = link('Export calendar', `/api/calendar.ics${state.selected ? `?profileId=${encodeURIComponent(state.selected)}` : ''}`, 'small');
  calendar.setAttribute('download', 'cal-student-compass.ics');
  return calendar;
}
function campusWarning() {
  const people = scopedProfiles();
  return people.some((profile) => profile.campus !== 'UC Berkeley')
    ? notice('Berkeley campus guidance only; add/confirm your campus requirements. Federal and shared guidance may still apply. Other UC campus-specific guidance is not supported yet.', 'warning') : null;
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
    return !source || sourceRelevant(source);
  }).sort((a, b) => String(b.detectedAt).localeCompare(String(a.detectedAt)));
}
function monitorLabel() {
  return { connected: 'Connected', error: 'Connection error', not_configured: 'Not connected' }[state.data.health.monitorStatus] || 'Not connected';
}

function render() {
  const data = state.data;
  main.setAttribute('aria-busy', String(state.loading));
  document.title = `${({ overview: 'Overview', tasks: 'Tasks', updates: 'Change inbox', sources: 'Official sources', profiles: 'People', settings: 'Settings' })[state.route]} · Cal Student Compass`;
  document.querySelectorAll('[data-route]').forEach((node) => {
    if (node.dataset.route === state.route) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
  const selector = $('#profile-select');
  selector.replaceChildren(el('option', { value: '', text: 'All people' }));
  if (data) for (const profile of data.profiles) selector.append(el('option', { value: profile.id, text: `${profile.name} · ${profile.visaType}${profile.isDemo ? ' · SAMPLE' : ''}` }));
  selector.value = state.selected;
  selector.disabled = !data || !data.profiles.length;
  const hasDemo = data && ['profiles', 'deadlines', 'updates'].some((key) => data[key].some((item) => item.isDemo));
  $('#sample-banner').hidden = !hasDemo;
  $('#clear-demo').disabled = state.demoBusy;
  $('#task-count').textContent = data ? String(scopedDeadlines().filter((item) => item.status === 'pending').length) : '';
  $('#update-count').textContent = data ? String(scopedUpdates().filter((item) => item.status === 'unreviewed').length) : '';
  if (!data && state.loading) {
    main.replaceChildren(el('div', { className: 'loading-state', role: 'status' }, [el('span', { className: 'spinner', 'aria-hidden': 'true' }), 'Loading your workspace…']));
    return;
  }
  if (!data) {
    main.replaceChildren(pageHeader('Your workspace is not available yet', 'Cal Student Compass needs its local companion service to load real records.'), panel('Could not load workspace', '', emptyState('Let’s reconnect', state.loadError || 'No workspace data was returned.', [button('Retry loading', () => reloadData(), 'primary')], '↻')), notice('No data was created. Keep the local companion service running, then retry. The source-monitoring service is separate and can be connected later.'));
    return;
  }
  const renderers = { overview: renderOverview, tasks: renderTasks, updates: renderUpdates, sources: renderSources, profiles: renderProfiles, settings: renderSettings };
  main.replaceChildren();
  if (state.refreshError) main.append(notice(`Could not refresh: ${state.refreshError} Displayed records may be out of date.`, 'error'));
  main.append(renderers[state.route]());
}

function addDeadlineButton() {
  return button('+ Add task', () => state.data.profiles.length ? openDeadlineDialog() : openProfileDialog(), 'primary');
}
function onboarding() {
  return panel('Start with one person', 'No account or personal document numbers needed.', emptyState(
    'A clear place for the next step',
    'Create a local profile, add a date you have confirmed, and keep official sources close. Nothing is seeded automatically.',
    [button('Create a profile', () => openProfileDialog(), 'primary'), button(state.demoBusy ? 'Creating samples…' : 'Try demo', tryDemo, '', { disabled: state.demoBusy })], '↗'
  ));
}
function renderOverview() {
  const root = el('div');
  const pending = sortedDeadlines(scopedDeadlines().filter((item) => item.status === 'pending'));
  const overdue = pending.filter((item) => item.dueDate < state.data.today);
  const unreviewed = scopedUpdates().filter((item) => item.status === 'unreviewed');
  root.append(pageHeader('Overview', 'Your next steps, source health, and page changes in one quiet place.', state.data.profiles.length ? addDeadlineButton() : button('Create a profile', () => openProfileDialog(), 'primary'), dateLabel(state.data.today, { weekday: 'long' })));
  if (!state.data.profiles.length) root.append(onboarding());
  const stats = el('div', { className: 'stats' }, [
    el('a', { className: 'stat', href: '#tasks' }, [el('span', { className: 'stat-label', text: 'Pending tasks' }), el('strong', { className: 'stat-value', text: pending.length }), el('span', { className: `stat-detail ${overdue.length ? 'overdue-text' : ''}`, text: overdue.length ? `${overdue.length} overdue · dates need attention` : 'User-confirmed planning dates' })]),
    el('a', { className: 'stat', href: '#updates' }, [el('span', { className: 'stat-label', text: 'Needs your review' }), el('strong', { className: 'stat-value', text: unreviewed.length }), el('span', { className: 'stat-detail', text: 'Page edits, not legal determinations' })]),
    el('a', { className: 'stat', href: '#settings' }, [el('span', { className: 'stat-label', text: 'Source monitor' }), el('strong', { className: 'stat-value word', text: monitorLabel() }), el('span', { className: 'stat-detail', text: state.data.health.lastSyncAt ? `Last check: ${timeLabel(state.data.health.lastSyncAt)}` : 'No successful source check yet' })]),
  ]);
  if (!state.data.profiles.length) stats.style.marginTop = '24px';
  root.append(stats);
  const tasksContent = pending.length ? el('div', {}, pending.slice(0, 5).map((item) => deadlineRow(item, true))) : emptyState('No pending tasks', state.data.profiles.length ? 'Add a date you have confirmed with the official guidance or your adviser.' : 'Create a profile to start a personal checklist.', [button(state.data.profiles.length ? 'Add a task' : 'Create a profile', () => state.data.profiles.length ? openDeadlineDialog() : openProfileDialog(), 'small')]);
  const taskPanel = panel('Upcoming tasks', 'Overdue first, then the next dates on your list.', tasksContent, link('View all tasks', '#tasks', 'quiet small'));
  const reviewContent = unreviewed.length ? el('div', {}, unreviewed.slice(0, 3).map((item) => compactUpdate(item))) : emptyState('Nothing awaiting review', state.data.health.lastSyncAt ? 'No unreviewed page changes in this view. This does not establish that policy is unchanged.' : 'Connect a local source monitor and check sources. No live page history is available yet.', [link('Open change inbox', '#updates', 'small')], '↳');
  root.append(el('div', { className: 'overview-grid' }, [
    el('div', { className: 'stack' }, [taskPanel, panel('Changes to review', 'Every page edit needs human interpretation.', reviewContent, link('Open inbox', '#updates', 'quiet small'))]),
    el('div', { className: 'stack' }, [monitorPanel(), panel('Keep dates in context', '', el('div', { className: 'panel-body' }, [el('p', { className: 'muted', text: 'A checklist is a planning aid, not an eligibility calculation. Confirm dates with your DSO or the sponsor named on your DS-2019.' }), el('p', { className: 'muted small-text', text: 'In-app reminders only. Export a calendar, then configure reminders in your calendar app.' }), actions(calendarLink(), link('Browse sources', '#sources', 'quiet small'))]))]),
  ]));
  return root;
}
function compactUpdate(item) {
  const source = sourceFor(item.sourceId);
  return el('div', { className: 'list-row' }, el('div', { className: 'row-content' }, [
    el('p', { className: 'update-type', text: 'Page change — legal effect unverified' }),
    el('h3', { className: 'row-title', text: item.title }),
    el('div', { className: 'row-meta' }, [source?.title || 'Source unavailable', timeLabel(item.detectedAt), sampleTag(item)]),
    button('Review page change', () => { state.updateStatus = 'unreviewed'; go('updates'); }, 'quiet small'),
  ]));
}
function monitorPanel() {
  const health = state.data.health;
  const settings = state.data.settings;
  const body = el('div', { className: 'panel-body' });
  body.append(el('div', { className: `status-line ${health.monitorStatus}` }, [el('span', { className: 'status-dot', 'aria-hidden': 'true' }), monitorLabel()]));
  body.append(infoList([['Connector', settings.monitorConfigured ? 'Configured (not proof of connection)' : 'Not configured'], ['Last successful check', timeLabel(health.lastSyncAt)]]));
  if (health.lastSyncError) body.append(el('p', { className: 'monitor-copy overdue-text', text: health.lastSyncError }));
  body.append(el('p', { className: 'monitor-copy', text: health.monitorStatus === 'connected' ? 'A successful check confirms a connection, not the legal meaning or currency of any page.' : 'Run the changedetection.io monitor separately, then connect it in Settings. A disconnected monitor is expected before setup.' }));
  body.append(actions(syncButton(), link('Settings', '#settings', 'quiet small')));
  return panel('Monitoring health', 'A local service, connected on your terms.', body);
}
function syncButton() {
  return button(state.syncing ? 'Checking sources…' : 'Check sources', checkSources, 'small', { disabled: state.syncing, 'data-sync-button': 'true' });
}
async function checkSources() {
  if (state.syncing) return;
  state.syncing = true;
  document.querySelectorAll('[data-sync-button]').forEach((node) => { node.disabled = true; node.textContent = 'Checking sources…'; });
  announce('Checking official sources with the local monitor.');
  let syncError;
  try {
    const result = await api('/api/sync', { method: 'POST', body: {}, timeout: 90000 });
    if (result?.error) throw new Error(String(result.error));
    await reloadData();
    if (state.data.health.monitorStatus !== 'connected') throw new Error(state.data.health.lastSyncError || 'The source check did not establish a connection. See monitoring health in Settings.');
    toast('Source check completed. Review any page changes in your inbox.');
  } catch (error) {
    syncError = error;
    try { await reloadData(); } catch { /* Keep the last known state and its freshness warning. */ }
  } finally {
    state.syncing = false;
    document.querySelectorAll('[data-sync-button]').forEach((node) => { node.disabled = false; node.textContent = 'Check sources'; });
  }
  if (syncError) showGlobalError(`Source check failed: ${errorMessage(syncError)}`);
}

function deadlineRow(item, compact = false) {
  const checkbox = el('input', { type: 'checkbox', className: 'task-check', checked: item.status === 'completed', 'aria-label': `${item.status === 'completed' ? 'Reopen' : 'Complete'} task: ${item.title}`, 'data-task-check': item.id });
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
  const source = sourceFor(item.sourceId);
  const content = el('div', { className: 'row-content' }, [
    el('p', { className: 'row-title', text: item.title }),
    el('div', { className: 'row-meta' }, [profileName(item.profileId), tag(item.kind === 'federal' ? 'Federal' : item.kind === 'school' ? 'School' : 'Personal'), sampleTag(item), !item.isDemo && profileFor(item.profileId)?.isDemo ? tag('SAMPLE PROFILE', 'sample') : null]),
    !compact && item.note ? el('p', { className: 'row-note', text: item.note }) : null,
    !compact && source ? externalLink(`Source: ${source.title} ↗`, source.url, 'source-link') : null,
  ]);
  return el('div', { className: `list-row ${item.status === 'completed' ? 'task-completed' : ''}` }, [
    checkbox, content,
    el('div', { className: `date-block ${item.status !== 'completed' && item.dueDate < state.data.today ? 'overdue' : ''}` }, [el('strong', { text: dateLabel(item.dueDate) }), el('span', { text: relativeDue(item) })]),
    !compact ? el('div', { className: 'row-actions' }, [button('Edit', () => openDeadlineDialog(item), 'quiet small', { 'aria-label': `Edit task: ${item.title}` }), button('Delete', () => deleteDeadline(item), 'quiet small', { 'aria-label': `Delete task: ${item.title}` })]) : null,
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
  const root = el('div', {}, pageHeader('Tasks', 'Dates you confirm. A checklist you control. No automatic legal determination.', addDeadlineButton()));
  if (!state.data.profiles.length) { root.append(onboarding()); return root; }
  const warning = campusWarning();
  if (warning) root.append(warning);
  const statusFilter = selectControl([['pending', 'Pending'], ['overdue', 'Overdue'], ['completed', 'Completed'], ['all', 'All tasks']], state.taskStatus);
  const query = el('input', { type: 'search', placeholder: 'Search titles or notes', value: state.taskQuery });
  const listHost = el('div', { className: 'panel' });
  const count = el('span', { className: 'muted small-text', 'aria-live': 'polite' });
  function updateList() {
    const needle = state.taskQuery.trim().toLocaleLowerCase();
    const rows = sortedDeadlines(scopedDeadlines().filter((item) => {
      const statusMatch = state.taskStatus === 'all' || (state.taskStatus === 'overdue' ? item.status === 'pending' && item.dueDate < state.data.today : item.status === state.taskStatus);
      return statusMatch && `${item.title} ${item.note || ''}`.toLocaleLowerCase().includes(needle);
    }));
    count.textContent = `${rows.length} ${rows.length === 1 ? 'task' : 'tasks'} in this view`;
    listHost.replaceChildren(...(rows.length ? rows.map((item) => deadlineRow(item)) : [emptyState('No tasks in this view', state.taskQuery || state.taskStatus !== 'pending' ? 'Try another filter or add a confirmed date.' : 'Add your first confirmed date, or start with a checklist below.', [button('Add a task', () => openDeadlineDialog(), 'small')])]));
  }
  statusFilter.addEventListener('change', () => { state.taskStatus = statusFilter.value; updateList(); });
  query.addEventListener('input', () => { state.taskQuery = query.value; updateList(); });
  root.append(el('div', { className: 'toolbar' }, [el('div', { className: 'filters' }, [filterField('Status', statusFilter), filterField('Search tasks', query)]), calendarLink()]), count);
  count.style.display = 'block';
  count.style.marginBottom = '12px';
  root.append(listHost);
  updateList();
  root.append(notice('Reminders are visible in this app only while your device and service run. Calendar export is a snapshot; re-export after changes and set reminders in your calendar app.'));
  root.lastChild.style.marginTop = '16px';
  root.append(templatePanel());
  return root;
}
function templatePanel() {
  const profiles = scopedProfiles();
  const templates = state.data.templates.filter((template) => profiles.some((profile) => profile.visaType === template.visaType));
  const content = templates.length ? el('div', {}, templates.map((template) => {
    const source = sourceFor(template.sourceId);
    return el('div', { className: 'list-row' }, [el('div', { className: 'row-content' }, [el('h3', { text: template.title }), el('div', { className: 'row-meta' }, [tag(template.visaType), 'Date confirmation required']), el('p', { className: 'row-description', text: template.description }), source ? externalLink(`Read official guidance ↗`, source.url, 'source-link') : null]), button('Use checklist', () => openDeadlineDialog(null, template), 'small')]);
  })) : emptyState('No checklist templates for this view', 'You can always add a personal task with a date you confirm.');
  return panel('Start from a checklist', 'Templates suggest a task, never a due date. Confirm applicability with your DSO or J-1 sponsor.', content);
}

function renderUpdates() {
  const root = el('div', {}, pageHeader('Change inbox', 'Notice page edits. Read the source. Decide what to ask your adviser.', syncButton()));
  root.append(notice('Page change — legal effect unverified. “Reviewed” only means you have seen the change; it does not confirm its legal effect, applicability, or authority.', 'warning'));
  const warning = campusWarning();
  if (warning) root.append(warning);
  const filter = selectControl([['unreviewed', 'Needs review'], ['reviewed', 'Reviewed by you'], ['all', 'All page changes']], state.updateStatus);
  const list = el('section', { className: 'panel', 'aria-label': 'Page changes' });
  const count = el('span', { className: 'muted small-text', 'aria-live': 'polite' });
  function updateList() {
    const rows = scopedUpdates().filter((item) => state.updateStatus === 'all' || item.status === state.updateStatus);
    count.textContent = `${rows.length} ${rows.length === 1 ? 'change' : 'changes'}`;
    list.replaceChildren(...(rows.length ? rows.map(updateRow) : [emptyState('No page changes in this view', state.data.health.lastSyncAt ? 'Try another review filter. An empty inbox is not confirmation that policy is unchanged.' : 'No live monitoring history yet. Run and connect your local monitor, then check sources.', [link('Set up monitor', '#settings', 'small'), button('Check sources', checkSources, 'quiet small', { disabled: state.syncing, 'data-sync-button': 'true' })], '↳')]));
  }
  filter.addEventListener('change', () => { state.updateStatus = filter.value; updateList(); });
  root.append(el('div', { className: 'toolbar' }, [filterField('Review status', filter), count]), list);
  updateList();
  return root;
}
function updateRow(item) {
  const source = sourceFor(item.sourceId);
  const isReviewed = item.status === 'reviewed';
  const review = button(isReviewed ? 'Mark unread' : 'Mark reviewed', async () => {
    review.disabled = true;
    review.textContent = 'Saving…';
    try {
      await mutate(endpoint('updates', item.id), 'PATCH', { status: isReviewed ? 'unreviewed' : 'reviewed' });
      toast(isReviewed ? 'Marked as needing review.' : 'Marked as seen. Legal effect remains unverified.');
      main.focus();
    } catch (error) { review.disabled = false; review.textContent = isReviewed ? 'Mark unread' : 'Mark reviewed'; throw error; }
  }, 'small');
  const details = el('details', { className: 'update-details' }, [
    el('summary', { text: 'Compare before / after text' }),
    el('p', { className: 'settings-note', text: 'Raw page text, not a legal analysis. Missing text means no snapshot was supplied.' }),
    el('div', { className: 'diff-grid' }, [
      el('div', { className: 'diff-block' }, [el('h3', { text: 'Before' }), el('pre', { text: item.before || 'No earlier text available.', tabindex: '0' })]),
      el('div', { className: 'diff-block' }, [el('h3', { text: 'After' }), el('pre', { text: item.after || 'No later text available.', tabindex: '0' })]),
    ]),
  ]);
  return el('article', { className: 'update-item' }, [
    el('div', { className: 'update-top' }, [el('div', { className: 'row-content' }, [
      el('p', { className: 'update-type', text: 'Page change — legal effect unverified' }),
      el('h2', { className: 'row-title', text: item.title }),
      el('div', { className: 'row-meta' }, [tag(isReviewed ? 'Seen by you' : 'Needs review', isReviewed ? '' : 'warning'), sampleTag(item), `${item.isDemo ? 'Fictional sample' : 'Detected'}: ${timeLabel(item.detectedAt)}`, 'Policy classification: unclassified']),
    ]), review]),
    item.isDemo ? el('p', { className: 'source-notes', text: 'SAMPLE DATA — fictional history, not evidence of a live government or campus change.' }) : null,
    el('p', { className: 'update-summary', text: item.summary || 'No summary provided. Compare the raw page text and read the source.' }),
    source ? externalLink(`Citation: ${source.title} ↗`, source.url, 'source-link') : el('p', { className: 'source-notes', text: 'Citation unavailable. Do not rely on this change without finding the official source.' }),
    details,
  ]);
}

function renderSources() {
  const root = el('div', {}, pageHeader('Official sources', 'Federal and Berkeley-first guidance, with the original source always one click away.', syncButton()));
  root.append(notice('Link verification checks a source link, not whether its policy is current or legally applicable. Read the page and confirm your circumstances with your DSO or J-1 sponsor.'));
  const warning = campusWarning();
  if (warning) root.append(warning);
  if (selectedProfile()?.visaType === 'J-1') root.append(notice('J-1 planning follows the sponsor named on your DS-2019. UC Berkeley does not automatically sponsor or approve every J-1 visitor or student.'));
  const visa = selectControl([['', 'Profile visa / shared'], ['F-1', 'F-1 / shared'], ['J-1', 'J-1 / shared'], ['all', 'All visa types']], state.sourceVisa);
  const scope = selectControl([['relevant', 'Profile campus / shared'], ['all', 'All available campuses']], state.sourceScope);
  const query = el('input', { type: 'search', placeholder: 'Agency, topic, or title', value: state.sourceQuery });
  const list = el('section', { className: 'panel source-list', 'aria-label': 'Official source links' });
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
    count.textContent = `${rows.length} ${rows.length === 1 ? 'source' : 'sources'}`;
    list.replaceChildren(...(rows.length ? rows.map(sourceRow) : [emptyState('No sources match these filters', 'Shared federal and UC system sources are included when applicable. Try all available campuses or clear your search.', [button('Reset filters', () => { state.sourceVisa = ''; state.sourceScope = 'relevant'; state.sourceQuery = ''; render(); }, 'small')], '≡')]));
  }
  visa.addEventListener('change', () => { state.sourceVisa = visa.value; updateList(); });
  scope.addEventListener('change', () => { state.sourceScope = scope.value; updateList(); });
  query.addEventListener('input', () => { state.sourceQuery = query.value; updateList(); });
  root.append(el('div', { className: 'toolbar' }, [el('div', { className: 'filters' }, [filterField('Visa type', visa), filterField('Campus scope', scope), filterField('Search sources', query)]), count]), list);
  updateList();
  return root;
}
function sourceRow(source) {
  const monitoring = source.monitoring;
  const statusText = {
    connected: 'Checked', ok: 'Checked', healthy: 'Checked', active: 'Monitoring', monitored: 'Monitoring',
    error: 'Monitor error', not_configured: 'Not connected', pending: 'Awaiting check', never: 'Not checked',
  }[monitoring?.status] || (monitoring?.status ? String(monitoring.status).replaceAll('_', ' ') : 'Not checked');
  return el('article', { className: 'list-row' }, [
    el('div', { className: 'source-authority', text: source.authority === 'system' ? 'UC system' : source.authority }),
    el('div', { className: 'row-content' }, [
      el('h2', { className: 'row-title' }, externalLink(`${source.title} ↗`, source.url)),
      el('div', { className: 'row-meta' }, [source.agency, source.campus || 'Shared guidance', source.visaTypes?.length ? source.visaTypes.join(' / ') : 'Shared visa guidance', tag(source.kind === 'register' ? 'Federal Register' : source.kind === 'news' ? 'News' : 'Guidance')]),
      el('div', { className: 'row-meta' }, [tag(source.verificationStatus === 'verified' ? 'Link verified' : 'Link needs review', source.verificationStatus === 'verified' ? 'success' : 'warning'), `Link checked: ${source.verifiedAt ? timeLabel(source.verifiedAt) : 'Not recorded'}`]),
      el('div', { className: 'row-meta' }, [tag(statusText, monitoring?.error || monitoring?.status === 'error' ? 'error' : ''), `Monitor last checked: ${timeLabel(monitoring?.lastCheckedAt)}`]),
      monitoring?.error ? el('p', { className: 'source-notes overdue-text', text: monitoring.error }) : null,
      source.notes ? el('p', { className: 'source-notes', text: source.notes }) : null,
      source.topics?.length ? el('p', { className: 'source-notes', text: `Topics: ${source.topics.join(' · ')}` }) : null,
      el('p', { className: 'source-url', text: source.url }),
    ]),
  ]);
}

function infoList(pairs) {
  return el('dl', { className: 'info-list' }, pairs.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { text: value })]));
}
function renderProfiles() {
  const root = el('div', {}, pageHeader('People', 'A separate checklist for each person. Profile switching is not authentication.', button('+ Create profile', () => openProfileDialog(), 'primary')));
  root.append(notice('Profiles are stored by this local service, not a university account. Use a first name or nickname. Do not enter passport, SEVIS, or other personal document identifiers. Anyone with access to this workspace can switch profiles.'));
  if (!state.data.profiles.length) { root.append(onboarding()); return root; }
  const people = scopedProfiles();
  root.append(el('div', { className: 'profile-grid' }, people.map((profile) => {
    const pending = state.data.deadlines.filter((item) => item.profileId === profile.id && item.status === 'pending').length;
    const body = el('div', { className: 'panel-body' }, [
      el('div', { className: 'profile-heading' }, [el('div', { className: 'profile-monogram', text: String(profile.name || '?').slice(0, 1).toLocaleUpperCase(), 'aria-hidden': 'true' }), el('div', { className: 'row-content' }, [el('h2', { text: profile.name }), el('div', { className: 'row-meta' }, [tag(profile.visaType), sampleTag(profile), profile.campus])])]),
      infoList([['Pending tasks', String(pending)], ['Program end', dateLabel(profile.programEndDate)], ...(profile.visaType === 'F-1' ? [['EAD end', dateLabel(profile.eadEndDate)], ['DSO recommendation', dateLabel(profile.dsoRecommendationDate)]] : [['J-1 sponsor', profile.sponsor || 'Not entered — confirm your DS-2019 sponsor']])]),
    ]);
    if (profile.visaType === 'J-1') body.append(el('p', { className: 'settings-note', text: 'Confirm requirements with this person’s DS-2019 sponsor. Berkeley is not automatically the sponsor.' }));
    if (profile.campus !== 'UC Berkeley') body.append(el('p', { className: 'settings-note', text: 'Berkeley campus guidance only; add/confirm your campus requirements.' }));
    return el('article', { className: 'panel', 'aria-label': `${profile.name} profile` }, [body, el('div', { className: 'profile-footer' }, [button('View tasks', () => { state.selected = profile.id; state.taskStatus = 'pending'; go('tasks'); }, 'quiet small'), actions(button('Edit', () => openProfileDialog(profile), 'small', { 'aria-label': `Edit profile: ${profile.name}` }), button('Delete', () => deleteProfile(profile), 'quiet small', { 'aria-label': `Delete profile: ${profile.name}` }))])]);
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
  const cancel = button('Cancel', () => dialog.close());
  const close = button('×', () => dialog.close(), 'quiet dialog-close', { 'aria-label': 'Close dialog' });
  const submit = el('button', { type: 'submit', className: 'button primary', text: submitText });
  form.append(el('div', { className: 'dialog-heading' }, [el('div', {}, [el('h2', { id: 'dialog-title', text: title }), el('p', { text: description })]), close]), el('div', { className: 'dialog-body form-stack' }, [body, error]), el('div', { className: 'dialog-footer' }, [cancel, submit]));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (dialogBusy || !form.reportValidity()) return;
    error.hidden = true;
    // Read form values before disabling; custom submit handlers use element values.
    dialogBusy = true;
    lockForm(form, true);
    submit.textContent = 'Saving…';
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
}
function openProfileDialog(profile = null) {
  const name = field('First name or nickname', 'text', { value: profile?.name, required: true, maxlength: 80, autocomplete: 'off', hint: 'A friendly label, not a legal name or document identifier.' });
  const visa = selectField('Visa type', [['F-1', 'F-1'], ['J-1', 'J-1']], profile?.visaType || 'F-1', 'Set this explicitly; a name never determines immigration status.', true);
  const isCustom = profile?.campus && !campuses.includes(profile.campus);
  const campus = selectField('Campus', [...campuses.map((value) => [value, value]), ['custom', 'Other / custom campus']], isCustom ? 'custom' : profile?.campus || 'UC Berkeley');
  const custom = field('Custom campus', 'text', { value: isCustom ? profile.campus : '', maxlength: 120 });
  const sponsor = field('J-1 sponsor', 'text', { value: profile?.sponsor, maxlength: 160, hint: 'Use the sponsor named on the DS-2019, including an external sponsor. Berkeley does not automatically approve every J-1.' });
  const programEnd = field('Program end date (optional)', 'date', { value: profile?.programEndDate, hint: 'Enter only a date you have confirmed. This does not calculate a filing or departure deadline.' });
  const eadEnd = field('EAD end date (if applicable)', 'date', { value: profile?.eadEndDate });
  const recommendation = field('DSO recommendation date (if applicable)', 'date', { value: profile?.dsoRecommendationDate });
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
  const body = el('div', { className: 'form-stack' }, [name.wrapper, el('div', { className: 'field-grid' }, [visa.wrapper, campus.wrapper]), custom.wrapper, sponsor.wrapper, programEnd.wrapper, f1Dates, notice('No passport or SEVIS details. Profiles stay in this local workspace; switching people does not sign anyone in or out.')]);
  openFormDialog(profile ? 'Edit profile' : 'Create a profile', 'A separate planning space, not a university or immigration account.', body, profile ? 'Save profile' : 'Create profile', async () => {
    const payload = {
      name: name.input.value.trim(), visaType: visa.input.value,
      campus: campus.input.value === 'custom' ? custom.input.value.trim() : campus.input.value,
      sponsor: visa.input.value === 'J-1' ? sponsor.input.value.trim() : '',
      programEndDate: programEnd.input.value || '',
      eadEndDate: visa.input.value === 'F-1' ? eadEnd.input.value || '' : '',
      dsoRecommendationDate: visa.input.value === 'F-1' ? recommendation.input.value || '' : '',
    };
    if (!payload.name || !payload.campus) throw new Error('Please enter a nickname and campus.');
    await mutate(profile ? endpoint('profiles', profile.id) : '/api/profiles', profile ? 'PATCH' : 'POST', payload);
    toast(profile ? 'Profile saved.' : 'Profile created. Add your first confirmed date when you’re ready.');
  });
}
function openDeadlineDialog(item = null, template = null) {
  if (!state.data.profiles.length) { openProfileDialog(); return; }
  const eligible = template ? state.data.profiles.filter((profile) => profile.visaType === template.visaType) : state.data.profiles;
  if (!eligible.length) { toast('Create a profile with the matching visa type before using this checklist.'); return; }
  const initialProfile = item?.profileId || (eligible.some((profile) => profile.id === state.selected) ? state.selected : eligible.length === 1 ? eligible[0].id : '');
  const person = selectField('Person', [['', 'Choose a profile'], ...eligible.map((profile) => [profile.id, `${profile.name} · ${profile.visaType}${profile.isDemo ? ' · SAMPLE DATA' : ''}`])], initialProfile, 'This task belongs to one person.', true);
  const title = field('Task title', 'text', { value: item?.title || template?.title, required: true, maxlength: 200 });
  const date = field('Confirmed due date', 'date', { value: item?.dueDate || '', required: true, hint: 'Choose your confirmed date. No date is inferred from this template or your visa type.' });
  const kind = selectField('Task type', [['personal', 'Personal'], ['school', 'School'], ['federal', 'Federal']], item?.kind || template?.kind || 'personal', 'A category you select, not a determination of legal authority.');
  const note = field('Notes (optional)', 'textarea', { value: item?.note || '', maxlength: 4000, hint: 'Avoid sensitive identifiers. Add the context or question you want to remember.' });
  const source = selectField('Official source (optional)', [['', 'No source selected'], ...state.data.sources.map((record) => [record.id, record.title])], item?.sourceId || template?.sourceId || '');
  const confirmed = checkField('I have confirmed this date and that this task applies to this person.', Boolean(item));
  confirmed.input.required = true;
  date.input.addEventListener('input', () => { confirmed.input.checked = false; });
  person.input.addEventListener('change', () => { confirmed.input.checked = false; });
  const body = el('div', { className: 'form-stack' }, [
    template ? notice(`${template.description} This checklist requires your confirmation; no due date has been generated.`, 'warning') : null,
    item?.isDemo ? notice('SAMPLE DATA — this is a fictional task. Editing it keeps it labeled as sample data.', 'warning') : null,
    person.wrapper, title.wrapper, el('div', { className: 'field-grid' }, [date.wrapper, kind.wrapper]), note.wrapper, source.wrapper, confirmed.wrapper,
    notice('Dates are user-confirmed planning entries, not automatic legal determinations. Confirm with your DSO or J-1 sponsor.'),
  ]);
  openFormDialog(item ? 'Edit task' : template ? 'Add checklist task' : 'Add a task', 'Keep one confirmed next step close at hand.', body, item ? 'Save task' : 'Add task', async () => {
    if (!title.input.value.trim()) throw new Error('Please enter a task title.');
    if (!isDate(date.input.value)) throw new Error('Please enter a valid confirmed due date.');
    await mutate(item ? endpoint('deadlines', item.id) : '/api/deadlines', item ? 'PATCH' : 'POST', {
      profileId: person.input.value, title: title.input.value.trim(), dueDate: date.input.value,
      kind: kind.input.value, note: note.input.value.trim(), sourceId: source.input.value || null,
    });
    toast(item ? 'Task saved.' : 'Task added. Set external reminders in your calendar if needed.');
  });
}
function confirmDelete(title, description, action, submitLabel = 'Delete') {
  openFormDialog(title, 'This action cannot be undone.', el('p', { text: description }), submitLabel, action);
  const submit = dialog.querySelector('[type="submit"]');
  submit.className = 'button danger';
  dialog.querySelector('.dialog-footer button').focus();
}
function deleteDeadline(item) {
  confirmDelete('Delete this task?', `Remove “${item.title}” from ${profileName(item.profileId)}’s checklist?`, async () => {
    await mutate(endpoint('deadlines', item.id), 'DELETE');
    toast('Task deleted.');
  });
}
function deleteProfile(profile) {
  const taskCount = state.data.deadlines.filter((item) => item.profileId === profile.id).length;
  confirmDelete('Delete this profile?', `Remove ${profile.name} and their ${taskCount} associated ${taskCount === 1 ? 'task' : 'tasks'}? Other profiles are not removed.`, async () => {
    await mutate(endpoint('profiles', profile.id), 'DELETE');
    toast('Profile deleted.');
  }, 'Delete profile');
}

function validMonitorUrl(value) {
  if (/[\\\s]/.test(value) || !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && !url.username && !url.password && !url.search && !url.hash && url.pathname === '/';
  } catch { return false; }
}
function renderSettings() {
  const root = el('div', {}, pageHeader('Settings', 'Connect your local monitor. Keep your planning data on your terms.'));
  const settings = state.data.settings;
  const draft = state.settingsDraft;
  const url = field('Local monitor URL', 'url', { value: draft?.monitorUrl ?? (settings.monitorUrl || 'http://127.0.0.1:5000'), required: true, spellcheck: 'false', hint: 'Localhost only: localhost, 127.0.0.1, or [::1]. The changedetection.io service must run separately.' });
  const key = field('Monitor API key', 'password', { value: draft?.apiKey ?? '', autocomplete: 'new-password', hint: settings.apiKeyConfigured ? 'A key is configured. Leave blank to preserve it; the stored key is never sent to this page.' : 'No key configured. Find your API key in the separately running monitor’s settings.' });
  const clearKey = checkField('Clear the stored API key', draft?.clearApiKey ?? false, 'Explicitly remove it when saving. Otherwise, a blank field preserves the key.');
  key.input.disabled = clearKey.input.checked;
  clearKey.input.addEventListener('change', () => {
    key.input.disabled = clearKey.input.checked;
    if (clearKey.input.checked) key.input.value = '';
  });
  const autoSync = checkField('Enable automatic checks by the service', draft?.autoSync ?? Boolean(settings.autoSync), 'Requires the local companion and monitor to stay running. This does not enable browser notifications or guarantee delivery.');
  const interval = field('Check interval (minutes)', 'number', { value: draft?.intervalMinutes ?? settings.intervalMinutes ?? 60, required: true, min: 1, max: 10080, step: 1, hint: 'The service validates the supported interval. Manual checks are always available.' });
  const error = formError();
  const save = el('button', { type: 'submit', className: 'button primary', text: 'Save connection settings' });
  const form = el('form', { className: 'panel-body form-stack', 'aria-label': 'Monitor connection settings' }, [url.wrapper, key.wrapper, clearKey.wrapper, autoSync.wrapper, interval.wrapper, error, actions(save)]);
  const retainDraft = () => {
    // Only the user's current, unsaved input is retained in memory; never a retrieved stored key.
    state.settingsDraft = { monitorUrl: url.input.value, apiKey: key.input.value, clearApiKey: clearKey.input.checked, autoSync: autoSync.input.checked, intervalMinutes: interval.input.value };
  };
  form.addEventListener('input', retainDraft);
  form.addEventListener('change', retainDraft);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    error.hidden = true;
    if (!validMonitorUrl(url.input.value.trim())) {
      showFormError(error, 'Use an http localhost URL, for example http://127.0.0.1:5000. Remote hosts, credentials, query strings, fragments, and subpaths are not allowed.');
      url.input.focus();
      return;
    }
    const payload = { monitorUrl: url.input.value.trim(), apiKey: key.input.value, autoSync: autoSync.input.checked, intervalMinutes: Number(interval.input.value), clearApiKey: clearKey.input.checked };
    lockForm(form, true);
    save.textContent = 'Saving…';
    try {
      await mutate('/api/settings', 'POST', payload, () => {
        state.settingsDraft = null;
        key.input.value = '';
      });
      toast('Settings saved. Use Check sources to test the actual connection.');
    } catch (failure) {
      lockForm(form, false);
      save.textContent = 'Save connection settings';
      showFormError(error, failure);
    }
  });
  const localInfo = panel('Local, not a login', '', el('div', { className: 'panel-body' }, [
    el('p', { className: 'muted', text: 'Profiles and task notes are stored by your local companion service. Profile switching does not authenticate a person or protect their records from others who can open this workspace.' }),
    el('p', { className: 'muted small-text', text: 'Do not store passport numbers, SEVIS IDs, or sensitive documents here. Calendar exports contain task information; share them thoughtfully.' }),
  ]));
  const demoPanel = panel('Explore without starting over', 'Optional, conspicuously fictional examples.', el('div', { className: 'panel-body' }, [
    el('p', { className: 'muted', text: 'Try two fictional F-1 / J-1 profiles and sample page history. No samples are created until you choose to try them. Removing samples leaves real profiles and real entries intact.' }),
    actions(button(state.demoBusy ? 'Working…' : 'Try demo', tryDemo, 'small', { disabled: state.demoBusy }), button('Remove sample data', clearDemo, 'quiet small', { disabled: state.demoBusy || !['profiles', 'deadlines', 'updates'].some((name) => state.data[name].some((item) => item.isDemo)) })),
  ]));
  root.append(notice('Saving a connector is not the same as connecting. Start the separate monitor service, save its local URL and API key, then choose Check sources. No Docker or monitoring service is started by this page.'));
  root.append(el('div', { className: 'settings-grid' }, [el('div', { className: 'stack' }, [panel('Monitor connection', 'Keys stay write-only. A blank key preserves the stored one.', form), demoPanel]), el('div', { className: 'stack' }, [monitorPanel(), localInfo])]));
  return root;
}
async function tryDemo() {
  if (state.demoBusy) return;
  state.demoBusy = true;
  render();
  try { await mutate('/api/demo', 'POST', {}); toast('Fictional sample data added. Every sample remains labeled.'); }
  finally { state.demoBusy = false; render(); }
}
function clearDemo() {
  if (state.demoBusy) return;
  confirmDelete('Remove sample data?', 'Only sample rows will be removed. Real profiles, real tasks, and real updates are kept.', async () => {
    state.demoBusy = true;
    $('#clear-demo').disabled = true;
    try { await mutate('/api/demo/clear', 'POST', {}); toast('Sample rows removed. Your real entries were kept.'); }
    finally { state.demoBusy = false; render(); }
  }, 'Remove samples');
}

$('#profile-select').addEventListener('change', (event) => {
  state.selected = event.target.value;
  state.sourceVisa = '';
  state.sourceScope = 'relevant';
  render();
  announce(`Viewing ${selectedProfile()?.name || 'all people'}. Profile switching is not authentication.`);
});
$('#clear-demo').addEventListener('click', clearDemo);
window.addEventListener('hashchange', () => {
  state.route = routeFromHash();
  render();
  main.focus();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
dialog.addEventListener('cancel', (event) => {
  // Do not imply cancellation of an in-flight server mutation.
  if (dialogBusy) { event.preventDefault(); announce('Saving. The dialog will close when the request finishes.'); }
});
dialog.addEventListener('close', () => {
  if (lastDialogOpener?.isConnected) lastDialogOpener.focus();
  else main.focus();
});
reloadData().catch(() => { /* The initial failure is rendered with a retry action. */ });
