# InternationalLegalTracker

**A local-first personal assistant for international students navigating CPT, OPT, J-1 Academic Training, changing immigration policies, and deadlines that cannot be missed.**

Built around a simple question: **“What changed, does it affect me, and what do I need to do next?”** Starting with **UC Berkeley**, with a roadmap to support students across the **University of California**.

> **Status: planning and foundation selection.** The upstream monitoring foundation has been cloned separately. The student dashboard, deadline engine, source integrations, and assistant described below are **proposed**, not implemented or validated. This repository currently documents the design; it is not a working immigration-advice product.

## Contents

- [The problem](#the-problem)
- [The answer: monitor, explain, calculate, confirm](#the-answer-monitor-explain-calculate-confirm)
- [Proposed architecture](#proposed-architecture)
- [Who this is for](#who-this-is-for)
- [Trust and safety requirements](#trust-and-safety-requirements)
- [What one update should do](#what-one-update-should-do)
- [A look inside](#a-look-inside)
- [Meet the components](#meet-the-components)
- [Why now](#why-now)
- [Try the monitoring foundation](#try-the-monitoring-foundation)
- [How it should work](#how-it-should-work)
- [Configuration](#configuration)
- [Tests and acceptance criteria](#tests-and-acceptance-criteria)
- [Proposed repository layout](#proposed-repository-layout)
- [Roadmap](#roadmap)
- [Sources and acknowledgments](#sources-and-acknowledgments)

## The problem

**Being an international student should not mean becoming your own full-time immigration-policy researcher.**

An internship offer is exciting until it becomes a maze of **CPT authorization, OPT filing windows, STEM OPT reporting, university procedures, and changing legal policies**. Relevant information is scattered across government websites, university pages, adviser emails, and documents. Students are left to connect those pieces themselves while studying, interviewing, and planning their future.

The hardest part is not finding another article. It is knowing **which information is current, which rules apply to your status, and which deadline is yours**.

- **Fragmented guidance:** USCIS, DHS, the Department of State, and campus offices publish different kinds of information in different places.
- **High-stakes deadlines:** Missing an applicable filing or reporting requirement can affect employment authorization or immigration status.
- **Policy uncertainty:** A headline about a proposed change is not the same as a rule already in effect. An updated webpage is not automatically a change in law.
- **Personal context matters:** Program dates, authorization dates, student category, campus procedures, and the actual J-1 sponsor can change the next step.
- **F-1 and J-1 are different:** **CPT and OPT are F-1 pathways. J-1 students need a separate Academic Training workflow**, not a renamed OPT checklist.
- **Privacy matters:** Students should not need to upload passports, SEVIS identifiers, or immigration documents to a cloud chatbot just to organize dates.

**The pain is constant uncertainty: “Did something change? Did I miss a deadline? Am I looking at the right rule?”**

## The answer: monitor, explain, calculate, confirm

InternationalLegalTracker proposes a **source-backed policy inbox and a personal deadline timeline**, with a local assistant to explain the evidence.

1. **Monitor official sources.** Watch a curated set of government and university pages, preserve snapshots, and record meaningful differences.
2. **Explain what changed.** Produce a plain-language summary with source links, supporting excerpts, timestamps, and a clearly labeled publication type.
3. **Calculate from reviewed rules.** Use deterministic code, versioned rules, and confirmed profile inputs to produce candidate deadlines. **The language model does not invent filing dates.**
4. **Ask for confirmation.** Keep uncertain applicability, conflicting guidance, and proposed rule changes in a review queue. The student confirms their information and consults the appropriate adviser when needed.
5. **Keep the next action visible.** Show upcoming tasks, configurable reminders, and source freshness without silently rewriting an existing deadline.

**Evidence is the input. AI explains it. Reviewed rules calculate dates. You confirm the next action.**

## Proposed architecture

**One linear flow, three stages.** Proposed design, not yet implemented.

```mermaid
flowchart LR
    INPUT["INPUT<br/>Official updates + student profile"] --> AGENT["AI AGENT WORK<br/>Compare · explain · suggest"]
    AGENT --> OUTPUT["OUTPUT<br/>Cited updates + personal tasks"]
```

- **Input:** government/Berkeley source changes, confirmed F-1 or J-1 context, and reviewed deadline rules.
- **Work:** the monitor captures evidence; AI explains its relevance; the backend validates references and independently calculates dates from approved rules.
- **Output:** **what changed, what may affect you, and what to do next**—with citations, supported deadlines or review notices, and reminders after confirmation.

**AI explains. Rules calculate. You confirm.** AI cannot activate rules or invent filing dates; F-1 and J-1 workflows stay separate.

<details>
<summary>Expand implementation details, technology, and safeguards</summary>

### Processing inside the three stages

1. **Collect:** Changedetection.io saves snapshots and diffs; FastAPI deduplicates changes and preserves source URLs, excerpts, and check timestamps.
2. **Explain:** an optional local Ollama model receives evidence and minimal student context, then drafts a cited summary, possible relevance, and next steps.
3. **Validate and calculate:** the backend checks references and required fields. The deadline engine uses **original confirmed profile facts + active reviewed rules**, never model-generated dates. Unresolved requirements produce a review notice, not a new deadline.
4. **Present and confirm:** React shows the update, task, calculation provenance, and source freshness. Student confirmation activates reminders; calendar export is an explicit choice. No automatic filings or work authorization.

### Proposed technology

| Responsibility | Technology |
|---|---|
| Monitor public sources and preserve evidence | Changedetection.io REST API |
| Ingest, validate, calculate dates, and schedule reminders | Python + FastAPI + reviewed deterministic rules |
| Explain evidence locally | Optional Ollama |
| Store profile, evidence references, tasks, and confirmations | SQLite, alongside the monitor's own datastore |
| Show updates and timeline | React + TypeScript |
| Deliver agreed reminders | Local scheduler + optional calendar export |

**Safety boundaries:** citation checks do not prove legal correctness. Possible policy changes require human rule review; existing confirmed tasks are never silently overwritten. J-1 uses Academic Training rules and the actual sponsor's procedures, not F-1 OPT rules.

**Availability:** if AI fails or is disabled, monitoring, approved-rule calculations, and existing reminders continue with a “summary unavailable” label. Internet is required to fetch sources; a sleeping laptop cannot monitor continuously. Show stale checks and catch up on resume.

**Privacy:** keep profile data local and upstream monitor changes minimal. Calendar exports or external notifications can move information outside the app and require explicit user choice.

</details>

## Who this is for

| Student context | Initial planned workflow | Important boundary |
|---|---|---|
| **F-1: CPT** | Authorization preparation, campus request tasks, and confirmed employment dates | A reminder or checklist is not authorization to begin work |
| **F-1: OPT** | Program-end planning, filing-window tracking, and personal task reminders | Applicability depends on reviewed rules and the student's actual circumstances |
| **F-1: STEM OPT** | Extension preparation and applicable reporting or evaluation reminders | The app must not assume STEM eligibility from a degree label alone |
| **J-1: college/university students** | Separate Academic Training preparation, authorization, and reporting tasks | Route to the **actual DS-2019 program sponsor**, which may not be the university |

**Berkeley first, not Berkeley-affiliation assumed.** UC Berkeley is the first intended campus source package, not a claim that every user attends Berkeley or is sponsored by Berkeley.

Support for the broader University of California should reuse federal-source ingestion while adding **campus-specific sources, procedures, calendars, and review**. Berkeley's internal deadlines must not be copied to every UC campus. J-1 scholar, intern, and other exchange-visitor categories are outside the initial student workflow.

## Trust and safety requirements

These are **design requirements to implement and test**, not guarantees the current repository already enforces.

| Requirement | Planned enforcement |
|---|---|
| **No invented legal deadlines** | Only reviewed rule versions and confirmed inputs may produce calculated dates; missing inputs block calculation |
| **Every date is explainable** | Store the source, supporting excerpt, rule version, relevant dates, inputs, calculation, and confirmation state |
| **A proposal is not current law** | Label proposed rules, final rules, notices, agency guidance, and campus procedures separately; record publication and effective dates independently |
| **No silent deadline changes** | Preserve prior versions and require explicit review before activating rule changes or replacing confirmed tasks |
| **AI cannot hide the evidence** | Keep detected changes available even if a model labels them irrelevant or fails to summarize them |
| **Uncertainty stays visible** | Conflicting sources, unclear applicability, litigation-related changes, and stale checks enter a needs-review state |
| **F-1 and J-1 stay separate** | Scope each rule to the relevant student category, campus, sponsor, and conditions |
| **Minimal personal data** | Start with a local profile and dates; do not require passports, SEVIS numbers, or document uploads |
| **Downloaded content is untrusted** | Treat source text as data, not instructions; restrict model tools and validate configured public-source URLs |
| **No automatic legal actions** | No government submissions, campus portal logins, or claims of work authorization |

A summary is not a legal determination. **Confirm important decisions with your Designated School Official (DSO), the appropriate J-1 sponsor adviser, or qualified immigration counsel.** University guidance supplements applicable federal requirements; it does not replace them.

## What one update should do

The following is a **proposed demo scenario**, not a report of an actual policy change.

1. A monitored government or Berkeley page changes.
2. The monitor saves the new snapshot and its difference from the previous version.
3. The companion service creates one evidence-linked update, rather than duplicating the same event on every poll.
4. The student sees **what changed**, the original text, when it was checked, and whether the document is a proposal, an effective rule, guidance, or a university procedure.
5. The assistant explains possible relevance to the selected student workflow, explicitly marking uncertainty.
6. If a deadline rule may be affected, the app opens a review item. **It does not automatically turn model-extracted text into a new rule.**
7. After the rule is reviewed and required profile inputs are confirmed, the app shows any proposed task changes and asks the student to confirm them.

Success means a student can answer **“What happened, what evidence supports it, and what should I verify next?”** without searching across a dozen tabs.

## A look inside

Three proposed screens keep the experience focused:

- **Today:** upcoming deadlines, unfinished tasks, confirmation requests, and monitoring-health warnings.
- **Policy updates:** source-linked changes with publication type, relevant dates, before/after evidence, and review status.
- **My timeline:** confirmed personal dates, candidate filing windows, school/sponsor tasks, completed actions, and calendar export.

A policy card should answer **what changed and why it might matter**. A deadline card should answer **which date, calculated from what, and what action is required**. Screenshots will be added after a working interface exists.

## Meet the components

These are bounded responsibilities, **not a requirement to build a complex multi-agent system**.

| Component | May do | Must not do |
|---|---|---|
| Source monitor | Fetch allowlisted public pages and preserve history | Treat a fetch failure as proof that nothing changed |
| Evidence ingestor | Deduplicate updates and attach source metadata | Present an unverified classification as settled legal applicability |
| Local explanation assistant | Summarize retrieved evidence and draft questions for an adviser | Invent citations, grant authorization, or activate deadline rules |
| Deadline engine | Calculate from reviewed rules and confirmed profile facts | Guess missing dates or apply an F-1 rule to a J-1 student |
| Student dashboard | Request confirmation and show tasks, evidence, and health | Hide uncertainty or overwrite a confirmed timeline silently |
| Student and qualified advisers | Confirm facts and resolve case-specific questions | Be replaced by an automated legal conclusion |

## Why now

Website monitoring already provides much of the infrastructure needed to notice changes. Local models can make dense text easier to read, but **fluent explanations are not enough when a missed deadline can affect a student's ability to work or maintain status**.

The opportunity is to connect **reliable evidence, personal context, reviewed deadline logic, and visible human confirmation** in one small, privacy-conscious assistant.

## Try the monitoring foundation

**There is no runnable InternationalLegalTracker application yet.** The following evaluates the upstream monitor only; it does not install student rules, Berkeley sources, a dashboard, or reminders.

Prerequisites: Git and a running Docker installation. Run this in a separate working directory, outside this repository. These setup commands have not been runtime-tested as part of this documentation work.

```sh
git clone --depth 1 --branch 0.71.1 \
  https://github.com/dgtlmoon/changedetection.io.git changedetection-foundation

docker build --tag internationallegaltracker-monitor:0.71.1 ./changedetection-foundation

docker run --detach \
  --name internationallegaltracker-monitor \
  --publish 127.0.0.1:5050:5000 \
  --volume internationallegaltracker-monitor-data:/datastore \
  --env DISABLE_VERSION_CHECK=true \
  --env LLM_FEATURES_DISABLED=true \
  --restart unless-stopped \
  internationallegaltracker-monitor:0.71.1
```

Open `http://127.0.0.1:5050`, set an application password, and add a public source manually. The port is bound to localhost, and AI features are disabled in this foundation-only example. Model setup and student-specific integration remain future work.

The source checkout is pinned to upstream release `0.71.1`; that does not make all transitive dependencies immutable or remove the need to review future security updates. Do not expose the prototype directly to the internet.

## How it should work

### One pipeline, separate responsibilities

**Input → prepare evidence → AI explanation → backend validation → rule-based calculation → student-facing output → confirmed reminders.**

A new source snapshot or a confirmed profile change can initiate processing. A routine reminder uses an already-confirmed task and does not need a new AI call or source change. SQLite stores the processing record, evidence references, rule versions, tasks, and confirmations across these steps; it is shared local storage, not a separate agent.

The **policy card** comes from preserved evidence and a clearly labeled explanation. The **deadline card** comes only from original profile facts and reviewed rules. They appear together in the output, but **an AI explanation is never the source of a filing date**.

A possible rule change is an unresolved review item, not an automatic loop that rewrites the rules. Human approval of a new rule version starts a subsequent calculation; confirmed task changes still require student confirmation.

### Sources and authority

Start with a small, reviewed set of public sources:

- **USCIS:** F-1 practical-training guidance and relevant policy-manual content.
- **DHS / SEVP / Study in the States:** student-status and reporting guidance.
- **Department of State / BridgeUSA:** the relevant J-1 student category and sponsor framework.
- **Federal Register:** relevant proposed and final rule publications, with effective dates distinguished from publication dates.
- **Berkeley International Office:** campus procedures, CPT/OPT/STEM OPT pages, J-1 Academic Training, and policy updates.
- **The student's actual J-1 sponsor:** sponsor-specific requirements where the sponsor is not Berkeley.

A selected watch list is **not exhaustive coverage of immigration law**. Prefer official feeds or APIs where available, respect access policies and rate limits, and surface blocked or failed fetches rather than bypassing access controls. Legal changes, court orders, and individual circumstances may require professional review beyond page monitoring.

### Local data and reminders

The proposed local records are sources, snapshots, policy updates, student profiles, rule versions, tasks, confirmation history, and reminder deliveries. Public evidence and personal profile data should be separated so summaries need not receive personal identifiers.

Start with **one student per local installation**. F-1 and J-1 support does not imply a shared multi-user database; separate users should use separate local data stores until access controls are deliberately designed.

Store date-only deadlines separately from event timestamps, preserve the applicable timezone, and define business-day handling in each reviewed rule. Use configurable advance reminders and stable task identifiers so retries do not send duplicate alerts. Monitor both delivery failures and the age of the latest successful source check.

## Configuration

The following settings are **planned concepts**, not environment variables or configuration files that already exist.

| Setting | Initial design |
|---|---|
| Student category | Explicit F-1 or J-1 college/university student selection |
| Campus | UC Berkeley first; other campuses unavailable until their sources and procedures are reviewed |
| Program sponsor | Explicit J-1 sponsor selection; do not infer it from campus |
| Profile dates | Manually entered and confirmed; no document upload required |
| Watch list | Curated official public URLs, tagged by authority and topic |
| Check interval | Configurable and conservative, subject to source access policies |
| Timezone | Student preference plus each rule's applicable date/time semantics |
| AI | Optional local endpoint; monitoring and deadline logic must work without it |
| Reminders | Configurable lead times, local delivery first, explicit calendar export |
| Network access | Localhost application access; outbound requests only for configured monitoring and explicitly enabled integrations |

## Tests and acceptance criteria

**No application tests or pass counts are claimed yet.** The MVP should meet these criteria before students rely on its organizational features:

- [ ] A simulated source change creates an update with an original URL, snapshot, diff, and last-successful-check timestamp.
- [ ] Reprocessing the same snapshot does not duplicate policy updates or reminders.
- [ ] A proposed rule is never displayed as an already-effective requirement merely because it was published.
- [ ] Reviewed deadline fixtures cover date boundaries, missing inputs, timezone handling, and rule-specific business days or holidays.
- [ ] F-1 rules never run for a J-1 profile; a non-Berkeley sponsor does not inherit Berkeley sponsor procedures.
- [ ] A rule update preserves previous calculations and cannot silently replace a confirmed task.
- [ ] Unsupported questions, conflicting evidence, and stale sources remain visibly unresolved.
- [ ] Model failure or disabled AI does not stop monitoring or deterministic deadline calculations.
- [ ] Untrusted source text cannot change rules, trigger filings, or invoke privileged tools.
- [ ] Restarting after sleep shows missed-check warnings and resumes work without claiming continuous coverage.
- [ ] The dashboard's main flow is browser-tested with synthetic F-1 and J-1 profiles before any real personal data is used.

## Proposed repository layout

Only this README is being established here. **The directories below are a proposed implementation layout, not existing code.** Keep the upstream monitor as an external service rather than copying its source into the student app.

```text
InternationalLegalTracker/
├── README.md
├── apps/
│   └── web/                 React dashboard
├── services/
│   └── api/                 FastAPI ingestion, profile, tasks, and reminder worker
├── rules/                   Reviewed, versioned deadline rules
├── sources/                 Curated government, campus, and sponsor registries
└── tests/                   Synthetic evidence, deadline fixtures, integration tests

External service: Changedetection.io with its own persistent datastore
Local application state: SQLite and private runtime data, excluded from Git
```

## Roadmap

### Foundation and design

- [x] Select Changedetection.io as the monitoring foundation and clone upstream release `0.71.1` separately.
- [x] Define separate F-1 and J-1 student workflows, a Berkeley-first scope, and the proposed architecture.
- [x] Document the problem, safety boundaries, and implementation plan.

### Hackathon MVP target: approximately two focused build days

This is a prototype target, **not a production-readiness promise**. If source access or rule review takes longer, reduce the demo scope rather than weakening safeguards.

- [ ] Connect the companion service to the monitor and seed a small reviewed Berkeley/government watch list.
- [ ] Build the three dashboard screens with synthetic F-1 and J-1 profiles.
- [ ] Implement a small set of reviewed deadline rules with complete input and source provenance.
- [ ] Add task confirmation, local reminders, and calendar export.
- [ ] Add optional local summaries that link back to evidence.
- [ ] Demonstrate one simulated policy change and one explained personal reminder; run the acceptance tests.

### After the demo

- [ ] Review the source selection and rule assumptions with appropriate student advisers or qualified counsel.
- [ ] Strengthen monitoring-health reporting, delivery retries, private-data handling, backups, and local access controls.
- [ ] Add other UC campuses individually, with verified sources and campus-specific procedures.
- [ ] Evaluate optional always-on, user-controlled hosting for students who need checks while their laptop is asleep.

## Sources and acknowledgments

### Official starting sources

These links are starting points for source review, not a claim that monitoring or a legal ruleset is already configured.

- [USCIS: Optional Practical Training for F-1 Students](https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students)
- [USCIS: STEM OPT Extension](https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-extension-for-stem-students-stem-opt)
- [USCIS Policy Manual: Practical Training](https://www.uscis.gov/policy-manual/volume-2-part-f-chapter-5)
- [Department of State: College and University Student Program](https://j1visa.state.gov/programs/college-and-university-student)
- [Berkeley International Office: CPT](https://internationaloffice.berkeley.edu/students/employment/cpt)
- [Berkeley International Office: OPT](https://internationaloffice.berkeley.edu/students/employment/opt)
- [Berkeley International Office: STEM OPT](https://internationaloffice.berkeley.edu/students/employment/stemopt)
- [Berkeley International Office: J-1 Academic Training](https://internationaloffice.berkeley.edu/students/employment/at)
- [Berkeley International Office: Immigration Policy Updates](https://internationaloffice.berkeley.edu/immigration/policy-updates)

### Open-source foundation and README inspiration

- [Changedetection.io](https://github.com/dgtlmoon/changedetection.io): selected monitoring foundation, distributed upstream under Apache-2.0. Its license does not automatically license this project's future code.
- [Luyten Hackathon README](https://github.com/samueldotrung03/luyten_Hackathon): structural inspiration for the problem-first narrative, architecture, trust boundaries, workflow, setup, tests, and roadmap. Its financial workflows, screenshots, and test claims are not features of this project.

**Independent student project. Not affiliated with or endorsed by UC Berkeley, the University of California, or any government agency. This is an organizational and informational aid, not legal advice, a government service, or a substitute for a DSO, J-1 sponsor, or qualified immigration counsel.**
