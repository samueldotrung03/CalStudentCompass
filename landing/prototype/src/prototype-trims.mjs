// Explanatory notes left out of the website prototype only (the local app keeps them).
// Each entry is [exact text in companion/public/app.js, replacement]. The build stops
// if a text is no longer found, so a change in app.js can't silently undo a trim.
export const prototypeTrims = [
  // Settings → Language: the three notes under the language picker.
  [`  select.setAttribute('aria-describedby', 'language-scope language-persistence language-disclaimer');\n`, ``],
  [`    el('p', { id: 'language-scope', className: 'settings-note', text: t('Choose the language used in this browser. Your saved profiles, dates, notes, and official source text are not translated.') }),\n`, ``],
  [`    el('p', { id: 'language-persistence', className: 'settings-note', role: 'status', text: t(languageStorageAvailable ? 'Your language preference is saved only in this browser on this device, not in your local service or profiles.' : 'Language preference could not be saved in this browser. Your choice applies until this page is reloaded.') }),\n`, ``],
  [`    el('p', { id: 'language-disclaimer', className: 'settings-note', text: t('Translations cover app-authored interface text only, are not official translations, and are not legal advice. Official source content remains in its original English; confirm meaning and applicability with your DSO or actual J-1 sponsor.') }),\n`, ``],
  // Settings → AI model.
  [`    el('p', { className: 'settings-note', role: 'status', text: t(preview.storageError ? 'Preferences could not be saved in this browser. Choices apply until this page is reloaded.' : 'Model preference is saved only in this browser. No credentials or conversation content is stored.') }),\n`, ``],
  // Settings → News & notifications.
  [`    el('p', { className: 'settings-note', role: 'status', text: t(preview.storageError ? 'Preferences could not be saved in this browser. Choices apply until this page is reloaded.' : 'Notification preferences are saved only in this browser. They contain no credentials and no personal records.') }),\n`, ``],
  // "Show morning notifications" checkbox hint (Settings and setup).
  [`, t('In-app only. This does not request or use the browser Notification API or macOS alerts.'));`, `);`],
  // Overview → Next steps: document expiry rows.
  [`        item.reason === 'document_expiry' ? el('p', { className: 'source-notes', text: t('A recorded expiry date is not proof that immigration status has ended.') }) : null,\n`, ``],
  // Overview → Keep dates in context.
  [` el('p', { className: 'muted small-text', text: t('In-app reminders only. Export a calendar, then configure reminders in your calendar app.') }),`, ``],
  // Overview → Source monitor panel (the note shown while not connected).
  [`  body.append(el('p', { className: 'monitor-copy', text: t(health.monitorStatus === 'connected' ? 'A successful check confirms a connection, not the legal meaning or currency of any page.' : 'Run the changedetection.io monitor separately, then connect it in Settings. A disconnected monitor is expected before setup.') }));\n`, ``],
];
