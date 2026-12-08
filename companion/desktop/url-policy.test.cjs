'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isSafeExternalUrl, isServiceUrl, ALLOWED_EXTERNAL_HOSTS } = require('./url-policy.cjs');

test('allows only catalog official hostnames', () => {
  assert.equal(isSafeExternalUrl('https://internationaloffice.berkeley.edu/students/employment/cpt'), true);
  assert.equal(isSafeExternalUrl('https://internationaloffice.berkeley.edu/students/student-services/travel-endorsement-travel-signatures'), true);
  assert.equal(isSafeExternalUrl('https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students'), true);
  assert.equal(isSafeExternalUrl('https://studyinthestates.dhs.gov/stem-opt-hub'), true);
  assert.equal(isSafeExternalUrl('https://j1visa.state.gov/programs/college-and-university-student'), true);
  assert.equal(isSafeExternalUrl('https://www.federalregister.gov/documents/search'), true);
  assert.equal(isSafeExternalUrl('https://admission.universityofcalifornia.edu/admission-requirements/international-applicants/passports-visas/'), true);
  assert.equal(isSafeExternalUrl('https://www.ice.gov/sevis/travel'), true);
  assert.equal(isSafeExternalUrl('https://www.cbp.gov/travel/international-visitors/i-94'), true);
  assert.equal(isSafeExternalUrl('https://lsadvising.berkeley.edu/appointments-advice'), true);
  assert.equal(isSafeExternalUrl('https://i94.cbp.dhs.gov/'), true);
});

test('rejects unknown domains', () => {
  for (const url of [
    'https://www.example.com/',
    'http://example.org/path?q=1#frag',
    'https://www.google.com/',
    'https://berkeley.edu/',
    'https://uscis.gov/',
    'https://cbp.gov/',
    'https://github.com/',
  ]) {
    assert.equal(isSafeExternalUrl(url), false, url);
  }
});

test('rejects host suffix lookalikes', () => {
  for (const url of [
    'https://evil-internationaloffice.berkeley.edu/',
    'https://internationaloffice.berkeley.edu.evil.com/',
    'https://notusics.gov/',
    'https://www.uscis.gov.evil.com/',
    'https://fake-berkeley.edu/',
    'https://studyinthestates.dhs.gov.malware.net/',
    'https://www.ice.gov.phishing.org/',
    'https://lsadvising.berkeley.edu.evil.com/',
  ]) {
    assert.equal(isSafeExternalUrl(url), false, url);
  }
});

test('rejects nonstandard ports on allowed hosts', () => {
  assert.equal(isSafeExternalUrl('https://www.uscis.gov:8080/'), false);
  assert.equal(isSafeExternalUrl('https://www.ice.gov:8443/'), false);
  assert.equal(isSafeExternalUrl('https://internationaloffice.berkeley.edu:9443/'), false);
  assert.equal(isSafeExternalUrl('http://www.cbp.gov:8080/travel'), false);
});

test('default ports are accepted (URL normalizes them away)', () => {
  assert.equal(isSafeExternalUrl('https://internationaloffice.berkeley.edu:443/'), true);
  assert.equal(isSafeExternalUrl('http://www.ice.gov:80/sevis/travel'), true);
});

test('rejects non-http protocols and credentials', () => {
  for (const url of [
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,hi',
    'chrome://settings',
    'calstudent://open',
    'https://user:pass@www.uscis.gov/',
    'https://user@www.uscis.gov/',
    'ftp://www.uscis.gov/',
    '',
    'not a url',
    null,
    42,
  ]) {
    assert.equal(isSafeExternalUrl(url), false, String(url));
  }
});

test('rejects oversized external URLs', () => {
  assert.equal(isSafeExternalUrl(`https://www.uscis.gov/${'a'.repeat(3000)}`), false);
});

test('allowlist is frozen and contains exactly the expected hosts', () => {
  assert.ok(Object.isFrozen(ALLOWED_EXTERNAL_HOSTS));
  const expected = [
    'internationaloffice.berkeley.edu',
    'lsadvising.berkeley.edu',
    'admission.universityofcalifornia.edu',
    'www.uscis.gov',
    'studyinthestates.dhs.gov',
    'www.ice.gov',
    'www.cbp.gov',
    'i94.cbp.dhs.gov',
    'j1visa.state.gov',
    'www.federalregister.gov',
  ];
  assert.equal(ALLOWED_EXTERNAL_HOSTS.size, expected.length);
  for (const host of expected) {
    assert.ok(ALLOWED_EXTERNAL_HOSTS.has(host), `missing: ${host}`);
  }
  assert.ok(!ALLOWED_EXTERNAL_HOSTS.has(''));
  assert.ok(!ALLOWED_EXTERNAL_HOSTS.has('example.com'));
  assert.ok(!ALLOWED_EXTERNAL_HOSTS.has('127.0.0.1'));
  assert.ok(!ALLOWED_EXTERNAL_HOSTS.has('localhost'));
});

test('local service URLs are never safe external URLs', () => {
  assert.equal(isSafeExternalUrl('http://127.0.0.1:51234/'), false);
  assert.equal(isSafeExternalUrl('http://localhost:3000/'), false);
  assert.equal(isSafeExternalUrl('http://127.0.0.1/'), false);
});

test('service navigation matches only the exact loopback origin', () => {
  const origin = 'http://127.0.0.1:51234';
  assert.equal(isServiceUrl('http://127.0.0.1:51234/', origin), true);
  assert.equal(isServiceUrl('http://127.0.0.1:51234/index.html#tasks', origin), true);
  assert.equal(isServiceUrl('http://127.0.0.1:51235/', origin), false);
  assert.equal(isServiceUrl('http://localhost:51234/', origin), false);
  assert.equal(isServiceUrl('https://127.0.0.1:51234/', origin), false);
  assert.equal(isServiceUrl('http://evil.example/', origin), false);
  assert.equal(isServiceUrl('http://127.0.0.1:51234@evil.example/', origin), false);
  assert.equal(isServiceUrl('http://127.0.0.1:51234/', null), false);
});
