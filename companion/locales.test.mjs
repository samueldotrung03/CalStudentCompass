import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { SUPPORTED_LOCALES, CATALOGS, normalizeLocale, translate } from './public/locales.mjs';

const locales = ['en', 'zh-CN', 'vi', 'ja'];
const tokens = (text) => [...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map((match) => match[1]).sort();

// Expected UI copy is intentional: never discover/translate arbitrary records.
const shellKeys = [
  'An independent, local planning workspace for F-1 and J-1 students and friends. Berkeley-first, with room for your own campus requirements.',
  'Skip to workspace', 'Workspace navigation', 'Cal Student Compass overview',
  'YOUR LOCAL WORKSPACE', 'Main', 'Overview', 'Tasks', 'Documents', 'Advisor', 'Change inbox',
  'Official sources', 'People', 'Settings', 'Local planning, shared care',
  'Independent of UC Berkeley and the University of California.',
  'STUDENT PLANNING', '/ Berkeley-first', 'Viewing', 'All people', 'SAMPLE DATA',
  'Fictional profiles and history are labeled. Sample page changes are not live government changes.',
  'Remove samples', 'Loading your workspace…',
  'Independent planning tool, not legal advice. Confirm with your DSO or J-1 sponsor.',
  'Reminders appear in this app only while your device and service run. Export a calendar to set up external reminders.',
  'JavaScript is required for this local planning workspace. Enable it to load your profiles and tasks.',
];

// Inspect only explicit owned-copy call sites, never all string literals or API
// records. Balanced arguments keep opaque params and nested calls out of the keys.
function firstArgument(source, start) {
  let depth = 0;
  let quote = '';
  for (let index = start; index < source.length; index++) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index++;
      else if (char === quote) quote = '';
    } else if (['\'', '"', '`'].includes(char)) quote = char;
    else if ('([{'.includes(char)) depth++;
    else if (char === ',' && depth === 0 || char === ')' && depth === 0) return source.slice(start, index).trim();
    else if (')]}'.includes(char)) depth--;
  }
  assert.fail('Unterminated known-copy call site');
}
function explicitCopy(argument) {
  return [...argument.matchAll(/'((?:\\u[0-9a-fA-F]{4}|\\.|[^'\\])*)'/g)]
    .filter((match) => !argument.slice(0, match.index).trim() || /[?:]\s*$/.test(argument.slice(0, match.index)))
    .map((match) => {
      // Known copy uses plain single-quoted JS literals; \n/\t/\r appear in the
      // authored email-body templates and must decode to the exact catalog key.
      // \uXXXX escapes represent Unicode characters (e.g. \u2019 is the right single quotation mark).
      assert.ok(!/\\(?!['\\ntru])/.test(match[1]), 'Extend the literal reader for a new escape');
      return match[1]
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\(['\\ntr])/g, (_, char) => ({ n: '\n', t: '\t', r: '\r' })[char] ?? char);
    });
}
function ownedCallKeys(source) {
  return new Set([...source.matchAll(/\b(?:t|nt|uiError|toast|announce)\(/g)]
    .flatMap((match) => explicitCopy(firstArgument(source, match.index + match[0].length))));
}

function assertCovered(key) {
  for (const locale of locales) {
    assert.ok(Object.hasOwn(CATALOGS[locale], key), `${locale}: ${key}`);
    assert.equal(typeof CATALOGS[locale][key], 'string');
    assert.ok(CATALOGS[locale][key].trim(), `${locale} must not contain an empty translation`);
  }
}

test('supported languages use self-language names and immutable configuration', () => {
  assert.deepEqual(SUPPORTED_LOCALES, [
    { code: 'en', label: 'English' },
    { code: 'zh-CN', label: '简体中文' },
    { code: 'vi', label: 'Tiếng Việt' },
    { code: 'ja', label: '日本語' },
  ]);
  assert.ok(Object.isFrozen(SUPPORTED_LOCALES));
  for (const locale of SUPPORTED_LOCALES) assert.ok(Object.isFrozen(locale));
});

test('normalization recognizes supported codes without coercing other inputs or Chinese scripts', () => {
  for (const code of locales) assert.equal(normalizeLocale(code), code);
  assert.equal(normalizeLocale(' zh-cn '), 'zh-CN');
  assert.equal(normalizeLocale('VI'), 'vi');
  assert.equal(normalizeLocale(' EN\n'), 'en');
  assert.equal(normalizeLocale(' JA '), 'ja');
  for (const unknown of [undefined, null, '', 0, true, [], {}, 'fr', 'en-US', 'vi-VN', 'ja-JP', 'zh', 'zh-TW', 'zh-Hant', '__proto__', 'constructor', '<script>']) {
    assert.equal(normalizeLocale(unknown), 'en');
  }
  assert.equal(normalizeLocale({ toString() { throw new Error('must not coerce locale'); } }), 'en');
});

test('all four catalogs have identical, nonempty English-key and placeholder coverage', () => {
  const keys = Object.keys(CATALOGS.en).sort();
  assert.ok(keys.length > 300, 'the catalog covers the full interface, not just navigation');
  assert.deepEqual(Object.keys(CATALOGS).sort(), [...locales].sort());
  assert.ok(Object.isFrozen(CATALOGS));
  for (const locale of locales) {
    assert.deepEqual(Object.keys(CATALOGS[locale]).sort(), keys);
    assert.equal(Object.getPrototypeOf(CATALOGS[locale]), null);
    assert.ok(Object.isFrozen(CATALOGS[locale]));
    for (const key of keys) {
      assertCovered(key);
      assert.equal(CATALOGS.en[key], key, 'English is the original phrase');
      assert.deepEqual(tokens(CATALOGS[locale][key]), tokens(key), `${locale}: ${key}`);
      assert.ok(!/<\/?[a-z][^>]*>/i.test(CATALOGS[locale][key]), 'catalogs are plain text, not HTML');
      if (locale !== 'en' && key !== 'Federal Register' && key !== '{label} *') {
        assert.notEqual(CATALOGS[locale][key], key, `${locale} requires an actual translation: ${key}`);
      }
    }
  }
});

test('all baseline static shell copy and accessibility labels are included', () => {
  for (const key of shellKeys) assertCovered(key);
  for (const key of [
    'Close dialog', 'Reopen task: {title}', 'Complete task: {title}',
    'Edit task: {title}', 'Delete task: {title}', '{name} profile',
    'Edit profile: {name}', 'Delete profile: {name}',
    'Viewing {name}. Profile switching is not authentication.',
    'Checking official sources with the local monitor.',
    'Saving. The dialog will close when the request finishes.',
    'Monitor connection settings', 'Official source links', 'Page changes',
  ]) assertCovered(key);
});

test('explicit app call sites, ternary branches and current shell navigation have no translation holes', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const index = await readFile(new URL('./public/index.html', import.meta.url), 'utf8');
  const keys = ownedCallKeys(app);
  // Shell copy uses a selector argument; route labels are a bounded owned map.
  for (const match of app.matchAll(/shellText\('[^']*', '([^']*)'\)/g)) keys.add(match[1]);
  const routeMap = app.match(/const routeLabels = \{([^\n]+)\};/);
  assert.ok(routeMap, 'Inspect the current route-label map');
  for (const match of routeMap[1].matchAll(/: '([^']*)'/g)) keys.add(match[1]);
  for (const match of index.matchAll(/class="nav-label">([^<]+)<\/span>/g)) keys.add(match[1]);
  assert.ok(keys.size > 350, 'Inspect all owned call sites, not just the new views');
  const missing = [...keys].filter((key) => !Object.hasOwn(CATALOGS.en, key));
  assert.deepEqual(missing, [], 'All explicit UI copy requires translations');
  for (const key of keys) assertCovered(key);
  for (const key of ['Documents', 'Advisor', 'Review {type} metadata', 'Save document', 'Document saved.', 'Retry lookup', 'Looking up…',
    'Your sample morning digest', 'Sample notification', 'Open sample travel plan', 'Snooze', 'Dismiss',
    'Good morning. Here is a gentle sample summary.', 'Step {step} of 4', 'Finish setup', 'Enable preview', 'Simulate send']) {
    assert.ok(keys.has(key), `The extractor must inspect ${key}`);
  }
});

function appFunction(app, name) {
  const source = app.match(new RegExp(`(?:async )?function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`))?.[0];
  assert.ok(source, `Inspect the current ${name} implementation`);
  return source;
}
function appConst(app, name, closer) {
  const source = app.match(new RegExp(`const ${name} = [\\s\\S]*?\\n${closer};`))?.[0];
  assert.ok(source, `Inspect the current ${name} declaration`);
  return source;
}
const providerNames = ['Qoder CLI', 'Codex CLI', 'Claude CLI', 'Gmail', 'Google Calendar', 'Apple Calendar'];
// VM values carry a foreign realm prototype; compare their plain data only.
const plain = (value) => JSON.parse(JSON.stringify(value));
function fakeNode(type, attrs, children = []) {
  const node = { type, attrs, children: [children].flat(Infinity), listeners: {} };
  node.addEventListener = (event, fn) => { node.listeners[event] = fn; };
  node.append = (...items) => { node.children.push(...items.flat(Infinity)); };
  node.prepend = (...items) => { node.children.unshift(...items.flat(Infinity)); };
  node.replaceChildren = (...items) => { node.children = items.flat(Infinity); };
  node.reportValidity = () => true;
  node.focus = () => {};
  return node;
}
function providerSandbox(locale, overrides = {}) {
  const toasts = [];
  const dialogs = [];
  const checks = [];
  const sandbox = {
    t: (key, params) => translate(locale, key, params),
    el: fakeNode,
    panel: (title, description, content, action) => ({ title, description, content, action }),
    tag: (text, style) => ({ text, style }),
    button: (text, action, variant, attrs) => ({ text, action, variant, attrs }),
    notice: (text, style) => ({ text, style }),
    checkField: (labelText, checked) => {
      const input = { checked, required: false, listeners: {}, addEventListener(event, fn) { this.listeners[event] = fn; } };
      checks.push({ labelText, input });
      return { wrapper: { labelText }, input };
    },
    toast: (...args) => toasts.push(args),
    render: () => {},
    main: { focus: () => {} },
    savePrototypePrefs: () => true,
    openFormDialog: (...args) => dialogs.push(args),
    preview: { prefs: { version: 1, completed: false, notificationLanguage: 'en', morningTime: '08:00', notifications: false, connections: {}, model: 'qwen4-max' }, storageError: false },
    ...overrides,
  };
  // The preview contract is fully offline: any real integration access throws.
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'navigator', 'window', 'localStorage', 'Notification']) {
    Object.defineProperty(sandbox, name, { get() { throw new Error(`Unexpected integration: ${name}`); } });
  }
  return { sandbox, toasts, dialogs, checks };
}

test('account connections panel lists all six providers with literal names and truthful offline states', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const icons = await readFile(new URL('./public/provider-icons.mjs', import.meta.url), 'utf8');
  assert.match(app, /^import \{ PROVIDER_ICONS \} from '\/provider-icons\.mjs';/m, 'app.js imports PROVIDER_ICONS statically');
  const source = [
    icons.replace(/^export /gm, ''),
    appConst(app, 'previewProviders', '\\]'), appFunction(app, 'providerIcon'), appFunction(app, 'connectionRow'), appFunction(app, 'connectionsAbout'), appFunction(app, 'accountConnectionsPanel'),
  ].join('\n');
  for (const key of ['Account connections', 'Optional previews of the tools you already use.',
    'Preview enabled', 'Not connected', 'Disconnect', 'Connect', 'Disconnect {provider}', 'Connect {provider}',
    'About these connections',
    'Simulated preview only. No account is accessed, no credentials are requested, and nothing is installed or executed.']) assertCovered(key);
  for (const locale of locales) {
    const { sandbox } = providerSandbox(locale);
    const node = runInNewContext(`${source}\naccountConnectionsPanel();`, sandbox, { timeout: 1000 });
    assert.equal(node.title, translate(locale, 'Account connections'));
    const rows = node.content.children[0].children;
    assert.equal(rows.length, 6);
    for (const [index, provider] of providerNames.entries()) {
      const row = rows[index];
      assert.equal(row.attrs.className, 'list-row connection-row');
      assert.equal(row.children[1].children[0].attrs.text, provider, 'literal provider name, never translated');
      assert.ok(!Object.hasOwn(CATALOGS[locale], provider));
      const icon = row.children[0];
      assert.equal(icon.type, 'img');
      assert.equal(icon.attrs.width, 30);
      assert.equal(icon.attrs.height, 30);
      assert.match(icon.attrs.src, /^data:image\/(png|svg\+xml);base64,/, 'authentic asset embedded offline');
      assert.ok(!/https?:/.test(icon.attrs.src), 'no runtime network request');
      assert.equal(icon.attrs.alt, '');
      assert.equal(icon.attrs['aria-hidden'], 'true');
      assert.deepEqual(row.children[1].children[1].children.map((tag) => tag.text), [translate(locale, 'Not connected')]);
      const action = row.children[2].children[0];
      assert.equal(action.text, translate(locale, 'Connect'));
      assert.equal(action.attrs['aria-label'], translate(locale, 'Connect {provider}', { provider }));
    }
    // Enabled rows say Preview enabled, never a real Connected.
    sandbox.preview.prefs.connections.qoder = true;
    const enabled = runInNewContext('connectionRow(previewProviders[0]);', sandbox, { timeout: 1000 });
    assert.deepEqual(enabled.children[1].children[1].children.map((tag) => tag.text), [translate(locale, 'Preview enabled')]);
    assert.equal(enabled.children[2].children[0].text, translate(locale, 'Disconnect'));
    assert.equal(enabled.children[2].children[0].attrs['aria-label'], translate(locale, 'Disconnect {provider}', { provider: 'Qoder CLI' }));
    assert.ok(!enabled.children[1].children[1].children.some((tag) => tag.text === translate(locale, 'Connected')));
  }
});

test('embedded provider icons are the unchanged authentic assets recorded in the plan provenance', async () => {
  const icons = await readFile(new URL('./public/provider-icons.mjs', import.meta.url), 'utf8');
  assert.match(icons, /export const PROVIDER_ICONS = Object\.freeze\(\{/);
  const { sandbox } = providerSandbox('en');
  const images = runInNewContext(`${icons.replace(/^export /gm, '')}\nPROVIDER_ICONS;`, sandbox, { timeout: 1000 });
  const expected = [
    ['qoder', 'data:image/png;base64,', 4990, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ['codex', 'data:image/svg+xml;base64,', 2466, Buffer.from('<svg')],
    ['claude', 'data:image/svg+xml;base64,', 2558, Buffer.from('<svg')],
  ];
  for (const [id, prefix, byteLength, magic] of expected) {
    const src = images[id];
    assert.ok(src.startsWith(prefix), `${id} keeps its recorded format`);
    const bytes = Buffer.from(src.slice(prefix.length), 'base64');
    assert.equal(bytes.length, byteLength, `${id} is embedded unchanged`);
    assert.ok(bytes.subarray(0, magic.length).equals(magic), `${id} magic bytes`);
  }
  assert.deepEqual(Object.keys(images).sort(), ['appleCalendar', 'claude', 'codex', 'gmail', 'googleCalendar', 'qoder']);
});

test('preview consent is explicit and simulated; disconnect clears state; storage failure is disclosed', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const icons = await readFile(new URL('./public/provider-icons.mjs', import.meta.url), 'utf8');
  assert.match(app, /^import \{ PROVIDER_ICONS \} from '\/provider-icons\.mjs';/m);
  const source = [
    icons.replace(/^export /gm, ''),
    appConst(app, 'previewProviders', '\\]'),
    appFunction(app, 'providerIcon'), appFunction(app, 'openConnectionConsent'), appFunction(app, 'disconnectPreview'),
  ].join('\n');
  for (const key of ['Connect {provider}', 'This enables an in-app preview. No account is connected.',
    'I understand this is a simulated preview. No real account is connected, no credentials are entered, and no provider is contacted.',
    'Enable preview', '{provider} preview enabled.',
    '{provider} preview enabled for this session. Preferences could not be saved in this browser.',
    '{provider} preview disconnected.',
    '{provider} preview disconnected for this session. Preferences could not be saved in this browser.']) assertCovered(key);
  for (const locale of locales) {
    let storageOk = true;
    const { sandbox, toasts, dialogs, checks } = providerSandbox(locale, {
      savePrototypePrefs() { sandbox.preview.storageError = !storageOk; return storageOk; },
    });
    const provider = { id: 'qoder', name: providerNames[0] };
    runInNewContext(`${source}\nopenConnectionConsent(previewProviders[0]);`, sandbox, { timeout: 1000 });
    assert.equal(dialogs.length, 1);
    const [title, description, , submitText, onSubmit] = dialogs[0];
    assert.equal(title, translate(locale, 'Connect {provider}', { provider: provider.name }));
    assert.equal(description, translate(locale, 'This enables an in-app preview. No account is connected.'));
    assert.equal(submitText, translate(locale, 'Enable preview'));
    assert.equal(checks.length, 1);
    assert.equal(checks[0].input.required, true, 'consent cannot be bypassed');
    assert.equal(checks[0].input.checked, false, 'consent is never pre-checked');
    assert.equal(sandbox.preview.prefs.connections.qoder, undefined);
    onSubmit();
    assert.equal(sandbox.preview.prefs.connections.qoder, true);
    assert.deepEqual(plain(toasts.at(-1)), ['{provider} preview enabled.', { provider: provider.name }]);
    // Disconnect clears the preview.
    runInNewContext('disconnectPreview(previewProviders[0]);', sandbox, { timeout: 1000 });
    assert.equal(sandbox.preview.prefs.connections.qoder, undefined);
    assert.deepEqual(plain(toasts.at(-1)), ['{provider} preview disconnected.', { provider: provider.name }]);
    // Storage failure keeps the session preview but never claims it was saved.
    storageOk = false;
    runInNewContext('openConnectionConsent(previewProviders[3]);', sandbox, { timeout: 1000 });
    dialogs.at(-1)[4]();
    assert.equal(sandbox.preview.prefs.connections.gmail, true);
    assert.equal(sandbox.preview.storageError, true);
    assert.deepEqual(plain(toasts.at(-1)), ['{provider} preview enabled for this session. Preferences could not be saved in this browser.', { provider: 'Gmail' }]);
    runInNewContext('disconnectPreview(previewProviders[3]);', sandbox, { timeout: 1000 });
    assert.deepEqual(plain(toasts.at(-1)), ['{provider} preview disconnected for this session. Preferences could not be saved in this browser.', { provider: 'Gmail' }]);
  }
});

test('known-copy extraction excludes condition literals, opaque params and arbitrary records', () => {
  const fixture = `
    t(item.status === 'completed' ? 'Reopen task: {title}' : 'Complete task: {title}', { title: 'Arbitrary saved title' });
    toast(item ? 'Document saved.' : 'Document added.');
    t(source.title); t(item.note); knowledgeCopy(answer.answer);
    announce(selectedProfile() ? 'Viewing {name}. Profile switching is not authentication.' : 'Viewing all people. Profile switching is not authentication.', { name: 'Private nickname' });
  `;
  assert.deepEqual([...ownedCallKeys(fixture)], [
    'Reopen task: {title}', 'Complete task: {title}', 'Document saved.', 'Document added.',
    'Viewing {name}. Profile switching is not authentication.', 'Viewing all people. Profile switching is not authentication.',
  ]);
});

test('dynamic document type, status and next-step reason maps cover every supported choice', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const maps = [
    [/function documentLabels\(\) \{\s*return \{([^}]+)\};/, ['I-20', 'DS-2019', 'Passport', 'Visa', 'I-94', 'EAD', 'I-797', 'SEVIS fee receipt', 'Job offer letter', 'CPT authorization']],
    [/function documentStatuses\(\) \{\s*return \{([^}]+)\};/, ['Not started', 'In progress', 'On file', 'Needs review']],
    [/const reasons = \{([\s\S]*?)\n  \};/, ['Confirmed task date', 'Document review', 'Recorded document expiry', 'Document follow-up', 'Page change — legal effect unverified']],
  ];
  for (const [pattern, expected] of maps) {
    const match = app.match(pattern);
    assert.ok(match, 'Inspect the known dynamic-label map');
    const keys = [...ownedCallKeys(match[1])];
    assert.deepEqual(keys, expected);
    for (const key of keys) {
      assertCovered(key);
      for (const locale of ['zh-CN', 'vi', 'ja']) {
        assert.notEqual(translate(locale, key), key);
        assert.match(translate(locale, key), locale === 'zh-CN' ? /\p{Script=Han}/u : locale === 'vi' ? /[À-ỹĐđ]/u : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
      }
    }
  }
  for (const term of ['I-20', 'DS-2019', 'I-94', 'EAD', 'I-797', 'SEVIS']) {
    const key = term === 'SEVIS' ? 'SEVIS fee receipt' : term;
    for (const locale of ['zh-CN', 'vi', 'ja']) assert.ok(translate(locale, key).includes(term));
  }
});

test('both exact backend advisor notices are translated at the frontend allowlisted call site', async () => {
  const backend = await readFile(new URL('./advisor.mjs', import.meta.url), 'utf8');
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const notice = backend.match(/const NOTICE = '([^'\n]+)';/)?.[1];
  const noMatch = backend.match(/notice: `([^`]+)`/)?.[1];
  assert.ok(notice && noMatch?.endsWith('${NOTICE}'), 'Inspect both explicit backend notice variants');
  assert.match(app, /knowledgeCopyNt\(query\.result\.notice\)/);
  for (const key of [notice, noMatch.replace('${NOTICE}', notice)]) {
    assertCovered(key);
    for (const locale of ['zh-CN', 'vi', 'ja']) {
      assert.notEqual(translate(locale, key), key);
      assert.ok(translate(locale, key).includes('DSO'));
      assert.ok(translate(locale, key).includes('J-1'));
    }
  }
});

test('catalog text is well-formed Unicode without replacement, control or bidi override characters', () => {
  for (const locale of locales) {
    for (const [key, value] of Object.entries(CATALOGS[locale])) {
      assert.ok(key.isWellFormed() && value.isWellFormed(), `${locale}: ${key}`);
      // \n is legitimate in authored email-body templates; other controls are not.
      assert.ok(!/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\ufffd\u202a-\u202e\u2066-\u2069]/u.test(value), `${locale}: ${key}`);
    }
  }
});

test('integration messages are covered and preserve opaque message text literally', () => {
  const rows = [
    ['Could not save: {message}', '无法保存：{message}', 'Không thể lưu: {message}'],
    ['Something went wrong: {message}', '出现错误：{message}', 'Đã xảy ra lỗi: {message}'],
    ['Monitor message: {message}', '监测器消息：{message}', 'Thông báo từ trình theo dõi: {message}'],
    ['Viewing all people. Profile switching is not authentication.', '正在查看所有人。切换档案不等于身份验证。', 'Đang xem tất cả mọi người. Chuyển hồ sơ không phải xác thực danh tính.'],
  ];
  const message = 'Nguyễn / 张三 / e\u0301 / 𠀀 / <img src=x onerror=alert(1)> / $& / $$ / {message} / {name}';
  const params = Object.freeze({ message, name: 'MUST NOT EXPAND' });
  for (const row of rows) {
    const key = row[0];
    assertCovered(key);
    for (const [index, locale] of ['en', 'zh-CN', 'vi'].entries()) {
      assert.equal(translate(locale, key), row[index]);
      assert.equal(translate(locale, key, params), row[index].split('{message}').join(message));
    }
    // Exact ja wording belongs to the locale owner; assert the literal-safety
    // invariants here instead of duplicating an in-progress translation.
    const rendered = translate('ja', key, params);
    if (key.includes('{message}')) {
      assert.ok(rendered.includes(message), 'ja preserves the opaque message literally');
      assert.equal(rendered, translate('ja', key).split('{message}').join(message), 'ja substitutes the placeholder once');
      assert.ok(!rendered.includes('MUST NOT EXPAND'));
    } else {
      assert.equal(rendered, translate('ja', key), 'unused params never change ja output');
    }
  }
});

test('every bundled app-authored checklist title, explanation and source note is translated', async () => {
  const templates = JSON.parse(await readFile(new URL('./data/deadline-templates.json', import.meta.url), 'utf8'));
  const sources = JSON.parse(await readFile(new URL('./data/sources.json', import.meta.url), 'utf8'));
  for (const template of templates) {
    assertCovered(template.title);
    assertCovered(template.description);
  }
  for (const source of sources) {
    assertCovered(source.notes);
    assert.ok(!Object.hasOwn(CATALOGS.en, source.url), 'source URLs are not translation keys');
    assert.ok(!Object.hasOwn(CATALOGS.en, source.title), 'official titles remain original');
    assert.ok(!Object.hasOwn(CATALOGS.en, source.id), 'source IDs remain original');
    assert.ok(!Object.hasOwn(CATALOGS.en, source.agency), 'institutional proper names remain original');
    for (const locale of locales) {
      assert.equal(translate(locale, source.title), source.title);
      assert.equal(translate(locale, source.url), source.url);
    }
  }
});

test('curated knowledge copy is translated while official evidence stays exact and untranslated', async () => {
  const knowledge = JSON.parse(await readFile(new URL('./data/advisor-knowledge.json', import.meta.url), 'utf8'));
  const copy = [
    ...knowledge.documentTypes.flatMap(({ label, description }) => [label, description]),
    ...knowledge.faqs.flatMap(({ question, answer }) => [question, answer]),
    ...knowledge.advising.flatMap(({ title, label, description }) => [title, label, description]),
  ];
  for (const key of copy) {
    assertCovered(key);
    assert.equal(translate('en', key), key);
    for (const locale of ['zh-CN', 'vi', 'ja']) {
      const translated = translate(locale, key);
      assert.notEqual(translated, key, `${locale}: ${key}`);
      assert.deepEqual(tokens(translated), tokens(key));
      // Explicit embedded destinations and technical labels must survive display translation.
      for (const url of key.match(/https:\/\/[^\s]+/g) ?? []) assert.ok(translated.includes(url));
      for (const term of key.match(/\b(?:F-1|J-1|DS-2019|I-20|I-94|I-797|I-901|I-983|I-765|EAD|SEVIS|DSO|USCIS|CBP|DHS|BIO|L&S|Zoom|America\/Los_Angeles)\b/g) ?? []) {
        assert.ok(translated.includes(term), `${locale} preserves ${term}: ${key}`);
      }
    }
  }
  for (const source of knowledge.sources) {
    for (const text of [source.id, source.title, source.url, source.agency, source.excerpt]) {
      assert.ok(!Object.hasOwn(CATALOGS.en, text), 'official evidence is not a translation key');
      for (const locale of locales) assert.equal(translate(locale, text), text);
    }
  }
});

test('fixed phrases translate in both requested languages and English stays exact', () => {
  assert.equal(translate('en', 'Settings'), 'Settings');
  assert.equal(translate('zh-CN', 'Settings'), '设置');
  assert.equal(translate('vi', 'Settings'), 'Cài đặt');
  assert.equal(translate('zh-CN', 'Language'), '语言');
  assert.equal(translate('vi', 'Interface language'), 'Ngôn ngữ giao diện');
  assert.equal(translate('zh-cn', 'Due tomorrow'), '明日到期');
  assert.equal(translate('VI', 'All people'), 'Tất cả mọi người');
  assert.equal(translate('unsupported', 'Settings'), 'Settings');
});

test('dynamic due, HTTP, plural, delete and announcement phrases use explicit parameters', () => {
  assert.equal(translate('zh-CN', 'In {count} days', { count: 3 }), '3 天后');
  assert.equal(translate('vi', 'In {count} days', { count: 3 }), 'Sau 3 ngày');
  assert.equal(translate('en', 'The local service returned HTTP {status}.', { status: 503 }), 'The local service returned HTTP 503.');
  assert.equal(translate('zh-CN', 'Request failed (HTTP {status}).', { status: 403 }), '请求失败（HTTP 403）。');
  assert.equal(translate('vi', 'Request failed (HTTP {status}).', { status: 500 }), 'Yêu cầu thất bại (HTTP 500).');
  for (const [singular, plural] of [
    ['{count} task in this view', '{count} tasks in this view'],
    ['{count} change', '{count} changes'],
    ['{count} source', '{count} sources'],
  ]) {
    for (const locale of locales) {
      assertCovered(singular);
      assertCovered(plural);
      for (const count of [0, 1, 2, 100]) {
        const result = translate(locale, count === 1 ? singular : plural, { count });
        assert.ok(result.includes(String(count)));
        assert.ok(!result.includes('{count}'));
      }
    }
  }
  assert.equal(translate('zh-CN', 'Remove \u201c{title}\u201d from {name}\u2019s checklist?', { title: 'OPT / 自定义', name: 'Thảo' }), '从Thảo的清单中移除\u201cOPT / 自定义\u201d？');
  assert.equal(translate('vi', 'Remove {name} and their {count} associated tasks? Other profiles are not removed.', { name: '小林', count: 0 }), 'Xóa 小林 và 0 công việc liên quan? Các hồ sơ khác không bị xóa.');
  assert.equal(translate('en', 'Viewing {name}. Profile switching is not authentication.', { name: 'Nguyễn' }), 'Viewing Nguyễn. Profile switching is not authentication.');
});

test('placeholder text is literal, Unicode-preserving, single-pass, and never interpreted as HTML', () => {
  const value = 'Nguyễn Thảo / 张三 / e\u0301 / <img src=x onerror=alert(1)> / $& / $$ / $` / $\' / {name} / 𠀀';
  for (const locale of locales) {
    const result = translate(locale, 'Edit task: {title}', { title: value, name: 'SHOULD NOT REPLACE' });
    assert.ok(result.endsWith(value));
    assert.ok(result.includes('<img src=x onerror=alert(1)>'), 'returned only as literal text; caller uses textContent');
    assert.ok(!result.includes('SHOULD NOT REPLACE'));
  }
  const params = Object.freeze({ title: '{name}', name: 'not expanded' });
  assert.equal(translate('en', 'Edit task: {title}', params), 'Edit task: {name}');
  assert.deepEqual(params, { title: '{name}', name: 'not expanded' });
});

test('missing parameters remain visible; only own defined values are substituted', () => {
  assert.equal(translate('en', 'In {count} days'), 'In {count} days');
  assert.equal(translate('en', 'In {count} days', null), 'In {count} days');
  assert.equal(translate('en', 'In {count} days', { count: undefined }), 'In {count} days');
  assert.equal(translate('en', 'In {count} days', Object.create({ count: 10 })), 'In {count} days');
  assert.equal(translate('en', 'In {count} days', { count: 0 }), 'In 0 days');
  assert.equal(translate('en', 'In {count} days', { count: false }), 'In false days');
  assert.equal(translate('en', 'In {count} days', { count: null }), 'In null days');
  assert.equal(translate('en', 'Edit task: {title}', { title: '' }), 'Edit task: ');
  assert.equal(translate('en', 'Remove \u201c{title}\u201d from {name}\u2019s checklist?', { title: 'T' }), 'Remove \u201cT\u201d from {name}\u2019s checklist?');
});

test('unknown phrases fall back untouched, including prototype keys and already-rendered dynamic text', () => {
  for (const locale of [...locales, '__proto__', undefined]) {
    for (const phrase of [
      'A future UI phrase', 'Unknown {name}', 'constructor', '__proto__', 'toString',
      'In 27 days', 'Request failed (HTTP 418).',
      'Trần / 中文 — personal note {name} <b>literal</b>',
      'UC Berkeley', 'F-1', 'J-1', 'STEM OPT',
      'My I-20 review notes: keep {name} / Nguyễn e\u0301 / <b>literal</b>',
      'Saved EAD title / passport note / arbitrary document status',
      'https://internationaloffice.berkeley.edu/students/employment/at',
      'DEMO: Earlier illustrative page wording.', '',
    ]) assert.equal(translate(locale, phrase, { name: 'MUST NOT CHANGE UNKNOWN TEXT' }), phrase);
  }
  assert.equal(translate('vi', undefined), '');
  assert.equal(translate('zh-CN', null), '');
  assert.equal(translate('vi', 42), '42');
});

test('legal limits, manual dates, sponsor distinctions, privacy and connection caveats have explicit translations', () => {
  for (const key of [
    'Choose the language used in this browser. Your saved profiles, dates, notes, and official source text are not translated.',
    'Your language preference is saved only in this browser on this device, not in your local service or profiles.',
    'Translations cover app-authored interface text only, are not official translations, and are not legal advice. Official source content remains in its original English; confirm meaning and applicability with your DSO or actual J-1 sponsor.',
    'Page change — legal effect unverified. \u201cReviewed\u201d only means you have seen the change; it does not confirm its legal effect, applicability, or authority.',
    'Choose your confirmed date. No date is inferred from this template or your visa type.',
    'J-1 planning follows the sponsor named on your DS-2019. UC Berkeley does not automatically sponsor or approve every J-1 visitor or student.',
    'Profiles and task notes are stored by your local companion service. Profile switching does not authenticate a person or protect their records from others who can open this workspace.',
    'A key is configured. Leave blank to preserve it; the stored key is never sent to this page.',
    'Explicitly remove it when saving. Otherwise, a blank field preserves the key.',
    'Use an http localhost URL, for example http://127.0.0.1:5000. Remote hosts, credentials, query strings, fragments, and subpaths are not allowed.',
    'Requires the local companion and monitor to stay running. This does not enable browser notifications or guarantee delivery.',
    'SAMPLE DATA — fictional history, not evidence of a live government or campus change.',
  ]) {
    assertCovered(key);
    assert.notEqual(translate('zh-CN', key), key);
    assert.notEqual(translate('vi', key), key);
    assert.notEqual(translate('ja', key), key);
  }
});

test('every known template can substitute all parameters without changing their bytes', () => {
  for (const [key] of Object.entries(CATALOGS.en)) {
    const names = tokens(key);
    if (!names.length) continue;
    const params = Object.fromEntries(names.map((name) => [name, `《${name} Nguyễn e\u0301 $& <x>》`]));
    for (const locale of locales) {
      const rendered = translate(locale, key, params);
      for (const value of Object.values(params)) assert.ok(rendered.includes(value), `${locale}: ${key}`);
      assert.equal(tokens(rendered).length, 0, `${locale}: ${key}`);
    }
  }
});

test('module evaluates without DOM, storage, fetch, Node APIs or locale side effects', async () => {
  const source = await readFile(new URL('./public/locales.mjs', import.meta.url), 'utf8');
  // This module has no imports; removing ESM export keywords lets a bare VM
  // execute it with browser/Node integrations replaced by throwing getters.
  const sandbox = {};
  for (const name of ['document', 'window', 'navigator', 'localStorage', 'sessionStorage', 'fetch', 'process', 'require']) {
    Object.defineProperty(sandbox, name, { get() { throw new Error(`Unexpected integration: ${name}`); } });
  }
  const result = runInNewContext(`${source.replace(/^export /gm, '')}\ntranslate('vi', 'Settings');`, sandbox, { timeout: 1000 });
  assert.equal(result, 'Cài đặt');
});

test('prototype preference storage accepts only validated non-sensitive versioned data', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const source = [appConst(app, 'previewProviders', '\\]'),
    appConst(app, 'advisorModels', '\\]\\)'),
    appFunction(app, 'validPrototypePreferences'), appFunction(app, 'cleanPrototypePreferences'), appFunction(app, 'cleanConnections')].join('\n');
  const sandbox = { normalizeLocale, defaultAdvisorModel: 'qwen4-max' };
  runInNewContext(source, sandbox, { timeout: 1000 });
  const base = { version: 1, completed: true, notificationLanguage: 'ja', morningTime: '08:00', notifications: false, connections: { qoder: true }, model: 'qwen4-max' };
  const run = (fn, value) => runInNewContext(`${fn}(${JSON.stringify(value)});`, sandbox, { timeout: 1000 });
  assert.equal(run('validPrototypePreferences', base), true);
  // model is optional: preferences without it are still valid (backward compatible).
  assert.equal(run('validPrototypePreferences', { ...base, model: undefined }), true);
  for (const bad of [
    null, [], { ...base, version: 2 }, { ...base, completed: 'yes' }, { ...base, morningTime: '24:00' },
    { ...base, morningTime: '8:00' }, { ...base, morningTime: '08:60' }, { ...base, notifications: 1 },
    { ...base, connections: { evil: true } }, { ...base, connections: { qoder: 'yes' } }, { ...base, connections: [] },
    { ...base, model: 'unknown-model' }, { ...base, model: 42 },
  ]) assert.equal(run('validPrototypePreferences', bad), false, JSON.stringify(bad));
  const cleaned = run('cleanPrototypePreferences', { ...base, notificationLanguage: ' JA ', question: 'private', profileDraft: { name: 'x' }, travelDates: ['2026-01-01'], email: 'body', credentials: 'k' });
  assert.deepEqual(Object.keys(cleaned).sort(), ['completed', 'connections', 'model', 'morningTime', 'notificationLanguage', 'notifications', 'version']);
  assert.equal(cleaned.notificationLanguage, 'ja');
  assert.equal(cleaned.model, 'qwen4-max');
  // Missing model falls back to the default.
  const cleanedNoModel = run('cleanPrototypePreferences', { ...base, model: undefined });
  assert.equal(cleanedNoModel.model, 'qwen4-max');
  assert.deepEqual(plain(run('cleanConnections', { qoder: true, gmail: false, unknown: true })), { qoder: true });
});

test('preference save failure is disclosed and a later retry can recover', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  let fail = true;
  const stored = [];
  const sandbox = {
    preview: { prefs: { version: 1, completed: false }, storageError: false },
    localStorage: { setItem(key, value) { if (fail) throw new Error('quota'); stored.push([key, value]); } },
    prototypeKey: 'calstudent-compass.prototype.v1',
  };
  runInNewContext(appFunction(app, 'savePrototypePrefs'), sandbox, { timeout: 1000 });
  assert.equal(runInNewContext('savePrototypePrefs();', sandbox, { timeout: 1000 }), false);
  assert.equal(sandbox.preview.storageError, true);
  fail = false;
  assert.equal(runInNewContext('savePrototypePrefs();', sandbox, { timeout: 1000 }), true);
  assert.equal(sandbox.preview.storageError, false);
  assert.deepEqual(JSON.parse(stored[0][1]), { version: 1, completed: false });
});

test('notification copy uses the notification language, independent of the interface language', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const ntSource = app.match(/const nt = [^\n]+/)?.[0];
  assert.ok(ntSource);
  const sandbox = { translate, preview: { prefs: { notificationLanguage: 'ja' } } };
  runInNewContext(ntSource, sandbox, { timeout: 1000 });
  assert.equal(runInNewContext('nt(\'Settings\');', sandbox, { timeout: 1000 }), '設定');
  const rendered = runInNewContext('nt(\'In {count} days\', { count: 3 });', sandbox, { timeout: 1000 });
  assert.ok(rendered.includes('3') && !rendered.includes('{count}'));
  sandbox.preview.prefs.notificationLanguage = 'en';
  assert.equal(runInNewContext('nt(\'Settings\');', sandbox, { timeout: 1000 }), 'Settings');
});

test('setup profile creation records the created id immediately so retry never duplicates', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const toasts = [];
  const formErrors = [];
  let apiCalls = 0;
  let apiOutcome = async () => ({ id: 'created-1' });
  let refreshOutcome = async () => { throw new Error('refresh down'); };
  const setupDraft = { profileId: '', profileSkipped: false, createMode: true, profileDraft: { name: 'Ana', visaType: 'F-1', campus: 'UC Berkeley', customCampus: '', sponsor: '' } };
  const fakeForm = fakeNode('form', {}, []);
  const sandbox = {
    setupBusy: false,
    main: { querySelector: () => fakeForm },
    lockForm: () => {},
    api: async (...args) => { apiCalls += 1; return apiOutcome(...args); },
    reloadData: () => refreshOutcome(),
    render: () => {},
    toast: (...args) => toasts.push(args),
    showFormError: (node, error) => formErrors.push(error.uiMessage ?? String(error)),
    uiError: (message) => Object.assign(new Error(message), { uiMessage: message }),
    preview: { setup: setupDraft },
    $: () => null,
    t: (key, params) => translate('en', key, params),
    el: fakeNode,
    openFormDialog: (title, description, body, submitText, onSubmit) => { onSubmit(); },
  };
  runInNewContext(appFunction(app, 'createSetupProfile'), sandbox, { timeout: 1000 });
  const create = () => runInNewContext('createSetupProfile({ hidden: true, textContent: "" });', sandbox, { timeout: 1000 });
  // Invalid drafts never reach the API.
  setupDraft.profileDraft.name = '  ';
  await create();
  assert.equal(apiCalls, 0);
  assert.deepEqual(formErrors.at(-1), 'Please enter a nickname and campus.');
  setupDraft.profileDraft = { name: 'Kim', visaType: 'J-1', campus: 'UC Berkeley', customCampus: '', sponsor: '' };
  await create();
  assert.equal(apiCalls, 0);
  assert.deepEqual(formErrors.at(-1), 'Enter the sponsor named on the DS-2019.');
  // Success with a failed refresh still records the id; a retry cannot duplicate.
  setupDraft.profileDraft = { name: 'Ana', visaType: 'F-1', campus: 'UC Berkeley', customCampus: '', sponsor: '' };
  await create();
  assert.equal(apiCalls, 1);
  assert.equal(setupDraft.profileId, 'created-1');
  assert.equal(setupDraft.createMode, false);
  assert.equal(setupDraft.profileSkipped, false);
  assert.equal(sandbox.setupBusy, false);
  assert.deepEqual(plain(toasts.at(-1)), ['Profile created. Add your first confirmed date when you\u2019re ready.']);
  // API failure keeps the draft editable and discloses the error.
  setupDraft.createMode = true;
  setupDraft.profileId = '';
  apiOutcome = async () => { throw new Error('service down'); };
  await create();
  assert.equal(apiCalls, 2);
  assert.equal(setupDraft.profileId, '');
  assert.equal(sandbox.setupBusy, false);
  assert.ok(formErrors.at(-1).includes('service down'));
});

// Regression guard (defect fixed 2026-12-07): only exact canonical Berkeley
// sponsor names qualify; negated/external substring matches must never pass.
test('only explicit Berkeley sponsors qualify for BIO travel guidance and recipient suggestion', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const source = appFunction(app, 'berkeleyAffiliated');
  const cases = [
    [{ campus: 'UC Berkeley', visaType: 'F-1', sponsor: '' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'UC Berkeley' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'University of California, Berkeley' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'University of California Berkeley' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'University of California, Berkeley.' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'Berkeley International Office' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: '  uc   BERKELEY  ' }, true],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'Not Berkeley' }, false],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'Berkeley College' }, false],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'non-Berkeley sponsor' }, false],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'External sponsor near Berkeley' }, false],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: 'Berkeley International Office Partnership' }, false],
    [{ campus: 'UC Berkeley', visaType: 'J-1', sponsor: '' }, false],
    [{ campus: 'UC Davis', visaType: 'F-1', sponsor: 'UC Berkeley' }, false],
    [null, false],
  ];
  for (const [profile, expected] of cases) {
    assert.equal(runInNewContext(`${source}\nberkeleyAffiliated(${JSON.stringify(profile)});`, {}, { timeout: 1000 }), expected, JSON.stringify(profile));
  }
});

// Regression guard (defect fixed 2026-12-07): the typed advisor question is
// person-scoped and must clear when the selected person/profile context changes.
test('switching people clears the advisor question draft along with answers and errors', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const sandbox = {
    advisorSequence: 0,
    state: { advisor: { question: 'My I-20 expires soon — private details', submitted: 'old', result: { answers: [] }, error: new Error('old'), busy: true } },
  };
  runInNewContext(`${appFunction(app, 'resetAdvisorContext')}\nresetAdvisorContext();`, sandbox, { timeout: 1000 });
  assert.equal(sandbox.advisorSequence, 1);
  assert.equal(sandbox.state.advisor.submitted, '');
  assert.equal(sandbox.state.advisor.result, null);
  assert.equal(sandbox.state.advisor.error, null);
  assert.equal(sandbox.state.advisor.busy, false);
  assert.equal(sandbox.state.advisor.question, '', 'a question typed for one person must not carry to another');
});

test('same-person reselection and ordinary rerender retain the typed advisor question', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const sandbox = {
    advisorSequence: 0,
    personClears: 0,
    state: { selected: 'p1', recordTarget: { id: 7 }, advisor: { question: 'Keep my typed question', submitted: '', result: null, error: null, busy: false } },
    clearPreviewPersonState() { sandbox.personClears += 1; },
  };
  runInNewContext([appFunction(app, 'resetAdvisorContext'), appFunction(app, 'setSelectedProfile')].join('\n'), sandbox, { timeout: 1000 });
  runInNewContext("setSelectedProfile('p1');", sandbox, { timeout: 1000 });
  assert.equal(sandbox.state.advisor.question, 'Keep my typed question', 'unchanged context must not clear the draft');
  assert.equal(sandbox.advisorSequence, 0);
  assert.equal(sandbox.personClears, 0);
  runInNewContext("setSelectedProfile('p2');", sandbox, { timeout: 1000 });
  assert.equal(sandbox.state.advisor.question, '');
  assert.equal(sandbox.personClears, 1);
  assert.equal(sandbox.state.recordTarget, null);
});

function setupSandbox() {
  const sandbox = {
    state: { selected: 'p1' },
    preview: {
      prefs: { version: 1, completed: false, notificationLanguage: 'en', morningTime: '08:00', notifications: false, connections: { qoder: true }, model: 'qwen4-max' },
      setup: { initialized: false, profileId: '', profileSkipped: false, createMode: false, profileDraft: { name: '', visaType: 'F-1', campus: 'UC Berkeley', customCampus: '', sponsor: '' }, connectionDraft: {}, consent: false, notificationLanguage: 'en', morningTime: '08:00', notifications: false },
    },
    render: () => {}, toast: () => {},
    savePrototypePrefs: () => true,
    profileFor: (id) => (id === 'p1' ? { id: 'p1' } : null),
    setSelectedProfile: (id) => { sandbox.state.selected = id; },
    cleanConnections: (value) => Object.fromEntries(Object.entries(value ?? {}).filter(([, enabled]) => enabled === true)),
    go: () => {},
    setupReturn: 'overview',
    lastSetupStep: 0,
    t: (key, params) => translate('en', key, params),
    window: {},
    Notification: { permission: 'default' },
  };
  return sandbox;
}

// Regression guard (defect fixed 2026-12-07): finishing setup retires the
// drafts, so reopening from Settings starts seeded from CURRENT saved
// preferences and the selected existing person, never stale step/drafts.
test('reopening setup after completion restores current preferences and the selected person', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const sandbox = setupSandbox();
  runInNewContext([appFunction(app, 'ensureSetupDrafts'), appFunction(app, 'finishSetup')].join('\n'), sandbox, { timeout: 1000 });
  runInNewContext('ensureSetupDrafts();', sandbox, { timeout: 1000 });
  assert.equal(sandbox.preview.setup.notificationLanguage, 'en', 'first launch copies current preferences');
  assert.equal(sandbox.preview.setup.profileId, 'p1', 'seeded from the selected existing person, never a new profile');
  // Stale choices accumulate, then the user finishes setup.
  sandbox.preview.setup.createMode = true;
  sandbox.preview.setup.profileDraft.name = 'Stale draft';
  runInNewContext('finishSetup();', sandbox, { timeout: 1000 });
  assert.equal(sandbox.preview.prefs.completed, true);
  assert.equal(sandbox.preview.setup.initialized, false, 'finishing retires the transient setup state');
  // The user then changes Settings directly: new language/time and a disconnect.
  sandbox.preview.prefs.notificationLanguage = 'ja';
  sandbox.preview.prefs.morningTime = '07:30';
  sandbox.preview.prefs.notifications = true;
  sandbox.preview.prefs.connections = {};
  runInNewContext('ensureSetupDrafts();', sandbox, { timeout: 1000 });
  assert.equal(sandbox.preview.setup.notificationLanguage, 'ja');
  assert.equal(sandbox.preview.setup.morningTime, '07:30');
  assert.equal(sandbox.preview.setup.notifications, true);
  assert.deepEqual(plain(sandbox.preview.setup.connectionDraft), {}, 'a disconnected preview must not be silently re-enabled');
  assert.equal(sandbox.preview.setup.consent, false);
  assert.equal(sandbox.preview.setup.profileId, 'p1');
  assert.equal(sandbox.preview.setup.createMode, false);
  assert.equal(sandbox.preview.setup.profileDraft.name, '', 'stale creation drafts must not return');
});

test('leaving setup without finishing preserves in-memory drafts until finish or reload', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const sandbox = setupSandbox();
  runInNewContext([appFunction(app, 'ensureSetupDrafts'), appFunction(app, 'leaveSetup')].join('\n'), sandbox, { timeout: 1000 });
  runInNewContext('ensureSetupDrafts();', sandbox, { timeout: 1000 });
  const setup = sandbox.preview.setup;
  setup.profileDraft.name = 'Unfinished nickname';
  setup.connectionDraft = { gmail: true };
  setup.consent = true;
  setup.notificationLanguage = 'vi';
  // leaveSetup (Back/Skip/hash navigation) does not clear the drafts.
  runInNewContext('leaveSetup();', sandbox, { timeout: 1000 });
  assert.equal(setup.initialized, true);
  assert.equal(setup.profileDraft.name, 'Unfinished nickname');
  assert.deepEqual(plain(setup.connectionDraft), { gmail: true });
  assert.equal(setup.consent, true);
  assert.equal(setup.notificationLanguage, 'vi');
  // Re-entering setup: ensureSetupDrafts sees initialized=true and does not reseed.
  runInNewContext('ensureSetupDrafts();', sandbox, { timeout: 1000 });
  assert.equal(setup.profileDraft.name, 'Unfinished nickname', 'drafts persist across setup entries');
  assert.deepEqual(plain(setup.connectionDraft), { gmail: true });
  assert.equal(setup.notificationLanguage, 'vi');
});

function emailSandbox() {
  const fields = [];
  const checks = [];
  const formErrors = [];
  const announcements = [];
  const sandbox = {
    dialogBusy: false,
    preview: { prefs: { connections: {} }, email: null },
    t: (key, params) => translate('en', key, params),
    el: fakeNode,
    button: (text, action, variant, attrs) => ({ text, action, variant, attrs }),
    tag: (text, style) => ({ text, style }),
    notice: (text, style) => ({ text, style }),
    infoList: (pairs) => ({ pairs }),
    timeLabel: (value) => String(value),
    externalLink: (text, url) => ({ text, url }),
    profileFor: () => null,
    berkeleyAffiliated: () => false,
    officialContactUrl: 'https://internationaloffice.berkeley.edu/about/contact-us',
    formError: () => fakeNode('div', { className: 'form-error', hidden: true }),
    showFormError: (node, error) => formErrors.push(error.uiMessage ?? String(error)),
    uiError: (message) => Object.assign(new Error(message), { uiMessage: message }),
    announce: (...args) => announcements.push(args),
    syncDialogAccent: () => {},
    savePrototypePrefs: () => true,
    dialog: { open: true, form: null, replaceChildren(node) { this.form = node; }, querySelector: () => null, showModal() {}, close() {} },
    field: (labelText, type, opts = {}) => {
      const input = { value: opts.value ?? '', required: Boolean(opts.required), listeners: {}, addEventListener(event, fn) { this.listeners[event] = fn; } };
      fields.push({ labelText, input });
      return { wrapper: { labelText }, input, label: {} };
    },
    checkField: (labelText, checked) => {
      const input = { checked, required: false, listeners: {}, addEventListener(event, fn) { this.listeners[event] = fn; } };
      checks.push({ labelText, input });
      return { wrapper: { labelText }, input };
    },
  };
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'navigator', 'window', 'localStorage', 'Notification']) {
    Object.defineProperty(sandbox, name, { get() { throw new Error(`Unexpected integration: ${name}`); } });
  }
  return { sandbox, fields, checks, formErrors, announcements };
}
const submitEmail = (sandbox) => sandbox.dialog.form.listeners.submit({ preventDefault() {} });
const fireInput = (input) => input.listeners.input?.();
const findField = (fields, label) => fields.find((entry) => entry.labelText === label).input;
const findCheck = (checks, label) => checks.find((entry) => entry.labelText === label).input;

test('email draft validates fields, requires exact review plus consent, and invalidates review on edits', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const { sandbox, fields, checks, formErrors } = emailSandbox();
  runInNewContext(appFunction(app, 'renderEmailStage'), sandbox, { timeout: 1000 });
  sandbox.preview.email = { profileId: '', to: 'not-an-email', subject: 'Subject', body: 'Body', stage: 'edit', confirmed: false, consent: false, reviewedSnapshot: null, receipt: null };
  runInNewContext('renderEmailStage();', sandbox, { timeout: 1000 });
  submitEmail(sandbox);
  assert.deepEqual(formErrors.at(-1), 'Enter a valid recipient email address.');
  assert.equal(sandbox.preview.email.stage, 'edit');
  findField(fields, 'Recipient').value = 'office@example.edu';
  fireInput(findField(fields, 'Recipient'));
  findField(fields, 'Subject').value = '  ';
  fireInput(findField(fields, 'Subject'));
  submitEmail(sandbox);
  assert.deepEqual(formErrors.at(-1), 'Enter a subject and a message before reviewing.');
  findField(fields, 'Subject').value = 'Travel question';
  fireInput(findField(fields, 'Subject'));
  submitEmail(sandbox);
  assert.equal(sandbox.preview.email.stage, 'review');
  assert.deepEqual(plain(sandbox.preview.email.reviewedSnapshot), { to: 'office@example.edu', subject: 'Travel question', body: 'Body' });
  const confirm = findCheck(checks, 'I have reviewed this exact message and confirm it.');
  const consent = findCheck(checks, 'Enable the Gmail preview (simulated). I understand no email is sent and no Gmail account is accessed.');
  assert.equal(confirm.required, true);
  assert.equal(consent.required, true);
  // Required-field validity blocks the submit before any receipt is created.
  sandbox.dialog.form.reportValidity = () => false;
  submitEmail(sandbox);
  assert.equal(sandbox.preview.email.stage, 'review');
  assert.equal(sandbox.preview.email.receipt, null);
  sandbox.dialog.form.reportValidity = () => true;
  // An edit behind the review invalidates the snapshot and returns to edit.
  sandbox.preview.email.body = 'Changed body';
  submitEmail(sandbox);
  assert.equal(sandbox.preview.email.stage, 'edit');
  assert.deepEqual(formErrors.at(-1), 'The message changed. Review it again.');
  assert.equal(sandbox.preview.email.receipt, null);
});

// Regression guard (defect fixed 2026-12-07): edits invalidate the receipt as
// well as snapshot/confirmation; a later simulation receipts the exact latest
// reviewed message, while unchanged content and repeated submits stay idempotent.
test('a re-reviewed edited message receipts the exact latest snapshot, never an older receipt', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const { sandbox, fields, checks } = emailSandbox();
  runInNewContext(appFunction(app, 'renderEmailStage'), sandbox, { timeout: 1000 });
  sandbox.preview.email = { profileId: '', to: 'first@example.edu', subject: 'First subject', body: 'Body one', stage: 'edit', confirmed: false, consent: false, reviewedSnapshot: null, receipt: null };
  const reviewAndSend = () => {
    runInNewContext('renderEmailStage();', sandbox, { timeout: 1000 });
    submitEmail(sandbox); // edit -> review
    assert.equal(sandbox.preview.email.stage, 'review');
    const confirm = findCheck(checks, 'I have reviewed this exact message and confirm it.');
    confirm.checked = true;
    confirm.listeners.change();
    const consent = checks.find((entry) => entry.labelText.startsWith('Enable the Gmail preview'));
    if (consent) { consent.input.checked = true; consent.input.listeners.change(); }
    submitEmail(sandbox); // review -> receipt
    assert.equal(sandbox.preview.email.stage, 'receipt');
  };
  reviewAndSend();
  assert.equal(sandbox.preview.email.receipt.to, 'first@example.edu');
  assert.equal(sandbox.preview.email.receipt.subject, 'First subject');
  // Reopen the same draft, edit recipient and subject, review and send again.
  sandbox.preview.email.stage = 'edit';
  sandbox.preview.email.confirmed = false;
  runInNewContext('renderEmailStage();', sandbox, { timeout: 1000 });
  const to = findField(fields, 'Recipient');
  to.value = 'second@example.edu';
  fireInput(to);
  const subject = findField(fields, 'Subject');
  subject.value = 'Second subject';
  fireInput(subject);
  assert.equal(sandbox.preview.email.reviewedSnapshot, null, 'edits invalidate the prior review');
  assert.equal(sandbox.preview.email.receipt, null, 'edits invalidate the prior receipt');
  reviewAndSend();
  assert.equal(sandbox.preview.email.receipt.to, 'second@example.edu', 'receipt must match the message actually reviewed');
  assert.equal(sandbox.preview.email.receipt.subject, 'Second subject');
  // Repeated submit at the receipt stage never creates a new receipt.
  const receiptB = sandbox.preview.email.receipt;
  submitEmail(sandbox);
  assert.equal(sandbox.preview.email.stage, 'receipt');
  assert.equal(sandbox.preview.email.receipt, receiptB, 'repeated submit must not duplicate the receipt');
  // Re-reviewing unchanged content reuses the same receipt (no new timestamp).
  sandbox.preview.email.stage = 'edit';
  sandbox.preview.email.confirmed = false;
  reviewAndSend();
  assert.equal(sandbox.preview.email.receipt, receiptB, 'unchanged reviewed content keeps its receipt');
});

test('returning to edit from review resets the confirmation', async () => {
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const { sandbox, checks } = emailSandbox();
  runInNewContext(appFunction(app, 'renderEmailStage'), sandbox, { timeout: 1000 });
  sandbox.preview.email = { profileId: '', to: 'office@example.edu', subject: 'Subject', body: 'Body', stage: 'edit', confirmed: false, consent: false, reviewedSnapshot: null, receipt: null };
  runInNewContext('renderEmailStage();', sandbox, { timeout: 1000 });
  submitEmail(sandbox);
  assert.equal(sandbox.preview.email.stage, 'review');
  const confirm = findCheck(checks, 'I have reviewed this exact message and confirm it.');
  confirm.checked = true;
  confirm.listeners.change();
  assert.equal(sandbox.preview.email.confirmed, true);
  const footer = sandbox.dialog.form.children.at(-1);
  const back = footer.children.find((child) => child && child.text === 'Back to edit');
  assert.ok(back, 'review offers Back to edit');
  back.action();
  assert.equal(sandbox.preview.email.stage, 'edit');
  assert.equal(sandbox.preview.email.confirmed, false, 'returning to edit must reset the confirmation');
});
