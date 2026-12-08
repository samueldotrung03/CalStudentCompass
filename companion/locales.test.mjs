import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { SUPPORTED_LOCALES, CATALOGS, normalizeLocale, translate } from './public/locales.mjs';

const locales = ['en', 'zh-CN', 'vi'];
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
  return [...argument.matchAll(/'((?:\\.|[^'\\])*)'/g)]
    .filter((match) => !argument.slice(0, match.index).trim() || /[?:]\s*$/.test(argument.slice(0, match.index)))
    .map((match) => {
      // The known copy uses plain single-quoted JS literals, not computed text.
      assert.ok(!/\\(?!['\\])/.test(match[1]), 'Extend the literal reader for a new escape');
      return match[1].replace(/\\(['\\])/g, '$1');
    });
}
function ownedCallKeys(source) {
  return new Set([...source.matchAll(/\b(?:t|uiError|toast|announce)\(/g)]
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
  ]);
  assert.ok(Object.isFrozen(SUPPORTED_LOCALES));
  for (const locale of SUPPORTED_LOCALES) assert.ok(Object.isFrozen(locale));
});

test('normalization recognizes supported codes without coercing other inputs or Chinese scripts', () => {
  for (const code of locales) assert.equal(normalizeLocale(code), code);
  assert.equal(normalizeLocale(' zh-cn '), 'zh-CN');
  assert.equal(normalizeLocale('VI'), 'vi');
  assert.equal(normalizeLocale(' EN\n'), 'en');
  for (const unknown of [undefined, null, '', 0, true, [], {}, 'fr', 'en-US', 'vi-VN', 'zh', 'zh-TW', 'zh-Hant', '__proto__', 'constructor', '<script>']) {
    assert.equal(normalizeLocale(unknown), 'en');
  }
  assert.equal(normalizeLocale({ toString() { throw new Error('must not coerce locale'); } }), 'en');
});

test('all three catalogs have identical, nonempty English-key and placeholder coverage', () => {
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
  for (const key of ['Documents', 'Advisor', 'Review {type} metadata', 'Save document', 'Document saved.', 'Retry lookup', 'Looking up…']) {
    assert.ok(keys.has(key), `The extractor must inspect ${key}`);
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
    [/function documentLabels\(\) \{\s*return \{([^}]+)\};/, ['I-20', 'DS-2019', 'Passport', 'Visa', 'I-94', 'EAD', 'I-797', 'SEVIS fee receipt']],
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
      for (const locale of ['zh-CN', 'vi']) {
        assert.notEqual(translate(locale, key), key);
        assert.match(translate(locale, key), locale === 'zh-CN' ? /\p{Script=Han}/u : /[À-ỹĐđ]/u);
      }
    }
  }
  for (const term of ['I-20', 'DS-2019', 'I-94', 'EAD', 'I-797', 'SEVIS']) {
    const key = term === 'SEVIS' ? 'SEVIS fee receipt' : term;
    for (const locale of ['zh-CN', 'vi']) assert.ok(translate(locale, key).includes(term));
  }
});

test('both exact backend advisor notices are translated at the frontend allowlisted call site', async () => {
  const backend = await readFile(new URL('./advisor.mjs', import.meta.url), 'utf8');
  const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
  const notice = backend.match(/const NOTICE = '([^'\n]+)';/)?.[1];
  const noMatch = backend.match(/notice: `([^`]+)`/)?.[1];
  assert.ok(notice && noMatch?.endsWith('${NOTICE}'), 'Inspect both explicit backend notice variants');
  assert.match(app, /knowledgeCopy\(query\.result\.notice\)/);
  for (const key of [notice, noMatch.replace('${NOTICE}', notice)]) {
    assertCovered(key);
    for (const locale of ['zh-CN', 'vi']) {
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
      assert.ok(!/[\u0000-\u001f\u007f-\u009f\ufffd\u202a-\u202e\u2066-\u2069]/u.test(value), `${locale}: ${key}`);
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
    for (const [index, locale] of locales.entries()) {
      assert.equal(translate(locale, key), row[index]);
      assert.equal(translate(locale, key, params), row[index].split('{message}').join(message));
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
    for (const locale of ['zh-CN', 'vi']) {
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
  assert.equal(translate('zh-CN', 'Remove “{title}” from {name}’s checklist?', { title: 'OPT / 自定义', name: 'Thảo' }), '从Thảo的清单中移除“OPT / 自定义”？');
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
  assert.equal(translate('en', 'Remove “{title}” from {name}’s checklist?', { title: 'T' }), 'Remove “T” from {name}’s checklist?');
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
    'Page change — legal effect unverified. “Reviewed” only means you have seen the change; it does not confirm its legal effect, applicability, or authority.',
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
