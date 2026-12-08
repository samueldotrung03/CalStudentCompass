# Cal Student Compass — Atelier restyle and local planning extension

## CURRENT authorization — full-page setup, authentic provider icons, Electron (2026-12-07)

Recorded by the QA/checklist lane BEFORE reviewing the new implementation. The
user explicitly requested a new refinement cycle; this section supersedes the
older modal-wizard / repetitive-sample-safety / UI-only / no-Electron boundaries
below, which remain intact as HISTORICAL evidence only.

### User's current request (acceptance target)

1. Separate FULL-PAGE setup steps with better progress indication and
   transitions — accepted default: four hash pages `#setup/language`,
   `#setup/profile`, `#setup/connections`, `#setup/notifications`, one page
   each, NOT a wizard dialog. Each page must support focus management,
   progress, Back/Continue/Skip, reload and reopen recovery, storage-failure
   disclosure, person privacy, and saved-profile-ID recovery (no duplicates).
2. Authentic Gmail, Google Calendar and Apple Calendar icons replacing the
   poor text glyphs, alongside the existing authentic Qoder/Codex/Claude
   assets, in a NEW module `companion/public/provider-icons.mjs`.
3. Remove repetitive SAMPLE/prototype explanations and redundant badges.
   This does NOT authorize certifying real Connected/Sent/news/provider
   calls: actual send/connection states remain concise and honest (simulated
   preview / no email sent wording stays where a state could mislead).
4. Prepare a RUNNABLE Electron app: new `companion/desktop` package plus ONE
   server static-allowlist addition so the icon module is served. Authority
   covers desktop package/devDependencies/build config and a local unsigned
   macOS app ONLY — not real providers, native alerts, release or signing.

Unchanged hard limits: no automatic calendar inference or legal deadlines; no
saved-record rewrites; no credential access or provider execution; basic API,
business schema and real data unchanged; no commits/push/new docs/alternate
trackers. The FOUR prior-cycle bugfixes must survive exactly: receipt
snapshot/idempotence, fresh-preferences reseeding on setup reopen (now in
page-flow form), advisor question clearing on person switch, exact canonical
Berkeley J-1 sponsor allowlist.

### Lanes (current cycle)

- UI worker: `companion/public/app.js`, `styles.css`, `index.html`.
- Asset worker: NEW `companion/public/provider-icons.mjs`; must report source
  paths/URLs, byte hashes and MIME types; QA independently verifies the actual
  module bytes and records provenance here before acceptance.
- Desktop worker: NEW `companion/desktop` + ONE `server.mjs` static-allowlist
  addition for the icon module; owns desktop tests. QA inspects
  security/packaging/lifecycle evidence read-only.
- Locale worker: `locales.mjs` ONLY after the UI is stable.
- QA (this lane): existing `companion/*test.mjs` + this plan ONLY.
  App/styles/index/locales/icon-module/server/desktop files are READ-ONLY for
  independent review; exact defects are reported before main assigns any fix
  scope. Main orchestrates; QA does not poll other workers.

### Baseline and verification rules

- Historical baseline (main-verified, superseded as current evidence):
  145 tests / 145 pass / 0 fail / 0 skip, Darwin arm64 Node v24.21.0;
  709 catalog keys × 4 locales. HEAD 714eee8; no new commit authorized.
- Do NOT run the final suite against half-written worker files. Test updates
  for the page flow happen only as implementation stabilizes; required
  coverage (source guards, placeholder/literal safety, privacy, honesty,
  the four regression guards) must never be weakened to reach green.
- QA uses separate disposable data and its own in-app Browser tab; default
  4173/user data untouched; main's 4183 preview must not be stopped. Hidden
  Browser viewport (NATIVE_BROWSER_VIEWPORT_UNAVAILABLE) means UI acceptance
  is PENDING, never passed; no scripted-click/alternate-Chrome/CDP bypass.
- Final integrated pass (later, on stable handoffs): npm test + syntax +
  scoped diff checks; full-page golden/edge, four-language, keyboard,
  narrow/wide, receipt, person-privacy and source-guard checks; actual
  Electron launch inspection if possible; honest pass with manual gates.

### Current-cycle CHECKLIST (literal; [x] requires actual evidence)

- [ ] Four `#setup/*` hash pages render one page each with progress,
      transitions, focus management, Back/Continue/Skip; no wizard dialog.
- [ ] Reload/reopen restores validated prefs and selected person; unfinished
      drafts retained in memory; saved-ID recovery never duplicates profiles;
      storage failure disclosed with retry, never claims saved.
- [x] Authentic Gmail/Google Calendar/Apple Calendar icons: QA byte-level
      verification of `provider-icons.mjs` against asset-worker provenance
      (source URL/path, hash, MIME); existing Qoder 4,990 B PNG / Codex
      2,466 B SVG / Claude 2,558 B SVG unchanged; passive assets only, no
      active SVG content or runtime network requests. Evidence: QA decoded
      all six data URIs from the actual module and re-hashed them — all
      lengths/SHA-256/dims/magic match; icns source re-hashed on this machine;
      qoder/codex/claude byte-identical to inline app.js; see provenance table
      above. Actual rendered-icon acceptance remains under the Browser item.
- [ ] Repetitive SAMPLE/prototype explanations removed; remaining
      connection/send states concise and honest; never real Connected/Sent.
- [ ] Four prior bugfix regression guards still green in page-flow form.
- [ ] Locale catalog stable after UI handoff: identical keysets ×4,
      placeholder parity, frozen null prototypes, literal source/user text.
- [ ] Electron: desktop worker evidence inspected (security, packaging,
      lifecycle); actual local unsigned macOS launch verified if possible;
      server allowlist addition is exactly one bounded static route.
- [ ] Integrated suite green on stable sources; syntax + scoped diff checks.
- [ ] Real in-app Browser golden/edge/keyboard/width/four-language walks on
      QA disposable data (pending visible Browser panel; not claimed yet).
- [ ] Real provider connections, native/macOS alerts, signing/release remain
      explicitly NOT implemented and unchecked.

### Provider-icon provenance — QA independently verified (2026-12-07, assets handoff)

Asset worker COMPLETED/idle; contract frozen: `companion/public/provider-icons.mjs`
(81,057 bytes) exports one `Object.freeze`d ordinary object `PROVIDER_ICONS`
(prototype is `Object.prototype`, NOT null — corrected 2026-12-07 after main's
independent check; QA re-confirmed frozen=true, proto===Object.prototype,
exactly six keys) with exactly six passive data-URI keys: qoder, codex,
claude, gmail, googleCalendar, appleCalendar (4 PNG + 2 SVG). QA decoded every URI from the
actual module bytes and re-hashed them (not from the worker summary):

| Key | Source | Bytes | SHA-256 (QA-computed, matches handoff) |
| --- | --- | --- | --- |
| qoder | official qoder.com CDN PNG (img.alicdn.com, recorded in historical provenance below) | 4,990 | 2276f0f8e6240959e70b83ebc48ec1dac1c0180e24528794f9a52b7386026f3d |
| codex | https://openai.com/favicon.svg | 2,466 | ed615b8fd9703863918daae6106396a42926fd167abc1bcad4aca860ff0f7ba6 |
| claude | https://claude.com/icon.svg | 2,558 | b150888bc7257af83e3b85d3c2be4294f88986026f8168f6c12fc1fde6697350 |
| gmail | https://www.gstatic.com/images/branding/product/2x/gmail_2020q4_512dp.png | 12,699 | 6e5d789c6e09c2368d00157c004c764dbc9f6be0119eca9668eb6198b15d49b0 |
| googleCalendar | https://www.gstatic.com/images/branding/product/2x/calendar_2020q4_512dp.png | 16,322 | e9178d85e8d9cf92682b19096283e7d0694f2c3aefcb52f830d283a3c254714c |
| appleCalendar | /System/Applications/Calendar.app/Contents/Resources/AppIcon.icns, 256px rep extracted via iconutil (no Assets.car/binary inspection) | 21,209 (PNG) | f8c78884ed420b8563dc94baaa323917052fc0a475d19824e54c35475b71f1e4 |

QA evidence: all six lengths and SHA-256 match the handoff exactly; PNG magic
verified; IHDR dims qoder 412×412 (palette, colorType 3), gmail/googleCalendar
1024×1024 RGBA (colorType 6), appleCalendar 256×256 RGBA. Source icns re-hashed
on this machine: 279f89daa017127bde7751e920576b1269621664827cccb00b19d829d1f6b0e4
(matches handoff). qoder/codex/claude data URIs are byte-IDENTICAL to the
current inline `app.js` `providerImages`. Both SVGs: no script/on-handlers/
foreignObject/iframe/embed/object/javascript:/external href/DOCTYPE/ENTITY.
Codex contains a passive internal `<style>` (CSS fill variables +
`prefers-color-scheme: dark` inversion) and internal `url(#a/#b)` gradient
refs only. Module scan: zero fetch/import/require/XHR/eval/document/window
tokens; single frozen export; `node --check` pass. Asset worker reports
visual confirmation of Gmail M / Google 31 / genuine Apple Calendar artwork
(not a corporate dot); main's verification is byte safety, NOT render/layout
acceptance, which stays pending the visible Browser walk.

Caveats recorded, not defects: (1) codex SVG may render inverted under OS
dark mode via its media query — check during visual acceptance; (2) before
any public/commercial distribution, vendor brand and Apple artwork
redistribution permissions need review — this is NOT legal clearance.

Test/contract consequences (apply only after stable UI handoff): the existing
inline-`providerImages` extraction test must import `PROVIDER_ICONS` from the
module instead; server static-allowlist security and HEAD-path coverage must
include `/provider-icons.mjs` (desktop worker owns the one allowlist addition;
QA reviews read-only and checks serving/MIME/HEAD behavior on disposable data).

Main-verified preview evidence (2026-12-07, recorded for later acceptance, not
a QA browser pass): main's 4183 server gracefully restarted with the same
disposable data dir `/private/tmp/calstudent-atelier-preview.tmuC7AEK`;
bootstrap and `/provider-icons.mjs` both HTTP 200, icon module served as
text/javascript; 4 profiles / 2 deadlines / 3 documents / 1 update unchanged;
normalized record hash
27044804134dc5f3e91e3d5709b6532ab8d0edad64ba26a6a2a8feb02001794b identical
before/after restart.

### Planned test updates (identified from contract review; NOT yet applied)

Review of `companion/locales.test.mjs` (982 lines) against the current
`app.js` (1,873 lines; `openSetupDialog` at 1511, `renderSetupStep` at 1544,
`createSetupProfile` at 1666, `finishSetup` at 1697) found these old
modal-wizard/glyph assumptions to update once the UI handoff is stable:

1. Extractor required keys (locales.test.mjs:136-140): 'Step {step} of 4',
   'Finish setup' are wizard-dialog copy; replace with the actual page-flow
   progress keys after the locale handoff.
2. `setupSandbox()` (753-771) and the reopen/unfinished-draft tests
   (776-827): depend on `dialog.showModal/close`, `preview.setup.step`,
   `openSetupDialog`/`finishSetup`. Rewrite for hash-page navigation and
   per-page drafts while PRESERVING the fresh-prefs reseed guard (defect 2)
   and unfinished-draft retention, plus reload/reopen and saved-ID recovery.
3. `createSetupProfile` test (637-688): dialog/`renderSetupStep` scaffolding
   must follow the page flow; keep invalid-draft blocking, created-ID
   idempotence despite refresh failure, and API-failure draft retention.
4. Six-provider panel test (197-245): asserts `span` glyphs for providers
   4-6 (228-231) and the repetitive per-row 'Simulated preview only…'
   explanation (220). Update to authentic `img` icons from the new module
   and the concise honest states after the badge-removal handoff; keep
   literal provider names, never-Connected, consent/disconnect coverage.
5. Icon provenance test (247-264): reads `providerImages` from app.js with
   exactly qoder/codex/claude keys. Replace with an import of the frozen
   six-key `PROVIDER_ICONS` from `provider-icons.mjs`; assert the QA-verified
   lengths/SHA-256/MIME/dims in the provenance table above (incl. Gmail
   12,699 B, Google Calendar 16,322 B, Apple Calendar 21,209 B PNG), passive
   SVG guards, and byte-identity with any remaining inline copies.
6. Consent-dialog test (266-313): long prototype-explanation keys may be
   shortened by the UI worker; update expected copy only to the actual
   stable strings, never weakening explicit consent, disconnect-clears,
   storage-failure disclosure or never-Connected assertions.
7. Email tests (876-982): keep exact-snapshot review, receipt idempotence
   (defect 1), confirmation reset and Gmail-consent honesty; adjust only
   labels the UI worker actually changes.
8. `shellKeys`/legal-limit lists (11-23, 539-559): update only for copy the
   stable UI actually removes/retains; SAMPLE-DATA banner semantics for
   fictional demo records must not silently disappear from coverage.
9. Desktop tests belong to the desktop worker; QA reviews their evidence
   read-only and does not write `companion/desktop` files.

At recording time `provider-icons.mjs` and `companion/desktop/` were absent;
they appeared (with a `server.mjs` modification) while this section was being
written — workers are actively implementing. No stable handoff has been
received; QA has NOT run the suite against these half-written files and awaits
specific stable UI/icon/desktop handoffs from main.

## Complete prototype first — bounded UI authorization (2026-12-07; HISTORICAL)

> HISTORICAL: the modal-wizard setup, repetitive sample-safety copy, UI-only
> scope and no-Electron boundary in this section are superseded by the
> CURRENT authorization above. Evidence below remains valid for its cycle.

Recorded BEFORE implementation. User chose COMPLETE PROTOTYPE FIRST and Qoder CLI
(not Qoda). Work stays on `design/calstudent-atelier`, editing only existing
`companion/public/app.js`, `styles.css`, `index.html` if needed, and this plan.
Preserve the uncommitted account panel by extending it; preserve all eight routes,
CRUD/dialogs/filters/manual dates, literal user/source text, local FAQ lookup,
profile/sponsor guards, warm paper/wood/ember and locally bundled Geist.
No backend/data/dependencies/config/credentials/real data changes,
commits, server lifecycle changes or additional documents. Current lanes: UI
writer owns `app.js`/`styles.css`/`index.html`; locale writer owns `locales.mjs`;
QA owns existing tests and this plan; orchestrator only coordinates/reviews.
QA owns final browser tests.

### Acceptance and simulation boundaries

- First successful bootstrap offers dismissible setup: welcome, independent
  notification/interface languages from SUPPORTED_LOCALES, existing person or
  explicit existing profile CRUD creation, optional CLI/Gmail/calendar previews,
  morning time and simulated notification consent. Back/skip/Escape retain memory
  drafts; completion/reload and Settings reopening restore validated preferences.
  Never duplicate existing people or infer dates; no-profile skip is explicit.
- Versioned browser storage contains only validated non-sensitive preferences,
  never questions, profile drafts, travel dates/calendar content/email/credentials.
  Storage failure retains controls and explains retry without claiming saved.
- Provider icons are authentic static brand assets with exact provenance recorded
  below before use. Qoder CLI, Codex CLI, Claude CLI names stay literal. Gmail,
  Google Calendar and Apple Calendar each require simulated consent; states say
  Preview enabled / Prototype only, never real Connected. Disconnect clears them.
  No auth, account input, provider requests, Notification API or OS/native calls.
- Settings leads with News & notifications and independent language/time/opt-in,
  digest/travel previews. Existing real monitor form, fields, save and health remain
  under collapsed Advanced monitor settings. Monitor checks official public pages;
  macOS alerts/automatic installation are not implemented.
- Alerts are explicitly SAMPLE, potentially relevant guidance, not new policy or
  travel clearance. Mock Sample personal calendar / Visit parents in China is
  fictional and opt-in; user must confirm travel intent. Open plan preserves person
  and origin, offers warm preparation, safe real sources and manual confirmed dates;
  no legal offsets or automatic tasks. Snooze/dismiss/cancel mutate no calendar/tasks.
- Advisor remains honest local lookup with matched/no_match/error flows. Travel
  signature guidance offers BIO only for Berkeley F-1 or explicitly Berkeley-sponsored
  J-1; external/unknown J-1 sponsor uses their own sponsor, never defaults to BIO.
- Email composer is memory-only/person-scoped: editable recipient/subject/body,
  exact-message review invalidated by edits, explicit confirmation plus Gmail preview
  consent, one simulated receipt saying No email was sent. Invalid/blank fields block;
  cancel/Escape retain draft and focus. No send/mailto/HTTP/inbox/clipboard/attachments.
- Agent fetched official pages 2026-12-07 (not personally user-verified): BIO
  General Inquiries recipient is literal
  internationaloffice@berkeley.edu, not tax/visiting-scholar addresses. Suggested
  recipient cites https://internationaloffice.berkeley.edu/about/contact-us;
  travel https://internationaloffice.berkeley.edu/students/student-services/travel-endorsement-travel-signatures;
  advising https://internationaloffice.berkeley.edu/students/student-services.
  Non-Berkeley/external J-1 recipient stays blank. Check date is not legal assurance.

### Static icon provenance (retrieved 2026-12-07)

- Qoder CLI: official https://qoder.com links its official CDN PNG favicon
  https://img.alicdn.com/imgextra/i4/O1CN01QkSxiCocd3D0prc8_!!6000000008124-2-tps-412-412.png
  (4,990 bytes). Embed unchanged as a local PNG data-URI image.
- Codex CLI: OpenAI knot favicon https://openai.com/favicon.svg (2,466 bytes),
  linked by https://openai.com. Embed unchanged as a local SVG data-URI image.
- Claude CLI: official Claude star https://claude.com/icon.svg (2,558 bytes),
  linked by https://claude.com. Embed unchanged as a local SVG data-URI image.
- Assets are decorative with readable literal provider names alongside them;
  no affiliation claim, runtime network request, arbitrary SVG parsing or markup injection.

Implementation checks: `node --check companion/public/app.js` and scoped
`git diff --check` for owned paths only. Browser acceptance is not claimed here.
Old evidence/history below remains intact and does not certify this extension.

### Lane ownership and status (2026-12-07, final handoff: all writers idle)

- Orchestrator: coordinates/reviews only; no code edits.
- UI owner (Qwen4-Max coder): ONLY `companion/public/app.js`, `styles.css`,
  `index.html`. FINISHED and idle; stable UI delivered. QA never raced these
  files; later app writes happened only under the explicit bounded bugfix
  transfer below.
- Locale owner (Qwen4-Max coder): ONLY `companion/public/locales.mjs`. COMPLETED
  (2026-12-07, runtimeReady, no queued/background work): 162 new UI keys added;
  main independently verified syntax, scoped diff-check, exactly 709 identical
  keys per en/zh-CN/vi/ja, nonempty, placeholder parity, frozen null prototypes,
  `normalizeLocale(' JA ')` -> ja, unknown text unchanged, Step {step}
  interpolates. QA independently re-confirmed 709×4 identical keysets, frozen
  null prototypes, ' JA ' -> ja, ja 'Step {step} of 4' -> 'ステップ 2 / 4'.
  Earlier bounded ja-only result (547 keys, dictionary build at
  `locales.mjs:1135-1149`) is historical. The four QA bugfixes introduced NO
  new visible strings, so no separate locale handoff is needed. Linguistic
  limitation: translations are agent-authored and structurally verified only;
  no native-speaker review is claimed for any locale. Final micro-fix
  (2026-12-07, main-verified, worker idle): 8 new zh travel-signature labels +
  2 snooze values changed — zh 'Travel signatures' = 旅行签字, zh 'Snooze' =
  暂时隐藏, ja 'Snooze' = 一時的に非表示 (snooze only hides until manual
  preview); still exactly 709 keys per language; old 547 translations, English
  keys and URLs untouched; no app/test changes by the locale worker. QA
  re-confirmed the three values and 709×4 counts directly. This is the final
  stable catalog.
- QA/checklist worker (this lane): this plan, `companion/locales.test.mjs` and
  the other existing companion tests, plus — after explicit orchestrator
  transfer — the FOUR bounded app.js bugfixes (receipt invalidation, setup
  wizard retirement, advisor question clearing, exact Berkeley sponsor
  allowlist). All four FINISHED and independently confirmed by main. Styles
  remain read-only; no further app/test edits without a concrete assigned
  defect. Visual browser checking remains blocked (hidden Browser panel).
- No lane changes backend/data/dependencies/config/credentials, runs git
  stage/commit/push, or touches server lifecycle. No new docs or alternate tracker.

### CHECKLIST (literal; [x] requires actual evidence, never intent)

- [ ] Authentic Qoder/Codex/Claude icons render beside literal provider names;
      spelling is Qoder (not Qoda); provenance above matches embedded assets.
      Contract-level evidence: sandbox render tests + QA byte-level checks +
      main's independent decode (exact bytes, no active SVG content). Actual
      rendered-icon acceptance still pending a visible Browser surface.
- [x] First-launch setup: welcome, back/skip/Escape retain memory drafts,
      existing-person reuse without duplicates, retry path; completion/reload
      and Settings reopening restore validated preferences. Evidence: sandbox
      behavior tests (reopen reseeds current prefs + selected person at step 0;
      unfinished cancel/Escape retains drafts; created-id idempotence; invalid
      drafts never reach the API) plus browser structure (Step 1 of 4 dialog
      reopens after reload). Visual browser walk still pending panel.
- [x] Notification language independent of interface language; en/zh-CN/vi/ja
      each selectable for both. Evidence: browser DOM on QA tab shows
      `setup-notification-language` and `setup-interface-language` each offering
      en:English / zh-CN:简体中文 / vi:Tiếng Việt / ja:日本語; sandbox `nt()` test
      proves notification language resolves independently of interface locale.
- [ ] Optional CLI/Gmail/calendar previews honest: explicit simulated consent,
      Preview enabled / Prototype only states, disconnect clears; never real
      Connected, no auth/account input/provider requests. Contract-level
      evidence: sandbox consent/disconnect/storage tests + whole-file review +
      zero outbound requests observed. Visual browser walk still pending.
- [ ] Morning notification is a SAMPLE preview rendered in the notification
      language (not the interface language).
- [ ] Sample travel intent requires explicit confirm -> Advisor plan preserves
      person/origin, warm preparation, real sources, manual confirmed dates;
      no automatic task/calendar mutation; snooze/dismiss/cancel mutate nothing.
- [x] Warm local FAQ answers cite real BIO links; external/unknown J-1 sponsor
      uses their own sponsor, never defaults to BIO. Evidence: knowledge/advisor
      suites green (110-test run); whole-file review of guidance branches;
      exact canonical sponsor allowlist case table (negated/external never pass).
- [x] Email draft -> exact-message review -> confirm produces SIMULATED send
      only ("No email was sent"); any edit invalidates review; no real email,
      send/mailto/HTTP/inbox calls. Evidence: sandbox tests cover validation,
      exact snapshot, required confirm + Gmail consent, edit invalidation of
      review AND receipt, receipt matches latest reviewed message, repeated
      submit/unchanged content idempotent, Back-to-edit resets confirmation;
      sandbox throws on any fetch/XHR/WebSocket/Notification access.
- [x] Drafts and composer/question context cleared across person switches
      (memory-only, person-scoped). Evidence: person-switch tests clear the
      typed question, answers, errors and person-scoped preview state;
      same-person reselection retains the draft; email drafts are profileId-
      scoped (reviewed whole-file).
- [x] Real monitor form, fields, save and health unchanged under collapsed
      Advanced monitor settings. Evidence: whole-file review (monitor form
      intact under Advanced) and monitor/server suites green in the 110-test run.
- [x] Storage save failure retains controls, explains retry, never claims saved.
      Evidence: sandbox tests (failure disclosure, session-only wording, later
      retry recovers); prefs validation rejects foreign/sensitive data.
- [ ] Keyboard navigation, narrow and wide layouts, all eight routes intact.
- [x] `locales.test.mjs` prepared for ja: supported list, normalization
      (` JA ` -> ja, `ja-JP` -> en), all-catalog invariants, script/term checks;
      unknown/user/source literal and placeholder safety retained. (Historical
      prep note: at preparation time the suite was not run against in-progress
      worker code; it has since run green — see the full-suite item.)
- [x] Replace skipped account-panel test (old Qoda/CTA contract) with the
      Qoder/Codex/Claude icon + truthful preview-consent contract. Done:
      six-provider panel render test (literal names, offline data-URI icons,
      Not connected / Preview enabled / Prototype only, never Connected),
      byte-level icon provenance test (PNG magic 4,990 B; SVG 2,466 B / 2,558 B),
      consent/disconnect/storage-failure test. Suite reports 0 skipped; no
      pending comments remain in `locales.test.mjs`.
- [x] Full `npm --prefix companion test` green on stable source: 2026-12-07,
      observed Darwin arm64, Node v24.21.0 — 145 tests, 145 pass, 0 fail,
      0 cancelled, 0 skipped, 0 todo, duration 1004.9985 ms; re-run on the
      final stable catalog after the locale micro-fix: 145/145, 905.533417 ms.
      Main independently re-ran the full chain (`npm test && node --check
      app.js && node --check locales.mjs && git diff --check`): exit 0,
      145/145, 977.011708 ms. NOT awaiting locale or fixes — both complete.
      nt() and multiline owned-copy coverage retained.
- [x] `node --check` on changed JS + scoped `git diff --check`: pass on owned
      files (`locales.test.mjs`, this plan) 2026-12-07 pass 3.
- [x] Independent whole-file review of all changed files: QA read the whole
      `app.js` (1,861 lines) and the `styles.css` diff. Styles coherent, no
      issues. Four app defects confirmed, reported, then fixed under exclusive
      bounded app.js bugfix ownership transferred by the orchestrator
      (2026-12-07, pass 3); see fix evidence below. Styles remain read-only.
- [ ] REAL in-app Browser golden/edge paths on QA's own disposable preview
      tab/data, in-app-browser skill/SDK only (no external Chrome/CDP/evaluate
      mutation bypass); original user data untouched; no real mail sent.
      PARTIAL: structural evidence only so far (see pass-3 section); pointer
      actions/keyboard/screenshots blocked by NATIVE_BROWSER_VIEWPORT_UNAVAILABLE
      until the Browser panel is opened. Not claimed as pass.
- [ ] Pending manual/native/provider acceptance (macOS alerts, automatic
      installation, real provider connections) stays explicitly NOT implemented
      and unchecked — never reported as pass.

Current state (2026-12-07, final handoff): implementation, the four bounded QA
app fixes and the final 709-key ×4 locale catalog are COMPLETE; the integrated
suite is 145/145 green, independently re-verified by main (exit 0, 977.011708 ms).
Test/structural verification is NOT visual acceptance: rendered icons, keyboard
walks, narrow/wide layouts and real-browser golden/edge journeys remain
UNVERIFIED because the Browser panel is hidden
(NATIVE_BROWSER_VIEWPORT_UNAVAILABLE; no bypass used; user already asked to open
it). No real OAuth, native/macOS alerts, calendar or email access, or CLI
execution is implemented — all connection previews are simulated. No new commit
or push (HEAD 714eee8). Presentation preview 4183 untouched; QA disposable
preview 4191 (mktemp data) left running for the pending manual browser pass.
The first-pass wording originally here ("browser evidence missing… checklist
preparation only, no application edits") is historical and no longer describes
the current state; the pass-3 red-test results below are likewise historical
evidence, superseded by the applied fixes and green runs.

### Pass-3 QA evidence (2026-12-07; tests + structural browser only)

Owned test suite `node --test companion/locales.test.mjs` at report time:
32 tests, 28 pass, 4 fail, 0 skipped. The 4 failures were intentional RED
regression tests for confirmed app defects. The orchestrator then confirmed
all four independently and transferred exclusive bounded app.js bugfix
ownership to QA; the fixes are now APPLIED (visible text unchanged, no new
translation keys, no backend/schema changes) and all regression tests are
GREEN. Current owned suite: 35 tests, 35 pass, 0 fail, 0 skipped.

1. Stale email receipt — `app.js:1704-1721` (`startEmailDraft` reuses an old
   receipt), `app.js:1751` (edit keeps `email.receipt`), `app.js:1821`
   (`email.receipt = email.receipt || …` never regenerates). After edit +
   re-review + re-send the receipt shows the FIRST recipient/subject. FIXED:
   edits now clear `receipt` alongside snapshot/confirmation; Back to edit and
   reopen reset confirmation; the receipt regenerates whenever the reviewed
   recipient/subject differ and is reused only for unchanged content, so
   repeated submits never duplicate it. Covered: simulate A, reopen/edit B,
   review/confirm B, receipt B, repeated submit, unchanged-content reuse.
2. Setup dialog caching — `app.js:1508-1518` copies prefs only when
   `!setup.initialized`; `finishSetup` (`app.js:1689-1702`) never resets step or
   drafts. Settings "Reopen setup" (`app.js:1309`) lands on step 3 with stale
   drafts and can overwrite newer Settings prefs. FIXED: `finishSetup` retires
   the wizard (`initialized = false`); the next open reseeds step 0, drafts and
   connections from CURRENT saved prefs and the selected existing person.
   Unfinished cancel/Escape/back still retain memory drafts; created-profile
   idempotence unchanged (no duplicates).
3. Advisor question survives person switch — `app.js:323-327`
   `resetAdvisorContext` keeps `question: state.advisor.question`. FIXED:
   `question: ''`; obsolete retain-across-context comment removed. Same-person
   reselection and ordinary rerender retain the typed question (tested).
4. Berkeley sponsor substring match — `app.js:835-838` `/berkeley/i.test(sponsor)`
   accepts "Not Berkeley", "Berkeley College", "non-Berkeley" and wrongly
   suggests `internationaloffice@berkeley.edu` (`app.js:1707`). FIXED: exact
   case/whitespace/punctuation-normalized canonical allowlist — "UC Berkeley",
   "University of California(,) Berkeley", "Berkeley International Office";
   negated/external strings never qualify. F-1 still requires exact campus
   "UC Berkeley". Defensive disambiguation only, not legal validation.

GREEN behavior coverage added: preferences validation/cleaning (versioned,
non-sensitive only), storage-failure disclosure and recovery, `nt()`
notification-language independence, `createSetupProfile` idempotence (invalid
drafts never reach the API; created id recorded despite refresh failure; API
failure keeps drafts), email validation/exact-snapshot review/required confirm
+ Gmail consent/edit invalidation, six-provider contract, icon provenance,
consent/disconnect, ja integration-message placeholder parity.

Disposable browser evidence (QA server `PORT=4191`, mktemp data dir; own
in-app tab; main 4183 preview and default 4173/user data untouched):
- Reload captured exactly 5 requests, ALL local 127.0.0.1:4191 (styles.css,
  app.js, locales.mjs, /api/bootstrap, local Geist woff2). Zero outbound
  requests; zero console errors/warnings.
- First-launch setup dialog opens (and reopens after reload while uncompleted):
  "Step 1 of 4", Close/Skip setup/Continue buttons, both language selects offer
  all four locales; all eight routes present (overview, tasks, documents,
  advisor, updates, sources, profiles, settings).
- BLOCKED: `ax.click`/pointer actions, keyboard walks, screenshots and
  narrow/wide viewport checks fail with NATIVE_BROWSER_VIEWPORT_UNAVAILABLE
  (Browser panel not open). QA's own tab `activate()` also fails ("did not
  become visible"); main's 4183 tab reports viewport 946x877 but
  visibilityState=hidden. Main's earlier AX Escape/Skip clicks produced no
  observed change and are NOT counted as app defects or verified keyboard
  behavior. No scripted-click/evaluate mutation bypass used. User has been
  asked to open the Qoder Browser panel. Golden/edge browser journeys,
  four-language UI walk and visual icon confirmation remain PENDING.
- Non-browser suites re-run 2026-12-07 (pass 3, after main's browser update):
  `node --test companion/advisor.test.mjs knowledge.test.mjs monitor.test.mjs
  server.test.mjs` → 110 tests, 110 pass, 0 fail, 0 skipped. Official monitor
  and data contracts unchanged. After the four bounded fixes: owned suite
  35/35 green (was 32 with 4 defect reds; +3 new tests: same-person question
  retention, unfinished-setup draft retention, Back-to-edit confirmation
  reset), other suites still 110/110 — combined 145 tests, 145 pass, 0 fail,
  0 skipped. `node --check` on app.js/tests and scoped `git diff --check`
  (app.js, locales.test.mjs, plan) pass. No new visible strings or translation
  keys were introduced by the fixes. The final integrated run is recorded
  below (145/145 after locale completion).
- Main's independent regression (recorded 2026-12-07, bounded result): on
  observed Darwin arm64, Node v24.21.0, `(cd companion && node --test
  server.test.mjs advisor.test.mjs monitor.test.mjs)` exited 0 — 101 tests,
  101 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo, duration 908.249333 ms.
  This covers the UNCHANGED service/reference/monitor foundations only — not
  new UI acceptance and not the final integrated suite. Main also verified
  `git diff --check` pass and changed paths limited to `.atelier/plan.md`,
  `locales.test.mjs`, `public/app.js`, `public/locales.mjs`, `public/styles.css`;
  no new commit beyond 714eee8.
- Final integrated evidence (2026-12-07, after locale completion): QA ran
  `npm --prefix companion test` on observed Darwin arm64, Node v24.21.0 —
  145 tests, 145 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo, 1004.9985 ms.
  Re-run on the FINAL stable catalog after the locale micro-fix: 145 tests,
  145 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo, 905.533417 ms.
  Locale worker COMPLETED (runtimeReady); QA directly re-verified 709 identical
  keys per en/zh-CN/vi/ja, frozen null prototypes, ' JA ' -> ja and ja
  Step {step} interpolation. The bugfixes added no new strings; no locale
  handoff needed. Linguistic limitation stands: agent-authored translations,
  structural verification only, NO native-speaker review claimed.
- Main independently decoded the embedded brand images: Qoder PNG 4,990 bytes,
  Codex SVG 2,466, Claude SVG 2,558, exactly as the provenance records; no SVG
  script/foreignObject/on-handler/external href. This proves PASSIVE embedded
  assets only — NOT actual rendered-icon acceptance, which stays pending.
- Browser blocker rechecked after locale completion: QA tab `activate()` still
  fails ("did not become visible"); the Browser panel remains hidden. No
  bypass used. Visual icon rendering, keyboard walks, narrow/wide layouts and
  real-browser golden/edge journeys remain PENDING and unchecked.

## Newly authorized extension (HISTORICAL cycle; superseded by CURRENT authorization at top)

This section supersedes the original restyle-only boundaries below. The user explicitly
requested document tracking (including I-20 / DS-2019), basic source-backed local
answers, next actions, official Berkeley advising links and a fictional presentation
demo. This plan records authorization, not a separate user review or acceptance.

### Ownership and implementation boundaries

- Edit only `companion/public/app.js`, `companion/public/index.html`,
  `companion/public/styles.css` and this plan, on `design/calstudent-atelier`.
- Backend, knowledge/data, locales and tests have other owners. No dependency,
  git stage/commit/push, real-user-data, upload or external runtime fetching work.
- Retain warm paper/wood/ember, locally bundled Geist, native dialog, six original
  routes, CRUD, settings, safety copy and integrated English/Chinese/Vietnamese
  switching and in-memory drafts. Add Documents and Advisor as two labeled routes.
- Frontend builds against the agreed bootstrap documents/advisorKnowledge/followUps
  and documents CRUD plus POST `/api/advisor/ask` contracts. No invented UI fixtures.
- New owned UI copy uses explicit translation call sites; source titles, URLs,
  excerpts and user values remain original. Locale completion belongs to its owner.

### Objects and lifecycle

| Object | Journey / lifecycle | Safety and recovery |
| --- | --- | --- |
| Document metadata | Create for one profile; list/filter; edit type/status/manual optional expiry and review dates/note; delete with confirmation | No uploads or identifiers; no legal date calculations; dates must be confirmed manually; server derives isDemo; failed saves keep inputs; deletion irreversible |
| Document type reference | Read source-backed context; F-1 I-20 / J-1 DS-2019, other types context-specific | Not a universal required-document checklist; J-1 actual sponsor governs |
| Local reference question | Type or choose a suggested FAQ; submit with current profile; read matched answers and citations or honest no-match | Deterministic local lookup, not a generative chat or eligibility decision; input/results in memory only; stale cross-profile responses discarded; loading/error/keyboard retry |
| Reference source | Inspect original title/excerpt/URL/check date and link verification status | No runtime fetching; check date does not establish legal currency; safe external links |
| Advising option | Follow official BIO options or appropriately qualified L&S appointment resource | BIO immigration advising is drop-in, not an immigration booking; L&S campus/college caveat; non-Berkeley resources explicitly not their institution |
| Next-step item | Read server followUps scoped to selected person plus explicitly global page changes; open exact task/document/change | Only recorded work, not generated legal tasks or delivered reminders; recorded expiry is not proof status ended |
| Fictional demo | Explicit Try demo through existing backend endpoint; inspect labeled fictional profiles/tasks/documents/history; remove only samples | No silent seed; persistent sample banner and per-record labels; real entries preserved |

### Acceptance journeys and states

1. Navigate all eight labeled/icon routes at wide and narrow sizes using keyboard;
   existing filters, settings language switching and unsaved drafts remain intact.
2. Create an F-1 I-20 or J-1 DS-2019 metadata entry for the chosen person with no
   inferred dates. Optional dates require explicit manual confirmation. Read the
   context-specific descriptions/citations and metadata-only/privacy limits.
3. Edit status/note/dates; a failed save retains input. Delete requires an explicit
   irreversible confirmation; profile deletion discloses associated documents too.
4. Submit a typed or suggested question, see submitted text, original evidence and
   check dates; no-match/error states retain the question and official advising.
   Switching profile invalidates prior answers and in-flight results.
5. BIO link says View BIO advising options (drop-in, no appointment needed), never
   Book. L&S links explain UC Berkeley/L&S scope. J-1 guidance identifies the actual
   DS-2019 sponsor; unknown/non-Berkeley campus does not imply local institution help.
6. Overview Next steps combines server task/document/change items without deriving
   new deadlines. Each entry opens its exact record; global unverified page changes
   remain identified as global even under a person filter.
7. Explicit demo shows fictional document and follow-up labels where supplied by
   the backend; removal warning includes documents and preserves real records.

### Verification and handoff

Implementation is authorized; browser/user acceptance is pending. Run JavaScript
syntax and scoped whitespace/diff checks. Do not claim the earlier reported 79-test
localization result as evidence for this new UI, nor a browser pass without testing.
Report only owned files, exact new English keys, actual checks, backend integration
and translation gaps. No additional report file is authorized.

### Implementation handoff (verified implementation; user acceptance pending)

Current integrated evidence supersedes earlier pending-browser/translation wording; original scope/history remains below.
Implemented: eight routes, metadata-only document CRUD/manual dates/native confirmation, cited local lookup, profile-safe answers and exact-record Next steps.
User/source text stays literal; allowlisted app copy is translated; suggested FAQ labels submit canonical questions. Samples include documents; profile deletion discloses them.
Translation owner completed 92 new keys: 542 keys in each English/Chinese/Vietnamese catalog; integration is complete, not pending.

Main's independent verification: macOS Darwin arm64, Node v24.21.0; implementation evidence, not user acceptance.
- After the final skip-link fix, `npm --prefix /Users/hiberkeley/Desktop/Projects/calstudent-compass-atelier/companion test` exited 0: **130 passed, 0 failed, 0 skipped**.
  Saved output: `/var/folders/wk/3yfnwgrx2qdbvr75y1kcqrx00000gn/T/qoder-cli-501/-Users-hiberkeley-Desktop-Projects/69eb45fd-6cba-4a5e-a0f4-ad2c0cdbcf1d/tasks/bamv0kiwx.output` (summary lines 139–145).
- `node --check` for app.js/locales/server/tests and scoped `git diff --check`: pass; Atelier plan/raw audits and 14/14 contrast checks: pass.
- Translation owner's 29 locale/knowledge tests passed, then integrated into the 130-test suite; earlier 15/79-test reports are historical, not final evidence.
- Backend review found two defects, now fixed/tested: PATCH/DELETE await the body before reading the current record;
  visa transitions reject incompatible I-20/DS-2019 records without mutating saved records.
- Separate frontend review: no blockers; pre-existing skip-link bug fixed and verified.

Main's actual visible in-app Browser verification (not simulated DOM evidence):
- At 652×781 CSS px, all eight routes in Chinese and Vietnamese, forms/dialogs and wrapping had no horizontal overflow.
- F-1 I-20 create/edit: manually confirmed review date, no inferred expiry; unconfirmed dates block save and retain input; Unicode/literal note preserved.
- Stopped only the owned disposable preview to induce save failure: fields retained; restart and retry succeeded.
- Native delete cancel/Escape restored focus; confirmed deletion removed only the owned QA document.
- J-1 form offered DS-2019, not I-20; Chinese/Vietnamese forms translated; native Tab stayed inside dialogs.
- Typed I-94 answer showed the exact English CBP excerpt/check date and noopener external citation; suggested FAQs matched, including a Chinese label submitting its canonical question.
- Personal OPT question returned no_match/advising, not eligibility; profile change cleared answers.
- Next steps scoped selected-person work plus explicitly global changes and focused the exact document record.
- Sample clear preserved the non-demo QA profiles/tasks/documents hash; explicit reseed restored the final presentation.
- Keyboard Enter on the skip link from Documents and Advisor preserved the route hash and focused main; final navigation had no errors/warnings (earlier network failure was intentional).
- Later, naturally 911×781 CSS px: Overview screenshot had no overflow, locally loaded Geist and one ember action.

Preview: `http://127.0.0.1:4183`, using only `/private/tmp/calstudent-atelier-preview.GvBXPXAZ` with fictional demo data.
Original port 4173/default data untouched; monitor deliberately **Not connected**.
Knowledge remains frozen reference, not comprehensive legal advice; questions are not persisted; no booking or live fetching.
Remaining: user acceptance, desktop-wide/OS accessibility modes, live-monitor end-to-end and appointment availability verification.
No 1440/1920 desktop, mobile or zoom verification is claimed; observed widths do not certify those cases.
No commit has been run; this bounded update changes only this document and reruns no application tests.

## Original restyle plan (historical scope)

## Assumption ledger

| Feature | Source | Confirmed |
| --- | --- | --- |
| Plan first, then implement on the separate design branch | owner: current restyle request | Authorized sequence; this resulting document has not had separate user review |
| Only styles.css, index.html and this plan may change | owner: bounded implementation scope | Confirmed; no behavior, API, data or dependency changes |
| Warm paper, wood, one ember action, light only | owner: supplied Atelier DNA and explicit direction | Confirmed for this restyle |
| Local Geist with local system fallbacks | owner: explicit font direction | Confirmed; font assets are supplied separately |
| Six destinations and profile switching | inherited: existing HTML and app.js | Retained under restyle authorization |
| Existing CRUD, monitoring, exports and sample controls | inherited: current application | Retained, not redesigned or certified by this work |
| Legal, sponsor, security and privacy explanations | inherited: existing interface | Retained visibly and accessibly |
| English, Simplified Chinese and Vietnamese in Settings | owner: explicit language addition | Authorized separately; another agent owns catalog/tests and main integrates; not completed here |
| Neutralize duplicate and underlying primary buttons | mine: CSS-only hierarchy using existing semantic classes | Within authorized single-accent restyle; not a separate product decision |
| Browser acceptance and localization integration | owner: main-agent responsibility | Pending main review; no browser pass claimed here |

## Journeys

1. Arrive at Overview, understand actual pending work and monitor status.
2. Choose All people or an existing person without implying authentication.
3. Open Tasks, filter/search, inspect dates and use existing add/edit/completion controls.
4. Read Change inbox, compare source text and mark a change seen, not legally verified.
5. Browse Official sources, filter scope and follow the original citation.
6. Open People, create or edit a local nickname-based planning profile.
7. Open Settings, read localhost/key/privacy explanations and use existing save/check controls.
8. Optionally try conspicuously labeled samples or remove only samples with confirmation.
9. Use the separately integrated language selector when available; no selector is invented here.

## Objects and lifecycle

| Object | Created | Shown | Edited | Removed | Value comes from |
| --- | --- | --- | --- | --- | --- | --- |
| Profile | Existing create dialog | People, switcher, task context | Existing profile dialog | Existing confirmation with associated task warning | User input and local service |
| Task/date | Existing task or checklist dialog | Overview and Tasks | Existing edit/completion controls | Existing task deletion confirmation | User-confirmed date and local record |
| Source | Existing supplied source catalog | Official sources and citations | Existing catalog/service process, not this restyle | Not offered by this UI | Existing source records |
| Page change | Existing monitoring or explicit sample flow | Inbox and Overview | Existing seen/unread control | Sample-only removal where applicable | Monitor history or labeled fictional sample |
| Connection settings | Existing Settings save | Settings and health summaries | Existing connection form | Existing explicit key-clear control | User input and service health |
| Sample records | Explicit Try demo | Persistent sample banner and item labels | Existing record controls retain sample labels | Existing sample-removal confirmation | Fictional sample fixtures |
| Calendar export | Existing export action | Browser download | Re-export after record changes | User manages downloaded file | Existing local tasks |
| Language preference | Separate authorized integration | Settings, after main integrates | Separate English/Chinese/Vietnamese selector | No removal behavior added here | Separate localization implementation |

No objects, metrics or persisted fields are introduced by the visual restyle.
Existing deletion has no Undo; retain its explicit warning. Completion can be reopened.
Failed forms retain input through existing JS; CSS must not obscure errors or retries.

## Screens

| Destination | Focal content | Leading action | Retained context |
| --- | --- | --- | --- |
| Overview | Next steps and real counts | Add task or Create profile | Monitor health, planning caveats, sample labels |
| Tasks | Confirmed task dates | Add task | Filters, checklist confirmation, calendar limitations |
| Change inbox | Page edits requiring human review | Check sources | Legal effect unverified, citations, before/after text |
| Official sources | Source titles and scope | Check sources | Link verification is not policy verification |
| People | Nicknames and planning profiles | Create profile | No authentication; J-1 sponsor and campus caveats |
| Settings | Local connection form | Save connection settings | Write-only key, localhost restriction, privacy, optional samples |

Desktop keeps a 256px sidebar and visible route labels with dark selected pills.
Constrained windows reflow all six links into wrapping navigation, never a clipped rail.
Cards and forms collapse to one column before content becomes cramped.
Long names, URLs, Chinese strings and Vietnamese labels wrap rather than forcing page overflow.

## States

- Loading: static thin status indicator plus existing readable loading text.
- Empty/onboarding: keep every action; header leads and duplicate body primary becomes neutral.
- Failure: retain global alert, retry and field errors; use ink text with semantic marker/border.
- Saving/checking: retain disabled/busy controls and existing progress wording.
- Success: keep live announcements and floating toast; do not imply legal verification.
- Completed task: retain existing completion, details, edit and reopening behavior.
- Sample data: keep banner, row labels and fictional-history caveats conspicuous.
- Dialog: keep native modality, focus handling, cancel and explicit destructive consequences.
- Modal hierarchy: underlying primary actions become neutral while dialog action leads.
- Keyboard: visible ink focus outlines, unchanged skip link and accessible control names.
- Reduced motion: all duration tokens become zero; no looping decorative animation.
- Reduced transparency/unsupported blur: floating surfaces become opaque paper.
- Increased contrast: opaque surfaces, stronger hairlines and ink labels.
- Forced colors: system surfaces, labels, outlines and selected states; no glass or shadows.

## System

- One central CSS token block reproduces the supplied palette, spacing, type, radii and motion.
- Canvas is warm paper; ordinary cards stay opaque with 16px corners and 16/24px padding.
- One ember leading action per view/active layer; text on ember is dark ink.
- Navigation selection is ink/inverse, never orange; status words are ink, colors only markers.
- Controls are 40px pills, compact actions 32px; list rows are at least 48px.
- Readable text is at least 12px; regular/medium typography and regular tabular statistics.
- Geist uses the existing local variable WOFF2; no network font request or font-file edit.
- Navigation icons use one consistent 20px, 1.5px-stroke line SVG treatment.
- Glass/24px blur, edge highlight, scrim and reserved shadow apply only to floating layers.
- No decorative gradients, fabricated charts, dark mode, timers, rewards or cloud work.
- Preserve every DOM id and six data-route links; do not edit app.js or localizations.

## Milestones

1. Save this bounded plan before CSS/HTML implementation; authorization already covers that sequence.
2. Implement the tokenized shell, six-view shared components and semantic line navigation.
3. Add constrained-width wrapping, accessible states and opaque/system-color fallbacks.
4. Run companion tests, read-only plan/contrast audits and git diff whitespace checks.
5. Hand off exact results and unverified browser cases to main; do not stage or commit.

## Open questions

No product question prevents this already-authorized restyle.
Main still needs to verify wide/half-screen layouts, all routes, modal focus and failure recovery.
Localization is separately authorized and remains an integration task, not a completed restyle claim.
CSS uses semantic existing classes and :has for accent arbitration; no app.js hook is required.
If localization adds competing save actions, main must select one primary in the active settings layer.
