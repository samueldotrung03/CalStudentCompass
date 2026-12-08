'use strict';

const { app, BrowserWindow, utilityProcess, shell, dialog, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { isSafeExternalUrl, isServiceUrl } = require('./url-policy.cjs');

const SMOKE = process.env.CAL_DESKTOP_SMOKE === '1';
const SMOKE_OUT = process.env.CAL_DESKTOP_SMOKE_OUT || '';
const SMOKE_PHASE = process.env.CAL_DESKTOP_SMOKE_PHASE === '2' ? 2 : 1;
const SMOKE_PROFILE_NAME = 'Smoke Persistence Check';
const START_TIMEOUT_MS = 30_000;
const SHUTDOWN_TIMEOUT_MS = 8_000;

// Dedicated disposable override keeps test runs away from real user data.
const DATA_OVERRIDE = process.env.CAL_DESKTOP_DATA_DIR ? path.resolve(process.env.CAL_DESKTOP_DATA_DIR) : null;
if (DATA_OVERRIDE) app.setPath('userData', path.join(DATA_OVERRIDE, 'userdata'));

let service = null;
let serviceOrigin = null;
let mainWindow = null;
let quitting = false;
let closedResolve = null;

const dataDir = () => DATA_OVERRIDE ? path.join(DATA_OVERRIDE, 'service') : path.join(app.getPath('userData'), 'service');
const serviceEntry = () => app.isPackaged
  ? path.join(process.resourcesPath, 'server.mjs')
  : path.join(__dirname, '..', 'server.mjs');

function writeSmokeResult(result) {
  if (!SMOKE || !SMOKE_OUT) return;
  try {
    fs.mkdirSync(SMOKE_OUT, { recursive: true });
    fs.writeFileSync(path.join(SMOKE_OUT, `result-phase${SMOKE_PHASE}.json`), JSON.stringify(result, null, 2));
  } catch { /* harness reports the missing file */ }
}

function fatal(message) {
  quitting = true;
  writeSmokeResult({ ok: false, phase: SMOKE_PHASE, error: message });
  if (service) { try { service.kill(); } catch { /* already gone */ } }
  if (!SMOKE) dialog.showErrorBox('Cal Student Compass', message);
  app.exit(1);
}

function resolveClosed() { if (closedResolve) { closedResolve(); closedResolve = null; } }

function startService() {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(path.join(__dirname, 'service.cjs'), [], {
      env: { ...process.env, CAL_SERVICE_ENTRY: serviceEntry(), CAL_SERVICE_DATA_DIR: dataDir() },
      stdio: 'inherit',
    });
    service = child;
    let stderrTail = '';
    child.stderr?.on('data', (chunk) => {
      stderrTail = (stderrTail + chunk).slice(-2000);
      if (SMOKE) console.error(`[service stderr] ${String(chunk).trim()}`);
    });
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      reject(new Error('The local service did not start in time.'));
    }, START_TIMEOUT_MS);
    child.on('message', (message) => {
      if (SMOKE) console.error(`[desktop] service message: ${JSON.stringify(message)}`);
      if (message?.type === 'ready' && typeof message.origin === 'string' && /^http:\/\/127\.0\.0\.1:\d+$/.test(message.origin)) {
        clearTimeout(timer);
        resolve(message.origin);
      } else if (message?.type === 'error') {
        clearTimeout(timer);
        reject(new Error(message.message || 'The local service failed to start.'));
      } else if (message?.type === 'closed') {
        resolveClosed();
      }
    });
    child.on('exit', (code, signal) => {
      if (SMOKE) console.error(`[desktop] service exit code=${code} signal=${signal} quitting=${quitting} origin=${serviceOrigin}`);
      clearTimeout(timer);
      if (service === child) service = null;
      resolveClosed();
      if (!quitting) {
        reject(new Error(`The local service exited unexpectedly (code ${code}). ${stderrTail}`.trim()));
        if (serviceOrigin) fatal(`The local service stopped unexpectedly (exit code ${code}). The app will close; your saved data is kept on disk. ${stderrTail}`.trim());
      }
    });
  });
}

function stopService() {
  if (!service) return Promise.resolve();
  const child = service;
  const closed = new Promise((resolve) => { closedResolve = resolve; });
  try { child.postMessage({ type: 'shutdown' }); } catch { try { child.kill(); } catch { /* gone */ } }
  const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } }, SHUTDOWN_TIMEOUT_MS);
  return closed.finally(() => clearTimeout(timer));
}

function promptOpenExternal(url) {
  if (!mainWindow) return;
  dialog.showMessageBox(mainWindow, {
    type: 'question',
    title: 'Open external link',
    message: 'Open this link in your system browser?',
    detail: url,
    buttons: ['Cancel', 'Open in browser'],
    defaultId: 0,
    cancelId: 0,
  }).then(({ response }) => {
    if (response === 1) shell.openExternal(url);
  }).catch(() => {});
}

function wireSecurity() {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  app.on('certificate-error', (event, _contents, _url, _error, _cert, callback) => {
    event.preventDefault();
    callback(false);
  });
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!isServiceUrl(url, serviceOrigin)) event.preventDefault();
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
    contents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url) && !isServiceUrl(url, serviceOrigin)) {
        promptOpenExternal(url);
      }
      return { action: 'deny' };
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 860,
    minHeight: 560,
    title: 'Cal Student Compass',
    show: !SMOKE,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
    },
  });
  mainWindow.loadURL(`${serviceOrigin}/`);
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason !== 'clean-exit') fatal('The window renderer stopped unexpectedly. The app will close; your saved data is kept on disk.');
  });
  if (!SMOKE) mainWindow.once('ready-to-show', () => mainWindow?.show());
}

async function waitFor(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

async function runSmoke() {
  const contents = mainWindow.webContents;
  await waitFor(async () => {
    if (contents.isLoadingMainFrame()) return false;
    return (await contents.executeJavaScript('document.querySelector("#main")?.getAttribute("aria-busy") === "false"', false)) === true;
  }, 20_000, 'the workspace to finish its first render');
  if (SMOKE) console.error('[desktop] smoke: first render complete');

  const dom = await contents.executeJavaScript(`(() => ({
    title: document.title,
    origin: location.origin,
    navRoutes: [...document.querySelectorAll('.navigation a[data-route]')].map((a) => a.dataset.route),
    profileOptionLabels: [...(document.querySelector('#profile-select')?.options ?? [])].map((o) => o.textContent),
    mainTextSample: (document.querySelector('#main')?.innerText ?? '').slice(0, 2000),
    globalErrorHidden: document.querySelector('#global-error')?.hidden === true
  }))()`, false);

  if (SMOKE) console.error('[desktop] smoke: dom extracted');
  const rendererIsolated = (await contents.executeJavaScript('typeof process === "undefined" && typeof require === "undefined" && typeof module === "undefined"', false)) === true;
  if (SMOKE) console.error('[desktop] smoke: renderer isolation checked');
  const home = await fetch(`${serviceOrigin}/`);
  const csp = home.headers.get('content-security-policy') || '';
  if (SMOKE) console.error('[desktop] smoke: home fetched');
  const bootstrapData = await (await fetch(`${serviceOrigin}/api/bootstrap`)).json();

  if (SMOKE) console.error('[desktop] smoke: bootstrap fetched');
  const checks = {
    originIsLoopback: dom.origin === serviceOrigin && /^http:\/\/127\.0\.0\.1:\d+$/.test(dom.origin),
    titleCorrect: dom.title.endsWith('Cal Student Compass'),
    navComplete: ['overview', 'tasks', 'documents', 'advisor', 'updates', 'sources', 'profiles', 'settings'].every((route) => dom.navRoutes.includes(route)),
    noGlobalError: dom.globalErrorHidden === true,
    rendererIsolated,
    cspIntact: csp.includes("default-src 'self'") && !csp.includes('unsafe-inline'),
    bootstrapHasCatalogs: Array.isArray(bootstrapData.sources) && bootstrapData.sources.length > 0 && Array.isArray(bootstrapData.templates),
  };

  if (SMOKE) console.error('[desktop] smoke: checks evaluated');
  let createdProfileId = null;
  if (SMOKE_PHASE === 1) {
    const response = await fetch(`${serviceOrigin}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: SMOKE_PROFILE_NAME, visaType: 'F-1', campus: 'UC Berkeley' }),
    });
    if (response.status !== 201) throw new Error(`Smoke profile creation failed with status ${response.status}.`);
    createdProfileId = (await response.json()).id;
    if (SMOKE) console.error('[desktop] smoke: profile posted');
    checks.profileCreated = true;
  } else {
    checks.profilePersisted = bootstrapData.profiles.some((profile) => profile.name === SMOKE_PROFILE_NAME);
    checks.profileVisibleInUI = dom.profileOptionLabels.some((label) => label.includes(SMOKE_PROFILE_NAME));
    if (!checks.profilePersisted || !checks.profileVisibleInUI) throw new Error('Persisted profile missing after restart.');
  }

  if (SMOKE) console.error('[desktop] smoke: capturing page');
  const image = await contents.capturePage();
  if (SMOKE) console.error('[desktop] smoke: page captured');
  fs.mkdirSync(SMOKE_OUT, { recursive: true });
  fs.writeFileSync(path.join(SMOKE_OUT, `smoke-phase${SMOKE_PHASE}.png`), image.toPNG());

  const ok = Object.values(checks).every(Boolean);
  writeSmokeResult({
    ok,
    phase: SMOKE_PHASE,
    packaged: app.isPackaged,
    origin: serviceOrigin,
    dataDir: dataDir(),
    versions: { electron: process.versions.electron, node: process.versions.node, chrome: process.versions.chrome },
    checks,
    configuredWebPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true },
    createdProfileId,
    dom,
  });
  if (SMOKE) console.error(`[desktop] smoke checks: ${JSON.stringify(checks)}`);
  if (!ok) { quitting = true; app.exit(1); }
  app.quit();
}

async function bootstrap() {
  wireSecurity();
  try {
    serviceOrigin = await startService();
  } catch (error) {
    fatal(String(error?.message || error));
    return;
  }
  createWindow();
  if (SMOKE) runSmoke().catch((error) => fatal(String(error?.message || error)));
}

app.on('window-all-closed', () => { app.quit(); });
app.on('activate', () => {
  if (!mainWindow && serviceOrigin && !quitting) createWindow();
});
app.on('before-quit', (event) => {
  if (SMOKE) console.error(`[desktop] before-quit quitting=${quitting} service=${Boolean(service)}`);
  if (quitting || !service) { quitting = true; return; }
  event.preventDefault();
  quitting = true;
  stopService().then(() => app.quit());
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(bootstrap);
}