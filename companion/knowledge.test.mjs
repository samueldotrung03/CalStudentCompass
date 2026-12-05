import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CATALOGS, translate } from './public/locales.mjs';

const knowledge = JSON.parse(await readFile(new URL('./data/advisor-knowledge.json', import.meta.url), 'utf8'));
const checkedOn = '2026-12-04'; // America/Los_Angeles research date, not a live check.
const locales = ['en', 'zh-CN', 'vi'];
const visas = new Set(['F-1', 'J-1']);
const sourceMap = new Map(knowledge.sources.map((source) => [source.id, source]));
const officialHosts = new Set([
  'studyinthestates.dhs.gov', 'www.uscis.gov', 'www.ice.gov', 'www.cbp.gov',
  'internationaloffice.berkeley.edu', 'lsadvising.berkeley.edu',
]);

// Pin the supplied full-page research evidence, not search snippets or new claims.
const evidence = {
  S01: ['https://studyinthestates.dhs.gov/students/prepare/students-and-the-form-i-20', 'You and your DSO must both sign the Form I-20.'],
  S02: ['https://www.uscis.gov/i-9-central/form-i-9-resources/handbook-for-employers-m-274/70-evidence-of-employment-authorization-for-certain-categories/74-exchange-visitors-and-students/741-exchange-visitors-j-1', 'For J-1 students, the responsible officer prepares additional informal documentation (a letter) that verifies employment authorization.'],
  S04: ['https://www.ice.gov/sevis/travel', 'You can stay in the United States on an expired F-1 visa as long as you maintain your student status.'],
  S05: ['https://www.cbp.gov/travel/international-visitors/i-94', 'Those who need to prove their legal-visitor status—to employers, schools/universities or government agencies—can access their CBP arrival/departure record information online.'],
  S06: ['https://studyinthestates.dhs.gov/students/study/traveling-as-an-f-or-m-student', 'Before you travel abroad, it is important to check in with your DSO.'],
  S08: ['https://www.uscis.gov/i-9-central/form-i-9-resources/handbook-for-employers-m-274/70-evidence-of-employment-authorization-for-certain-categories/74-exchange-visitors-and-students/742-f-1-and-m-1-nonimmigrant-students', 'The DSO must authorize CPT on the student’s Form I-20.'],
  S09: ['https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students', 'You may not begin your pre- or post-completion OPT until after we approve your Form I-765 and you receive your Employment Authorization Document (EAD).'],
  S10: ['https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-extension-for-stem-students-stem-opt', 'As part of the STEM OPT extension, employers must complete the appropriate parts of Form I-983, Training Plan for STEM OPT Students.'],
  S11: ['https://www.ice.gov/sevis/i901', 'This fee is separate from visa fees and school SEVIS administration fees.'],
  B01: ['https://internationaloffice.berkeley.edu/students/student-services', 'Student advising hours are intended for UC Berkeley international students only.'],
  B02: ['https://internationaloffice.berkeley.edu/virtual-student-advising', 'Advising sessions range from average of 5-10 minutes for General Advising and 15-20 minutes for Special Topics.'],
  B03: ['https://internationaloffice.berkeley.edu/students/student-services/in-person-advising', 'with no appointment needed.'],
  B04: ['https://internationaloffice.berkeley.edu/students/employment/at', "the J-1 student's program sponsor (the institution that issues the DS-2019)"],
  B05: ['https://internationaloffice.berkeley.edu/academic-integrity-support', 'Academic advisers are located in your college or department.'],
  B06: ['https://lsadvising.berkeley.edu/appointments-advice', 'Regular 1:1 appointments are prescheduled, 25-minute meetings'],
  B07: ['https://internationaloffice.berkeley.edu/about/contact-us', 'Emergency Questions Only (Deportation/Detention, Arrest, Trouble at U.S. Point of Entry)'],
};

function keysExactly(value, keys) {
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort());
}

function officialUrl(value) {
  const url = new URL(value);
  assert.equal(url.protocol, 'https:');
  assert.ok(officialHosts.has(url.hostname), `Unapproved official host: ${value}`);
  assert.equal(url.username + url.password + url.port + url.search + url.hash, '');
  return url;
}

function visitStrings(value, check) {
  if (typeof value === 'string') check(value);
  else if (Array.isArray(value)) value.forEach((entry) => visitStrings(entry, check));
  else if (value && typeof value === 'object') Object.values(value).forEach((entry) => visitStrings(entry, check));
}

function authoredCopy() {
  return [
    ...knowledge.documentTypes.flatMap(({ label, description }) => [label, description]),
    ...knowledge.faqs.flatMap(({ question, answer }) => [question, answer]),
    ...knowledge.advising.flatMap(({ title, label, description }) => [title, label, description]),
  ];
}

function rowById(collection, id) {
  const row = knowledge[collection].find((entry) => entry.id === id);
  assert.ok(row, `Missing ${collection}/${id}`);
  return row;
}

test('knowledge library has only the agreed structured fields and bounded record counts', () => {
  keysExactly(knowledge, ['checkedOn', 'sources', 'documentTypes', 'faqs', 'advising']);
  assert.equal(knowledge.checkedOn, checkedOn);
  assert.equal(knowledge.sources.length, 16);
  assert.equal(knowledge.documentTypes.length, 8);
  assert.equal(knowledge.faqs.length, 10);
  assert.equal(knowledge.advising.length, 7);
  const shapes = {
    sources: ['id', 'title', 'url', 'agency', 'checkedOn', 'excerpt', 'verificationStatus'],
    documentTypes: ['id', 'label', 'description', 'visaTypes', 'sourceIds'],
    faqs: ['id', 'question', 'answer', 'visaTypes', 'keywords', 'sourceIds'],
    advising: ['id', 'title', 'label', 'url', 'description', 'visaTypes', 'campus', 'checkedOn', 'sourceIds'],
  };
  for (const [collection, shape] of Object.entries(shapes)) {
    assert.ok(Array.isArray(knowledge[collection]));
    for (const row of knowledge[collection]) keysExactly(row, shape);
  }
});

test('all IDs are unique safe strings and citations reference real verified evidence', () => {
  const ids = new Set();
  const cited = new Set();
  for (const collection of ['sources', 'documentTypes', 'faqs', 'advising']) {
    for (const row of knowledge[collection]) {
      assert.match(row.id, /^[A-Za-z][A-Za-z0-9_-]*$/);
      assert.ok(!['constructor', '__proto__', 'prototype'].includes(row.id));
      assert.ok(!ids.has(row.id), `Duplicate ID: ${row.id}`);
      ids.add(row.id);
      if (collection === 'sources') continue;
      assert.ok(Array.isArray(row.visaTypes) && row.visaTypes.length);
      assert.equal(new Set(row.visaTypes).size, row.visaTypes.length);
      for (const visa of row.visaTypes) assert.ok(visas.has(visa));
      assert.ok(Array.isArray(row.sourceIds));
      assert.equal(new Set(row.sourceIds).size, row.sourceIds.length);
      // No verified I-797 excerpt was supplied: do not invent a citation.
      if (row.id === 'i797') assert.deepEqual(row.sourceIds, []);
      else assert.ok(row.sourceIds.length > 0, `Uncited record: ${row.id}`);
      for (const id of row.sourceIds) {
        assert.ok(sourceMap.has(id), `Unknown citation: ${id}`);
        assert.equal(sourceMap.get(id).verificationStatus, 'verified');
        cited.add(id);
      }
    }
  }
  assert.deepEqual([...cited].sort(), [...sourceMap.keys()].sort());
});

test('source evidence is the exact supplied English excerpt and official HTTPS landing page', () => {
  assert.deepEqual([...sourceMap.keys()].sort(), Object.keys(evidence).sort());
  for (const source of knowledge.sources) {
    assert.equal(source.checkedOn, checkedOn);
    assert.ok(['verified', 'needs_review'].includes(source.verificationStatus));
    assert.equal(source.verificationStatus, 'verified', 'Only supplied full-page evidence is included');
    assert.equal(source.url, evidence[source.id][0]);
    assert.equal(source.excerpt, evidence[source.id][1]);
    officialUrl(source.url);
    assert.ok(['DHS/SEVP', 'USCIS/DHS', 'ICE/SEVP/DHS', 'CBP/DHS', 'UC Berkeley International Office', 'UC Berkeley College of Letters & Science'].includes(source.agency));
    for (const value of [source.title, source.url, source.agency, source.excerpt, source.id]) {
      assert.ok(!Object.hasOwn(CATALOGS.en, value), `Official evidence is not a translation key: ${value}`);
      for (const locale of locales) assert.equal(translate(locale, value), value);
    }
  }
  assert.ok(!JSON.stringify(knowledge).includes('travel.state.gov'));
  assert.ok(!JSON.stringify(knowledge).includes('j1visa.state.gov'));
});

test('all knowledge text is nonempty plain text, without active markup or personal identifiers', () => {
  visitStrings(knowledge, (text) => {
    assert.ok(text.trim());
    assert.equal(text, text.trim());
    assert.ok(!/<\/?[a-z][^>]*>/i.test(text), `HTML is not library content: ${text}`);
    assert.ok(!/[\u0000-\u001f\u007f]/u.test(text));
    assert.ok(!/\b(?:javascript:|data:text\/html)/i.test(text));
    assert.ok(!/\b(?:N\d{10}|A\d{8,9}|[A-Z]{1,3}\d{7,})\b/.test(text), 'Do not embed example document identifiers');
  });
  // The schema is a public catalog, never an upload or document-number form.
  const forbiddenKeys = /^(?:uploads?|files?|documentNumber|passportNumber|sevisId|receiptNumber|visaNumber|eadNumber)$/i;
  for (const collection of ['sources', 'documentTypes', 'faqs', 'advising']) {
    for (const row of knowledge[collection]) {
      assert.ok(Object.keys(row).every((key) => !forbiddenKeys.test(key)));
    }
  }
  for (const text of authoredCopy()) {
    assert.ok(!/(?:^|[.!?]\s+)(?:please\s+)?(?:upload|enter|paste|provide|submit|store)\s+(?:your\s+)?(?:passport number|sevis id|document number|document files?|documents?|notices?|card numbers?)\b/i.test(text), 'Never promote sensitive uploads or numbers');
  }
  assert.match(rowById('faqs', 'library_scope').answer, /Do not upload documents or enter passport, SEVIS, or other document numbers/);
});

test('all authored library copy has genuine nonempty Chinese and Vietnamese exact-phrase translations', () => {
  assert.equal(authoredCopy().length, 57);
  for (const text of authoredCopy()) {
    for (const locale of locales) {
      assert.ok(Object.hasOwn(CATALOGS[locale], text), `${locale}: ${text}`);
      const translated = translate(locale, text);
      assert.ok(translated.trim());
      if (locale === 'en') assert.equal(translated, text);
      else {
        assert.notEqual(translated, text);
        assert.match(translated, locale === 'zh-CN' ? /\p{Script=Han}/u : /[À-ỹĐđ]/u);
      }
    }
  }
});

test('document checklist has exactly the agreed types without treating notices as permission', () => {
  assert.deepEqual(knowledge.documentTypes.map(({ id }) => id), ['i20', 'ds2019', 'passport', 'visa', 'i94', 'ead', 'i797', 'sevis_receipt']);
  assert.deepEqual(rowById('documentTypes', 'i20').visaTypes, ['F-1']);
  assert.deepEqual(rowById('documentTypes', 'ds2019').visaTypes, ['J-1']);
  assert.deepEqual(rowById('documentTypes', 'ead').visaTypes, ['F-1']);
  assert.match(rowById('documentTypes', 'i20').description, /does not mean every listed document is required/);
  assert.match(rowById('documentTypes', 'i797').description, /confirm its meaning with your adviser/);
  assert.match(rowById('documentTypes', 'i797').description, /not a substitute for work permission/);
  assert.match(rowById('documentTypes', 'sevis_receipt').description, /payment confirmation is not work permission/);
  assert.match(rowById('documentTypes', 'visa').description, /not a blanket J-1 rule/);
});

test('FAQ keyword sets are explicit multilingual topic phrases, not broad catch-all answers', () => {
  const keywordOwners = new Map();
  for (const faq of knowledge.faqs) {
    keysExactly(faq.keywords, locales);
    assert.match(faq.answer, /DSO|sponsor|adviser/i, 'Each general answer refers personal applicability to an adviser');
    for (const locale of locales) {
      const keywords = faq.keywords[locale];
      assert.ok(Array.isArray(keywords) && keywords.length >= 3);
      assert.equal(new Set(keywords).size, keywords.length);
      for (const keyword of keywords) {
        assert.equal(typeof keyword, 'string');
        assert.ok(keyword.trim().length >= 4);
        assert.ok(!['*', 'visa', 'work', 'status', 'travel', 'help', 'opt', 'cpt', 'ead', 'f-1', 'j-1', '签证', '工作', '身份', 'thị thực', 'làm việc'].includes(keyword.toLowerCase()));
        const key = `${locale}:${keyword.normalize('NFC').toLowerCase()}`;
        assert.ok(!keywordOwners.has(key), `Ambiguous keyword ${key}`);
        keywordOwners.set(key, faq.id);
      }
    }
  }
  // Lookup itself belongs to the server; this fixture must not define a fallback answer.
  assert.ok(!knowledge.faqs.some(({ id }) => /^(?:default|fallback|unknown|catch_all)$/.test(id)));
});

test('answers preserve bounded F-1, J-1, travel, work and source-verification distinctions', () => {
  const scope = rowById('faqs', 'library_scope').answer;
  for (const limit of [/not live monitoring/, /not.*comprehensive legal verification/, /not legal or personal immigration advice/, /America\/Los_Angeles/, /not that your case or current legal effect was reviewed/, /does not determine status, eligibility, work permission, or deadlines/]) assert.match(scope, limit);
  assert.deepEqual(rowById('faqs', 'f1_visa_and_status').visaTypes, ['F-1']);
  assert.match(rowById('faqs', 'f1_visa_and_status').answer, /only while student status is maintained/);
  assert.match(rowById('faqs', 'travel_review').answer, /no universal signature-validity period, passport-validity rule, or travel clearance/);
  assert.match(rowById('faqs', 'opt_pathway').answer, /initial OPT, not a complete account of STEM extension rules/);
  assert.match(rowById('faqs', 'stem_opt_review').answer, /conditional pending-extension rules need individual review/);
  assert.deepEqual(rowById('faqs', 'j1_academic_training').visaTypes, ['J-1']);
  assert.match(rowById('faqs', 'j1_academic_training').answer, /college or university students/);
  assert.match(rowById('faqs', 'j1_academic_training').answer, /not an exhaustive guide/);
  for (const text of authoredCopy()) {
    assert.ok(!/\b(?:within|after|before|for)\s+\d+\s+(?:days|months|years)\b/i.test(text), 'No encoded deadlines or validity offsets');
    assert.ok(!/\b(?:you are eligible|you may (?:start|continue) work|you are authorized|all students must|guaranteed appointment)\b/i.test(text));
  }
  const retrieval = rowById('faqs', 'retrieve_i94').answer.match(/https:\/\/[^\s]+/g);
  assert.deepEqual(retrieval, ['https://i94.cbp.dhs.gov/']);
});

test('advising uses exact cited Berkeley landing pages, with no booking integrations or fixed hours', () => {
  for (const record of knowledge.advising) {
    assert.equal(record.campus, 'UC Berkeley');
    assert.equal(record.checkedOn, checkedOn);
    const url = officialUrl(record.url);
    assert.ok(['internationaloffice.berkeley.edu', 'lsadvising.berkeley.edu'].includes(url.hostname));
    assert.ok(record.sourceIds.some((id) => sourceMap.get(id).url === record.url));
    assert.ok(!/\b(?:\d{1,2}:\d{2}|[ap]\.?m\.?|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i.test(record.description));
    assert.ok(!/calendly|forms\.gle|zoom\.us|calendar\.google|docs\.google/i.test(record.url));
  }
  assert.match(rowById('advising', 'bio_student_options').description, /For UC Berkeley international students/);
  assert.match(rowById('advising', 'bio_virtual_dropin').description, /queues may close/);
  assert.match(rowById('advising', 'bio_inperson_dropin').description, /document checks are not offered/);
  assert.deepEqual(rowById('advising', 'j1_sponsor_guidance').visaTypes, ['J-1']);
  assert.match(rowById('advising', 'ls_academic_appointments').description, /L&S undergraduates, not all Berkeley students/);
  assert.match(rowById('advising', 'ls_academic_appointments').description, /Login requirements and available slots were not verified/);
  assert.match(rowById('advising', 'bio_urgent_contact').description, /not routine advising, a form submission, or a guarantee of round-the-clock service/);
});
