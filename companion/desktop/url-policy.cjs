'use strict';

// Shared URL policy for the Electron main process. Keep pure so node --test can cover it.
// External links are restricted to an exact allowlist of official hostnames derived from
// companion/data/sources.json and companion/data/advisor-knowledge.json.

const ALLOWED_EXTERNAL_HOSTS = Object.freeze(new Set([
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
]));

function isSafeExternalUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return false;
  let url;
  try { url = new URL(raw); } catch { return false; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username !== '' || url.password !== '') return false;
  if (!url.hostname) return false;
  if (url.port !== '') return false;
  if (!ALLOWED_EXTERNAL_HOSTS.has(url.hostname)) return false;
  return true;
}

function isServiceUrl(raw, serviceOrigin) {
  if (typeof raw !== 'string' || !serviceOrigin) return false;
  let url;
  try { url = new URL(raw); } catch { return false; }
  return url.origin === serviceOrigin;
}

module.exports = { isSafeExternalUrl, isServiceUrl, ALLOWED_EXTERNAL_HOSTS };