# Cal Student Compass — Atelier restyle and local planning extension

## Newly authorized extension (current request; plan recorded before implementation)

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
