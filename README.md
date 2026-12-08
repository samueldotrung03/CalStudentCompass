# Cal Student Compass

**A local-first personal assistant for international students navigating CPT, OPT, J-1 Academic Training, changing immigration policies, and deadlines that cannot be missed.**

Built around a simple question: **“What changed, does it affect me, and what do I need to do next?”** Explain the answer in **simple, friendly English, Chinese (中文), or Vietnamese (Tiếng Việt)**—not another wall of legal language. Starting with **UC Berkeley**, with a roadmap to support students across the **University of California**.

> **Status:** This repository includes the local companion, an Electron desktop shell, and the [Canvas landing page](landing/student-compass-landing.canvas.tsx). The companion can connect to [Changedetection.io](https://github.com/dgtlmoon/changedetection.io), which runs as a separate service. The design below describes the broader roadmap for policy monitoring, deadline planning, and language support.

To run the web companion with Node.js 24 or later, use `npm --prefix companion start` and open [the local companion](http://127.0.0.1:4173). To run the desktop app, use `npm --prefix companion/desktop ci` followed by `npm --prefix companion/desktop start`.

## Contents

- [The problem](#the-problem)
- [The answer: monitor, explain, calculate, confirm](#the-answer-monitor-explain-calculate-confirm)
- [Proposed architecture](#proposed-architecture)
- [Who this is for](#who-this-is-for)
- [Trust and safety requirements](#trust-and-safety-requirements)
- [What one update should do](#what-one-update-should-do)
- [A look inside](#a-look-inside)
- [Meet the agents](#meet-the-agents)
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

- **Language barriers:** Even when students find the correct page, dense legal English can make it hard to understand what to do. **Translation alone is not enough; students need a simple, friendly explanation.**
- **Fragmented guidance:** USCIS, DHS, the Department of State, and campus offices publish different kinds of information in different places.
- **High-stakes deadlines:** Missing an applicable filing or reporting requirement can affect employment authorization or immigration status.
- **Policy uncertainty:** A headline about a proposed change is not the same as a rule already in effect. An updated webpage is not automatically a change in law.
- **Personal context matters:** Program dates, authorization dates, student category, campus procedures, and the actual J-1 sponsor can change the next step.
- **F-1 and J-1 are different:** **CPT and OPT are F-1 pathways. J-1 students need a separate Academic Training workflow**, not a renamed OPT checklist.
- **Privacy matters:** Students should not need to upload passports, SEVIS identifiers, or immigration documents to a cloud chatbot just to organize dates.

**The pain is constant uncertainty: “Did something change? Did I miss a deadline? Am I looking at the right rule?”**

## The answer: monitor, explain, calculate, confirm

Cal Student Compass proposes a **source-backed policy inbox and a personal deadline timeline**, with a local assistant to explain the evidence.

1. **Monitor official sources.** Watch a curated set of government and university pages, preserve snapshots, and record meaningful differences.
2. **Explain it in your language.** A **Policy Reader agent** identifies what changed and its possible relevance. A **Student Language Guide agent** turns the checked result into short, friendly **English, Chinese, or Vietnamese**, keeping source links, dates, conditions, and uncertainty intact.
3. **Calculate from reviewed rules.** Use deterministic code, versioned rules, and confirmed profile inputs to produce candidate deadlines. **The language model does not invent filing dates.**
4. **Ask for confirmation.** Keep uncertain applicability, conflicting guidance, and proposed rule changes in a review queue. The student confirms their information and consults the appropriate adviser when needed.
5. **Keep the next action visible.** Show upcoming tasks, configurable reminders, and source freshness without silently rewriting an existing deadline.

**Evidence is the input. AI explains it. Reviewed rules calculate dates. You confirm the next action.**

## Proposed architecture

**Three stages. One job per agent. One clear handoff at a time.** Proposed design, not yet implemented.

```mermaid
flowchart LR
    INPUT["INPUT<br/>Official updates + student context"] --> AGENTS["SPECIALIST AGENTS<br/>Read → check → plan → explain"]
    AGENTS --> OUTPUT["OUTPUT<br/>Friendly updates + tasks<br/>English · 中文 · Tiếng Việt"]
```

- **Input:** government/Berkeley updates, confirmed F-1 or J-1 facts, reviewed deadline rules, and your **preferred language**.
- **Agent work:** each task has a separate owner—**Source Watcher → Policy Reader → Evidence Checker → Deadline Planner → Student Language Guide → Output Checker**. A **Reminder agent** delivers alerts only after student confirmation.
- **Output:** **what changed → what it may mean for you → what to do next**, explained in simple, friendly **English, Chinese, or Vietnamese**, with original sources and confirmed reminders.

**AI reads and explains. Code checks and calculates. You confirm.** “Agent” means a focused worker with its own input and output—not necessarily a separate AI model or server. Only the Policy Reader and Student Language Guide require a language model.

<details>
<summary>Expand: each agent's input, job, output, and safeguards</summary>

### Agent-by-agent handoffs

| Agent | Runs with | Input | One clear job | Output |
|---|---|---|---|---|
| **1. Source Watcher** | Code: Changedetection.io + ingestion worker | Curated source URLs and previous snapshots | “Tell us which official pages changed.” | Deduplicated evidence package: snapshots, diff, source links, and fetch health |
| **2. Policy Reader** | AI | Original evidence and minimal student context | “Explain what changed, who it might affect, and what is unclear.” | Draft findings with citations, possible relevance, and questions for review |
| **3. Evidence Checker** | Code | Draft findings and original evidence | “Check the references and flag incomplete or uncertain claims.” | Findings with explicit check/review status; no legal-correctness guarantee |
| **4. Deadline Planner** | Deterministic code | Original confirmed profile facts and active reviewed rules—not AI-generated dates | “Calculate supported dates and identify missing information.” | Candidate tasks with rule/source provenance, or a needs-review result |
| **5. Student Language Guide** | AI | Checked findings, candidate tasks, evidence, and chosen language | “Explain this like a helpful student adviser: short sentences, clear terms, friendly tone.” | Simple English, Chinese, or Vietnamese explanation and checklist |
| **6. Output Checker** | Code | Localized draft and canonical dates, links, and review status | “Make sure the draft did not alter protected fields.” | Publishable card or a blocked draft labeled for review |
| **7. Reminder** | Code: scheduled worker | Student-confirmed tasks and reminder preferences | “Remind the student when an agreed task is approaching.” | Local alert or explicitly requested calendar export, with delivery status |

The **FastAPI orchestrator** runs these workers in order, stores their results locally, and hands each output to the next worker. Each worker owns one task; there is no need for seven servers or seven models. Original evidence, profile facts, and reviewed rules remain separate from generated text throughout. Publishing to the dashboard happens after the Output Checker; the Reminder agent waits for student confirmation.

**Translation is more than swapping words.** The Student Language Guide explains CPT, OPT, STEM OPT, and Academic Training in everyday language while retaining the original terms. It must not turn “may” into “must,” a proposal into an active rule, or uncertainty into a promise. Canonical dates, links, identifiers, and review labels stay in structured fields; the Output Checker rejects altered fields. Those checks **cannot prove semantic or legal accuracy**: representative translations need bilingual human review, and every language retains access to the original English source. Label localized explanations as AI-generated, not official translations.

### Example of student-friendly wording

Illustrative wording only, **not an actual policy update or legal instruction**:

| Language | Message |
|---|---|
| **English** | “This page has changed. Before changing your plan, check the update with your school's international student adviser.” |
| **中文** | “这个页面有更新。调整计划前，请先向学校的国际学生顾问确认。” |
| **Tiếng Việt** | “Trang này đã được cập nhật. Trước khi đổi kế hoạch, hãy xác nhận với cố vấn sinh viên quốc tế của trường.” |

### Proposed technology

| Responsibility | Technology |
|---|---|
| Monitor public sources and preserve evidence | Changedetection.io REST API |
| Ingest, validate, calculate dates, and schedule reminders | Python + FastAPI + reviewed deterministic rules |
| Read policy changes, then simplify and translate checked results | Two agent roles using an optional local Ollama model |
| Store profile, evidence references, tasks, and confirmations | SQLite, alongside the monitor's own datastore |
| Show updates and timeline | React + TypeScript |
| Deliver agreed reminders | Local scheduler + optional calendar export |

**Safety boundaries:** citation checks do not prove legal correctness. Possible policy changes require human rule review; existing confirmed tasks are never silently overwritten. J-1 uses Academic Training rules and the actual sponsor's procedures, not F-1 OPT rules.

**Availability:** if either AI role fails or is disabled, monitoring, approved-rule calculations, and existing reminders continue. Label a missing summary or translation as unavailable and retain the original evidence; do not silently substitute another language. Internet is required to fetch sources; a sleeping laptop cannot monitor continuously. Show stale checks and catch up on resume.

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
| **Simpler language must not change the meaning** | Preserve dates, conditions, uncertainty, and original citations across English, Chinese, and Vietnamese; label explanations as AI-generated, not official translations, and require bilingual review of test examples |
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
5. The Policy Reader drafts possible relevance to the selected student workflow. After backend checks, the Student Language Guide explains it in the student's selected **English, Chinese, or Vietnamese**, keeping uncertainty and links to the original evidence.
6. If a deadline rule may be affected, the app opens a review item. **It does not automatically turn model-extracted text into a new rule.**
7. After the rule is reviewed and required profile inputs are confirmed, the app shows any proposed task changes and asks the student to confirm them.

Success means a student can answer **“What happened, what evidence supports it, and what should I verify next?”** without searching across a dozen tabs.

## A look inside

Three proposed screens keep the experience focused:

- **Today:** upcoming deadlines, unfinished tasks, confirmation requests, and monitoring-health warnings.
- **Policy updates:** source-linked changes with publication type, relevant dates, before/after evidence, and review status.
- **My timeline:** confirmed personal dates, candidate filing windows, school/sponsor tasks, completed actions, and calendar export.

A policy card should answer **what changed and why it might matter**. A deadline card should answer **which date, calculated from what, and what action is required**. Plan a language selector for **English / 中文 / Tiếng Việt**, with simple labels, friendly messages, and access to original English sources. Changing language must not change the student's deadlines or confirmation state. Screenshots will be added after a working interface exists.

## Meet the agents

**Two AI agents:** the **Policy Reader** understands the update; the **Student Language Guide** explains the checked result in friendly English, Chinese, or Vietnamese.

**Five code-based agents:** the **Source Watcher** collects evidence, **Evidence Checker** checks references, **Deadline Planner** calculates dates, **Output Checker** checks protected fields, and **Reminder** delivers agreed alerts. Their exact inputs and outputs are in the expandable architecture table above.

**One human boundary:** students confirm facts and actions; DSOs, J-1 sponsors, and qualified counsel resolve individual legal questions. No agent grants work authorization, silently changes a confirmed deadline, or approves a new legal rule.

## Why now

Website monitoring already provides much of the infrastructure needed to notice changes. Local models can make dense text easier to read, but **fluent explanations are not enough when a missed deadline can affect a student's ability to work or maintain status**.

The opportunity is to connect **reliable evidence, personal context, reviewed deadline logic, and visible human confirmation** in one small, privacy-conscious assistant.

## Try the monitoring foundation

**There is no runnable Cal Student Compass application yet.** The following evaluates the upstream monitor only; it does not install student rules, Berkeley sources, a dashboard, or reminders.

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

**Input → Source Watcher → Policy Reader → Evidence Checker → Deadline Planner → Student Language Guide → Output Checker → dashboard → student confirms → Reminder.**

A new source snapshot or a confirmed profile change can initiate processing. A routine reminder uses an already-confirmed task and does not need a new AI call or source change. SQLite stores the processing record, evidence references, rule versions, tasks, and confirmations across these steps; it is shared local storage, not a separate agent.

The **policy card** comes from preserved evidence and a clearly labeled explanation. The **deadline card** comes only from original profile facts and reviewed rules. The Student Language Guide changes how the result is explained, **not its dates, conditions, source links, or review status**. Both cards use the student's selected language, but **an AI explanation or translation is never the source of a filing date**.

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
| Language | Student-selected English / 中文 / Tiếng Việt for interface labels, explanations, checklists, and reminders; never inferred from nationality |
| AI | Policy Reader and Student Language Guide are separate roles that can share one optional local endpoint; code-based agents must work without AI |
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
- [ ] Each agent has a defined input/output contract; an invalid result is retained with failure status and never treated as a successful handoff.
- [ ] Failure of either AI agent does not stop monitoring, deterministic deadline calculations, or existing reminders; unavailable explanations/translations are clearly labeled.
- [ ] English, Chinese, and Vietnamese views preserve the same canonical dates, citations, conditions, and review status; switching language changes no tasks or confirmations.
- [ ] Bilingual reviewers check representative translations for negation, “may” versus “must,” proposed versus effective changes, and a simple, friendly tone; automated field checks alone are not proof of meaning.
- [ ] The Student Language Guide receives checked findings and rule-calculated date fields, never authority to create requirements or edit active rules.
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
- [ ] Define separate input/output contracts for each agent and wire their sequential handoffs in FastAPI.
- [ ] Add the Policy Reader and Student Language Guide as separate local AI roles; deliver simple, friendly English, Chinese, and Vietnamese with source links and protected facts.
- [ ] Localize interface labels, checklists, and reminder templates; review representative translations with bilingual speakers.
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
