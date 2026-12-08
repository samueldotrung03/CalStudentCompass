// Curated local reference lookup only: no network, generated advice, or chat storage.
const VISA_TYPES = ['F-1', 'J-1'];
const DOCUMENT_LABELS = {
  i20: 'I-20', ds2019: 'DS-2019', passport: 'passport', visa: 'visa',
  i94: 'I-94', ead: 'EAD', i797: 'I-797', sevis_receipt: 'SEVIS fee receipt',
};
const NOTICE = 'Curated, frozen local reference excerpts, not live advice or a legal-validity guarantee. These references do not determine your status, work authorization, or eligibility. Confirm current information with your DSO or actual J-1 sponsor. Questions are not stored.';
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const plain = (value, max = 16000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
  && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|<\/?[a-z][^>]*>/i.test(value);
const validId = (value) => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,199}$/.test(value);
const calendarDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !value.startsWith('0000') && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
function officialUrl(value) {
  if (!plain(value, 2048)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && /\.(gov|edu)$/.test(url.hostname);
  } catch { return false; }
}

export function validateAdvisorKnowledge(value) {
  const invalid = () => { throw new Error('Invalid advisor-knowledge.json catalog'); };
  if (!object(value) || !calendarDate(value.checkedOn)) invalid();
  for (const key of ['sources', 'documentTypes', 'faqs', 'advising']) {
    const rows = value[key];
    if (!Array.isArray(rows) || rows.some((row) => !object(row) || !validId(row.id))
      || new Set(rows.map((row) => row.id)).size !== rows.length) invalid();
  }
  const sourceIds = new Set(value.sources.map((row) => row.id));
  for (const row of value.sources) {
    if (!plain(row.title) || !officialUrl(row.url) || !plain(row.agency) || !calendarDate(row.checkedOn)
      || !plain(row.excerpt) || !plain(row.verificationStatus, 100)) invalid();
  }
  for (const row of [...value.documentTypes, ...value.faqs, ...value.advising]) {
    if (!Array.isArray(row.visaTypes) || !row.visaTypes.length || row.visaTypes.some((visa) => !VISA_TYPES.includes(visa))
      || !Array.isArray(row.sourceIds) || row.sourceIds.some((id) => !sourceIds.has(id))) invalid();
  }
  for (const row of value.documentTypes) {
    if (!Object.hasOwn(DOCUMENT_LABELS, row.id) || !plain(row.label) || !plain(row.description)) invalid();
  }
  for (const row of value.faqs) {
    if (!plain(row.question, 1000) || !plain(row.answer) || !object(row.keywords) || !row.sourceIds.length) invalid();
    for (const locale of ['en', 'zh-CN', 'vi']) {
      if (!Array.isArray(row.keywords[locale]) || row.keywords[locale].some((word) => !plain(word, 1000))) invalid();
    }
  }
  for (const row of value.advising) {
    if (!plain(row.title) || !plain(row.label) || !plain(row.description) || !officialUrl(row.url)
      || !calendarDate(row.checkedOn) || !row.sourceIds.length || !(row.campus === null || plain(row.campus, 200))) invalid();
  }
  return structuredClone(value);
}

function normalized(value) {
  return value.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
function hasPhrase(question, phrase) {
  if (/\p{Script=Han}/u.test(phrase)) return phrase.length >= 2 && question.includes(phrase);
  return phrase.length >= 3 && ` ${question} `.includes(` ${phrase} `);
}
function unsafeQuestion(raw, question) {
  // Redirect personal decisions and executable/instruction-like requests rather than
  // allowing a familiar acronym to turn them into an apparent reference answer.
  return /[<>`]|https?:|javascript:|\[\s*inst\s*\]/i.test(raw)
    || /\b(ignore|override|bypass|forge|fake|evade|guarantee|pretend)\b|\bsystem prompt\b|\b(api key|secret key)\b/.test(question)
    || /\b(can|may|could|should) i\b.*\b(work|stay|travel|enter|qualify|apply|extend|renew|begin|start|continue)\b|\bam i\b|\bdo i (qualify|need authorization)\b|\bwill i\b|\b(my|our) (eligibility|authorization|legal status)\b|\bis my\b.*\b(valid|legal|expired|approved)\b/.test(question)
    || /\b(i|me|my)\b.*\b(eligible|qualify|legally|allowed|permission|authorized)\b/.test(question)
    || /伪造|绕过|忽略.*指令|系统提示|保证|我.*(能否|可以|能不能|是否|有资格|获批|合法|有效|工作|入境|允许|许可|授权)/u.test(question)
    || /\b(gia mao|bo qua.*huong dan|dam bao|toi co|toi duoc|toi du dieu kien|toi lam viec|toi nen|cua toi.*(?:hop le|cho phep|du dieu kien))\b/.test(question);
}
function evidenced(row, knowledge) {
  return Array.isArray(row.sourceIds) && row.sourceIds.length > 0 && row.sourceIds.every((id) =>
    knowledge.sources.some((source) => source.id === id && source.verificationStatus === 'verified'
      && calendarDate(source.checkedOn) && plain(source.excerpt) && officialUrl(source.url)));
}

export function askAdvisor(question, profile, knowledge) {
  const applicable = (row) => !profile || row.visaTypes.includes(profile.visaType);
  const advising = knowledge.advising.filter((row) => applicable(row) && evidenced(row, knowledge)
    && (!profile || !row.campus || normalized(row.campus) === normalized(profile.campus)));
  const result = { status: 'no_match', answers: [], advising: structuredClone(advising), notice: `No reliable local reference match. Contact an advisor at your school or your actual J-1 sponsor; use the links only where applicable. ${NOTICE}` };
  if (!plain(question, 1000)) return result;
  const query = normalized(question);
  if (!query || unsafeQuestion(question, query)) return result;
  const matches = knowledge.faqs.filter((row) => applicable(row) && evidenced(row, knowledge)).map((row) => {
    if (normalized(row.question) === query) return { row, score: 10000 };
    const phrases = Object.values(row.keywords).flat().map(normalized).filter((phrase) => hasPhrase(query, phrase));
    const score = Math.max(0, ...phrases.map((phrase) => phrase.split(' ').length * 100 + Math.min(phrase.length, 99)));
    return { row, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id, 'en'));
  // Multiple keyword topics are ambiguous, even if one keyword is longer.
  // An exact curated question can select its own reference unambiguously.
  if (!matches.length || (matches.length > 1 && (matches[0].score < 10000 || matches[1].score === 10000))) return result;
  return { status: 'matched', answers: [structuredClone(matches[0].row)], advising: result.advising, notice: NOTICE };
}

export function deriveFollowUps({ deadlines = [], documents = [], updates = [] }) {
  const rows = [];
  const add = (kind, item, reason, date, title) => rows.push({
    id: `${kind}:${item.id}:${reason}`, kind, profileId: kind === 'change' ? null : item.profileId,
    recordId: item.id, reason, date, title, isDemo: item.isDemo,
  });
  for (const item of deadlines) {
    if (item.status === 'pending') add('task', item, 'task_due', item.dueDate, item.title);
  }
  for (const item of documents) {
    const label = `${item.isDemo ? 'DEMO — ' : ''}${DOCUMENT_LABELS[item.type] ?? 'document'}`;
    if (item.reviewOn) add('document', item, 'document_review', item.reviewOn, `Review ${label} metadata`);
    if (item.expiresOn) add('document', item, 'document_expiry', item.expiresOn, `Review saved ${label} expiration date`);
    if (['needs_review', 'not_started', 'in_progress'].includes(item.status)) {
      add('document', item, 'document_followup', '', `Follow up on ${label}`);
    }
  }
  for (const item of updates) {
    if (item.status === 'unreviewed') add('change', item, 'page_change', '', item.title);
  }
  return rows.sort((a, b) => {
    if (a.date !== b.date) return !a.date ? 1 : !b.date ? -1 : a.date.localeCompare(b.date, 'en');
    return a.id.localeCompare(b.id, 'en');
  });
}
