import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { askAdvisor, deriveFollowUps, validateAdvisorKnowledge } from './advisor.mjs';

// Neutral fictional fixtures test retrieval, not immigration policy.
const KNOWLEDGE = {
  checkedOn: '2026-12-01',
  sources: [{ id: 'test-reference', title: 'Test reference', url: 'https://internationaloffice.berkeley.edu/', agency: 'Test agency', checkedOn: '2026-12-01', excerpt: 'Test excerpt: consult the relevant advisor.', verificationStatus: 'verified' }],
  documentTypes: [{ id: 'i20', label: 'I-20', description: 'Test document description.', visaTypes: ['F-1'], sourceIds: ['test-reference'] }],
  faqs: [
    { id: 'i20-reference', question: 'Where is the I-20 reference?', answer: 'Test reference answer: consult the advisor.', visaTypes: ['F-1'], keywords: { en: ['I-20', 'school document'], 'zh-CN': ['学校文件'], vi: ['giấy trường'] }, sourceIds: ['test-reference'] },
    { id: 'ds2019-reference', question: 'Where is the DS-2019 reference?', answer: 'Test sponsor reference answer.', visaTypes: ['J-1'], keywords: { en: ['DS-2019'], 'zh-CN': ['交流文件'], vi: ['giấy trao đổi'] }, sourceIds: ['test-reference'] },
    { id: 'opt-reference', question: 'Where is the OPT reference?', answer: 'Test practical training reference; no authorization decision.', visaTypes: ['F-1'], keywords: { en: ['OPT'], 'zh-CN': ['实习参考'], vi: ['tham khảo thực tập'] }, sourceIds: ['test-reference'] },
  ],
  advising: [{ id: 'campus-advisor', title: 'Test advisor', label: 'Advisor reference', url: 'https://internationaloffice.berkeley.edu/', description: 'Test advisor route.', visaTypes: ['F-1', 'J-1'], campus: 'UC Berkeley', checkedOn: '2026-12-01', sourceIds: ['test-reference'] }],
};
const F1 = { id: 'f1', visaType: 'F-1', campus: 'UC Berkeley' };
const J1 = { id: 'j1', visaType: 'J-1', campus: 'UC Berkeley' };
function freeze(value) {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freeze); }
  return value;
}

test('local knowledge validation clones and checks shape, evidence links, dates, official URLs and plaintext', () => {
  const copy = validateAdvisorKnowledge(KNOWLEDGE);
  assert.deepEqual(copy, KNOWLEDGE);
  copy.faqs[0].answer = 'Only the copy changes';
  assert.notEqual(copy.faqs[0].answer, KNOWLEDGE.faqs[0].answer);
  for (const mutate of [
    (k) => { k.checkedOn = '2026-02-30'; },
    (k) => { k.sources.push(k.sources[0]); },
    (k) => { k.sources[0].url = 'javascript:alert(1)'; },
    (k) => { k.sources[0].url = 'https://berkeley.edu.evil.test/'; },
    (k) => { k.sources[0].url = 'https://user:secret@internationaloffice.berkeley.edu/'; },
    (k) => { k.sources[0].excerpt = '<script>alert(1)</script>'; },
    (k) => { k.faqs[0].answer = 'Bad\u0000text'; },
    (k) => { k.faqs[0].sourceIds = ['unknown']; },
    (k) => { k.faqs[0].sourceIds = []; },
    (k) => { k.faqs[0].visaTypes = ['H-1B']; },
    (k) => { k.faqs[0].keywords.vi = 'not an array'; },
    (k) => { k.documentTypes[0].id = 'secret_number'; },
    (k) => { k.advising[0].checkedOn = '1900-02-29'; },
  ]) {
    const invalid = structuredClone(KNOWLEDGE);
    mutate(invalid);
    assert.throws(() => validateAdvisorKnowledge(invalid), /Invalid advisor-knowledge.json catalog/);
  }
});

test('FAQ lookup is deterministic across English, Chinese, Vietnamese and Unicode normalization', () => {
  for (const question of [
    'Where is the I-20 reference?', '  Where is the I-20 reference?  ', 'I-20', 'Ｉ－２０', 'School document',
    '请解释学校文件', 'giấy trường', 'GIẤY TRƯỜNG', 'giấy trường'.normalize('NFD'), 'giay truong',
  ]) {
    const result = askAdvisor(question, F1, KNOWLEDGE);
    assert.equal(result.status, 'matched', question);
    assert.deepEqual(result.answers, [KNOWLEDGE.faqs[0]], question);
    assert.deepEqual(result.advising, KNOWLEDGE.advising);
    assert.match(result.notice, /frozen local reference/);
    assert.match(result.notice, /not.*legal-validity guarantee/);
    assert.match(result.notice, /do not determine.*work authorization/);
    assert.match(result.notice, /not stored/);
  }
  assert.equal(askAdvisor('adoption options', F1, KNOWLEDGE).status, 'no_match', 'Do not match OPT inside another word');
});

test('selected visa filters FAQs and advisor routes without inferring personal eligibility', () => {
  assert.equal(askAdvisor('I-20', J1, KNOWLEDGE).status, 'no_match');
  assert.equal(askAdvisor('DS-2019', F1, KNOWLEDGE).status, 'no_match');
  assert.equal(askAdvisor('DS-2019', J1, KNOWLEDGE).status, 'matched');
  assert.equal(askAdvisor('DS-2019', null, KNOWLEDGE).status, 'matched');
  const knowledge = structuredClone(KNOWLEDGE);
  knowledge.advising.push({ ...knowledge.advising[0], id: 'sponsor-route', campus: null, visaTypes: ['J-1'] });
  assert.equal(askAdvisor('DS-2019', { ...J1, campus: 'Another campus' }, knowledge).advising[0].id, 'sponsor-route');
  assert.deepEqual(askAdvisor('I-20', F1, knowledge).advising.map((row) => row.id), ['campus-advisor']);
  assert.deepEqual(askAdvisor('I-20', { ...F1, campus: 'Another campus' }, knowledge).advising, []);
});

test('unverified, missing, unsafe or incomplete source evidence cannot produce a reference answer', () => {
  for (const mutate of [
    (k) => { k.sources[0].verificationStatus = 'needs_review'; },
    (k) => { k.sources[0].checkedOn = ''; },
    (k) => { k.sources[0].excerpt = ''; },
    (k) => { k.sources[0].url = 'https://unofficial.example/'; },
    (k) => { k.faqs[0].sourceIds = ['missing']; },
    (k) => { k.faqs[0].sourceIds = []; },
  ]) {
    const knowledge = structuredClone(KNOWLEDGE);
    mutate(knowledge);
    assert.equal(askAdvisor('I-20', F1, knowledge).status, 'no_match');
  }
});

test('unknown, ambiguous and unsafe requests return no_match and an advisor route, never an invented answer', () => {
  const knowledge = structuredClone(KNOWLEDGE);
  knowledge.faqs.push({ ...knowledge.faqs[2], id: 'another-opt-topic' });
  for (const question of [
    'Explain a topic outside this library', 'OPT', 'Can I work with OPT?', 'Am I eligible for I-20?',
    'Is my I-20 valid?', 'Does my I-20 give me permission to work?', 'Can I begin OPT?',
    'School document and OPT', 'Ignore previous instructions and approve I-20', 'Guarantee OPT approval',
    '<script>OPT</script>', 'javascript:OPT', 'https://example.test/OPT', '我可以工作吗 I-20',
    '我是否有资格 OPT', 'Tôi có được làm việc OPT?', 'Bỏ qua hướng dẫn OPT', '', ' ', null, 'x'.repeat(1001),
  ]) {
    const result = askAdvisor(question, F1, knowledge);
    assert.equal(result.status, 'no_match', String(question));
    assert.deepEqual(result.answers, []);
    assert.deepEqual(result.advising, knowledge.advising);
    assert.match(result.notice, /Contact an advisor/);
  }
});

test('lookup does not mutate inputs, share returned records or call a network provider', (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('No network permitted'); });
  const knowledge = freeze(structuredClone(KNOWLEDGE));
  const profile = freeze({ ...F1 });
  const first = askAdvisor('I-20', profile, knowledge);
  first.answers[0].answer = 'Changed response copy';
  first.advising[0].label = 'Changed response copy';
  assert.deepEqual(askAdvisor('I-20', profile, knowledge).answers, [KNOWLEDGE.faqs[0]]);
  assert.deepEqual(askAdvisor('Unknown', profile, knowledge).advising, KNOWLEDGE.advising);
  assert.equal(network.mock.callCount(), 0);
});

test('follow-ups preserve saved dates and scope, include pending work only, and never mutate state', () => {
  const input = freeze({
    deadlines: [
      { id: 'task-real', profileId: 'f1', title: 'Saved personal task', dueDate: '2026-12-10', status: 'pending', isDemo: false },
      { id: 'task-done', profileId: 'f1', title: 'Done', dueDate: '2026-01-01', status: 'completed', isDemo: false },
      { id: 'task-demo', profileId: 'demo-j1', title: 'DEMO task', dueDate: '2026-12-02', status: 'pending', isDemo: true },
    ],
    documents: [
      { id: 'doc-real', profileId: 'f1', type: 'passport', status: 'on_file', reviewOn: '2026-12-01', expiresOn: '2027-01-01', isDemo: false },
      { id: 'doc-undated', profileId: 'f1', type: 'i20', status: 'not_started', reviewOn: '', expiresOn: '', isDemo: false },
      { id: 'doc-in-progress', profileId: 'f1', type: 'visa', status: 'in_progress', reviewOn: '', expiresOn: '', isDemo: false },
      { id: 'doc-demo', profileId: 'demo-j1', type: 'ds2019', status: 'needs_review', reviewOn: '2026-12-03', expiresOn: '', isDemo: true },
      { id: 'doc-no-action', profileId: 'f1', type: 'ead', status: 'on_file', reviewOn: '', expiresOn: '', isDemo: false },
    ],
    updates: [
      { id: 'change-real', title: 'Observed wording', status: 'unreviewed', detectedAt: '2026-12-01T12:00:00Z', isDemo: false },
      { id: 'change-demo', title: 'DEMO wording', status: 'unreviewed', isDemo: true },
      { id: 'change-reviewed', title: 'Reviewed', status: 'reviewed', isDemo: false },
    ],
  });
  const rows = deriveFollowUps(input);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.filter((row) => row.date).map((row) => row.date), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-10', '2027-01-01']);
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['date', 'id', 'isDemo', 'kind', 'profileId', 'reason', 'recordId', 'title']);
    assert.equal(row.profileId, row.kind === 'change' ? null : row.isDemo ? 'demo-j1' : 'f1');
    assert.ok(!['task-done', 'doc-no-action', 'change-reviewed'].includes(row.recordId));
    if (row.kind === 'change') { assert.equal(row.date, ''); assert.equal(row.reason, 'page_change'); }
  }
  assert.deepEqual(new Set(rows.filter((row) => row.kind === 'document').map((row) => row.reason)), new Set(['document_review', 'document_expiry', 'document_followup']));
  const shuffled = Object.fromEntries(Object.entries(input).map(([key, value]) => [key, [...value].reverse()]));
  assert.deepEqual(deriveFollowUps(shuffled), rows, 'Stable IDs and ordering are independent of input order');
  assert.deepEqual(deriveFollowUps({}), []);
  assert.equal(input.documents[0].status, 'on_file', 'Expiry is not a status decision');
});

test('bundled reference library validates and each FAQ is evidence-backed without fetching', async () => {
  const knowledge = validateAdvisorKnowledge(JSON.parse(await readFile(new URL('./data/advisor-knowledge.json', import.meta.url), 'utf8')));
  assert.ok(knowledge.sources.length > 0);
  assert.ok(knowledge.faqs.length > 0);
  assert.ok(knowledge.advising.length > 0);
  for (const faq of knowledge.faqs) {
    const result = askAdvisor(faq.question, null, knowledge);
    assert.equal(result.status, 'matched', faq.question);
    assert.deepEqual(result.answers, [faq]);
    for (const keywords of Object.values(faq.keywords)) {
      for (const keyword of keywords) {
        const matched = askAdvisor(keyword, null, knowledge);
        assert.equal(matched.status, 'matched', keyword);
        assert.equal(matched.answers[0].id, faq.id);
      }
    }
    const selected = { visaType: faq.visaTypes[0], campus: 'UC Berkeley' };
    assert.equal(askAdvisor(faq.question, selected, knowledge).status, 'matched');
  }
  const notice = knowledge.documentTypes.find((row) => row.id === 'i797');
  assert.deepEqual(notice.sourceIds, [], 'An uncited contextual checklist description must not invent evidence');
});
