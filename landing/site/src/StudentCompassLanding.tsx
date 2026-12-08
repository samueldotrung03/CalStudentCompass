import { useEffect, useRef, useState } from "react";

type Visa = "F-1" | "J-1";
type View = "plan" | "changes";
type FlowPhase = "idle" | "input" | "reader" | "explainer" | "output" | "done";
type AnimatedFlowPhase = Exclude<FlowPhase, "idle" | "done">;

const nextFlowPhase: Record<AnimatedFlowPhase, FlowPhase> = {
  input: "reader",
  reader: "explainer",
  explainer: "output",
  output: "done",
};

const flowSteps = [
  { phase: "input", label: "Student", title: "Share the plan", description: "Winter family visit and proposed internship start." },
  { phase: "reader", label: "Source-checking agent", title: "Find relevant guidance", description: "Match the question to Berkeley’s travel and CPT pages." },
  { phase: "explainer", label: "Planning agent", title: "Build a student checklist", description: "Use those sources to draft separate travel and internship steps." },
  { phase: "output", label: "Student review", title: "Review the plan", description: "Preview the reminder and take your question to Berkeley." },
] as const satisfies ReadonlyArray<{ phase: AnimatedFlowPhase; label: string; title: string; description: string }>;

type EvidenceMode = "official" | "question-only";
type Language = "en" | "zh-Hans" | "vi";

const flowMessages: Record<FlowPhase, string> = {
  idle: "Choose Run demo to follow the student’s plan.",
  input: "Step 1 of 4 · Reading the student’s question",
  reader: "Step 2 of 4 · The source-checking agent looks up Berkeley guidance",
  explainer: "Step 3 of 4 · The planning agent turns the findings into tasks",
  output: "Step 4 of 4 · Preparing the reminder and advising question",
  done: "Demo complete. The sample plan is ready.",
};

const cptUrl = "https://internationaloffice.berkeley.edu/students/employment/cpt";
const travelUrl = "https://internationaloffice.berkeley.edu/immigration/entry-us-travel-and-re-entry";
const academicCalendarUrl = "https://www.registrar.berkeley.edu/wp-content/uploads/UCB_AcademicCalendar_2026-27_a11y.pdf";
const academicDates = [
  { label: "Spring semester ends", date: "2027-05-14", display: "May 14, 2027" },
  { label: "Summer Session A begins", date: "2027-05-24", display: "May 24, 2027" },
  { label: "Summer Session B begins", date: "2027-06-07", display: "June 7, 2027" },
];
const appScreens = [
  { image: "overview", title: "Overview", description: "The student’s upcoming tasks and workspace at a glance." },
  { image: "planner", title: "Tasks", description: "Reminders for winter travel, advising, and the proposed internship." },
  { image: "documents", title: "Documents", description: "Review dates for I-20, passport, and I-94 records." },
  { image: "sources", title: "Official sources", description: "Government and Berkeley references in the app’s source library." },
];
const setupScreens = [
  { image: "setup-language", title: "Language", description: "Choose the app language and the language for reminders." },
  { image: "setup-person", title: "Student profile", description: "Select a profile or create one for your travel and study plans." },
  { image: "setup-connections", title: "Connections", description: "Explore optional calendar and AI helper connections." },
  { image: "setup-notifications", title: "Notifications", description: "Choose whether to receive reminders and set a preferred time." },
];
const bioAdvisingUrl = "https://internationaloffice.berkeley.edu/students/student-services";
const projectRepositoryUrl = "https://github.com/samueldotrung03/CalStudentCompass";
const surveyUrl = "https://stopaapihate.org/wp-content/uploads/2025/12/25-SAH-IntlStudents-DataBrief-F-2-1.pdf";

const surveyStory = [
  { value: "90%", label: "At least moderately fearful about visa status", heading: "A trip home can raise a dozen questions.", story: "Our sample student wants to visit their parents in China over winter break. Before they leave, they want to know which documents to check." },
  { value: "81%", label: "Reported negative physical or mental health impacts", heading: "Uncertainty follows students into the semester.", story: "The same student is planning a June internship. Compass puts travel preparation and work authorization into separate steps they can review with Berkeley." },
  { value: "87", label: "International students surveyed", heading: "Start with one student's plan.", story: "The survey heard from 87 students. In our prototype, one student can follow official updates, add their own dates, and keep the next question handy." },
  { value: "36", label: "U.S. colleges represented", heading: "Start at Berkeley, with the right source.", story: "The survey covered 36 colleges. Compass starts with Berkeley’s travel and CPT guidance, so a student knows where to confirm each step." },
] as const;

const scenario = {
  question: "I’m visiting my parents in China over winter break. I’m also hoping to start an internship around June 1, 2027. What should I check before I leave and before I start work?",
  cptDate: "2027-06-01",
  travelCheckDate: "2026-12-15",
};

const explanationCopies = {
  en: {
    name: "English",
    travel: "Before your trip to China, check that your passport and F-1 visa will be valid when you return. Review the travel signature on your I-20 and bring proof of current or next-term enrollment. Check Berkeley’s current travel advisory before leaving.",
    work: "Ask your academic adviser which CPT course or degree requirement applies to the internship and confirm the June 1 target with Berkeley International Office. Submit your complete CPT request at least two weeks ahead, as Berkeley advises. Start only once you have your CPT-authorized I-20 and the authorized start date has arrived.",
    question: "Which documents should I check before traveling, and which CPT term and course fit my proposed June 1 start?",
  },
  "zh-Hans": {
    name: "中文（简体）",
    travel: "去中国前，请确认返美当天护照和 F-1 签证仍然有效。检查 I-20 上的旅行签字，并带上本学期或下学期的注册证明。出发前查看伯克利最新的旅行提示。",
    work: "请学业顾问确认适用的 CPT 课程或学位要求，并向伯克利国际办公室确认拟定的 6 月 1 日开始日期。按伯克利的指引，至少提前两周提交完整申请。收到带有 CPT 授权的 I-20 后，等到授权开始日期再上班。",
    question: "旅行前需要核对哪些文件？如果我希望 6 月 1 日开始实习，应选择哪个 CPT 学期和课程？",
  },
  vi: {
    name: "Tiếng Việt",
    travel: "Trước chuyến đi Trung Quốc, hãy kiểm tra hộ chiếu và thị thực F-1 còn hiệu lực vào ngày trở lại Hoa Kỳ. Kiểm tra chữ ký xác nhận đi lại trên I-20 và mang theo giấy xác nhận đăng ký học kỳ hiện tại hoặc kế tiếp. Đọc khuyến cáo đi lại mới nhất của Berkeley trước khi đi.",
    work: "Hỏi cố vấn học tập về môn học hoặc yêu cầu bằng cấp áp dụng cho CPT và xác nhận ngày dự kiến 1 tháng 6 với Văn phòng Quốc tế Berkeley. Nộp hồ sơ đầy đủ trước ít nhất hai tuần theo hướng dẫn của Berkeley. Chỉ bắt đầu làm việc khi đã có I-20 ghi rõ giấy phép CPT và đã đến ngày được phép bắt đầu.",
    question: "Tôi cần kiểm tra giấy tờ nào trước khi đi, và kỳ học cùng môn CPT nào phù hợp với ngày 1 tháng 6 dự kiến?",
  },
};

const travelDueDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
}).format(new Date(scenario.travelCheckDate));

const examples = {
  "F-1": {
    name: "Winter trip + CPT",
    route: "F-1 student · UC Berkeley",
    adviser: "Berkeley International Office",
    tasks: [
      { id: "f1-travel", title: "Review U.S. re-entry documents", note: "Use Berkeley’s travel and re-entry guidance before the winter trip.", date: scenario.travelCheckDate },
      { id: "f1-adviser", title: "Ask Berkeley about summer CPT course timing", note: "Compare the proposed June 1 start with Berkeley’s published summer schedule.", date: "2027-04-30" },
      { id: "f1-cpt", title: "Check CPT authorization before work", note: "June 1 is the proposed start. Verify authorization and dates on the I-20.", date: scenario.cptDate },
    ],
    changeTitle: "Berkeley CPT page added to watchlist",
    changeNote: "Sample activity. Review the official source before updating a task.",
    source: "Berkeley International Office · CPT",
    context: "Compass can flag a changed page. Use the source and your adviser to determine whether a change affects your plan.",
  },
  "J-1": {
    name: "Your J-1 plan",
    route: "Work permission · Academic Training",
    adviser: "the J-1 sponsor listed on your DS-2019 form",
    tasks: [
      { id: "j1-sponsor", title: "Ask your J-1 sponsor about work", note: "Ask about Academic Training. Check the sponsor on your DS-2019 form.", date: "2027-01-15" },
      { id: "j1-documents", title: "Get the documents your sponsor asks for", note: "Follow your sponsor’s list, not an F-1 OPT list.", date: "2027-01-22" },
    ],
    changeTitle: "A sponsor information page changed",
    changeNote: "Check that the page is from the sponsor listed on your DS-2019 form.",
    source: "Your J-1 sponsor · student information",
    context: "Academic Training is work permission for J-1 students. It is not F-1 CPT or OPT. Your sponsor is the organization listed on your DS-2019 form. It may not be your school.",
  },
};

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={diagonal ? "M6 18 18 6M6 6h12v12" : "M4 12h16m-6-6 6 6-6 6"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Compass({ small = false }: { small?: boolean }) {
  return <svg width={small ? "28" : "40"} height={small ? "28" : "40"} viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="1.5" /><path d="m25 14-3 9-8 3 3-9 8-3Z" fill="currentColor" /><path d="M20 3v4m0 26v4M3 20h4m26 0h4" stroke="currentColor" strokeWidth="1.5" /></svg>;
}


function ScreenshotDeck({ screens }: { screens: typeof appScreens }) {
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined);

  return <div className="prototype-captures"
    onPointerMove={event => {
      if (event.pointerType === "touch") return;
      const { clientX: x, clientY: y } = event;
      if (pointer.current?.x === x && pointer.current.y === y) return;
      pointer.current = { x, y };
      const card = (event.target as Element).closest<HTMLElement>("figure[data-screen]");
      if (card) setHovered(card.dataset.screen);
    }}
    onPointerLeave={() => { pointer.current = undefined; setHovered(undefined); }}
  >
    {screens.map(({ image, title, description }) => <figure key={image} data-screen={image} data-expanded={(hovered ?? focused) === image}>
      <a href={`./compass-${image}.jpg`} target="_blank" rel="noopener noreferrer" aria-label={`Open full ${title} screenshot`}
        onFocus={() => setFocused(image)} onBlur={() => setFocused(undefined)} draggable={false}>
        <img src={`./compass-${image}.jpg`} loading="lazy" alt={`Compass app — ${title}`} draggable={false} />
      </a>
      <figcaption><strong>{title}</strong><span>{description}</span></figcaption>
    </figure>)}
  </div>;
}

const presentationParts = [
  "compass-intro", "student-story", "compass-benefits", "compass-setup", "how-compass", "compass-finish",
] as const;

function ScrollCue({ root }: { root: { current: HTMLDivElement | null } }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const page = root.current;
    if (!page) return;
    const parts = [...page.querySelectorAll<HTMLElement>("[data-presentation-part]")];
    let frame = 0;

    function update() {
      const readingLine = window.innerHeight * 0.45;
      const next = Math.max(0, parts.findLastIndex(part => part.getBoundingClientRect().top <= readingLine));
      page?.setAttribute("data-active-part", presentationParts[next]);
      setActive(next);
    }

    function schedule() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = new ResizeObserver(schedule);
    parts.forEach(part => observer.observe(part));
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [root]);

  const next = presentationParts[active + 1];
  if (!next) return null;

  return <div className="presentation-glass">
    <a className="presentation-cue" href={`#${next}`} onClick={event => {
      const current = document.getElementById(presentationParts[active]);
      if (!current || current.getBoundingClientRect().bottom <= window.innerHeight + 64) return;
      event.preventDefault();
      window.scrollBy({
        top: window.innerHeight * 0.8,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }}>
      Scroll down <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </a>
  </div>;
}

function MacTravelReminder() {
  return <figure className="mac-travel-reminder" id="mac-travel-reminder">
    <div className="mac-reminder-desktop">
      <div className="mac-reminder-center">
        <p className="mac-reminder-center-title">Notification Center</p>
        <div className="mac-reminder-card">
          <div className="mac-reminder-icon"><Compass small /></div>
          <div>
            <div className="mac-reminder-meta">
              <p className="mac-reminder-app">Cal Student Compass</p>
              <span>Now</span>
            </div>
            <h3>Travel reminder</h3>
            <p>Check your documents before visiting your parents in China.</p>
            <p className="mac-reminder-due"><strong>Due <time dateTime={scenario.travelCheckDate}>{travelDueDate}</time></strong> <span>· 7 days left</span></p>
          </div>
        </div>
        <div className="mac-reminder-other-alerts" aria-hidden="true">
          <div><i /><span /><span /></div>
          <div><i /><span /><span /></div>
          <div><i /><span /><span /></div>
          <div><i /><span /><span /></div>
        </div>
      </div>
    </div>
    <figcaption>Mac desktop prototype · Sample reminder for a date the student set.</figcaption>
  </figure>;
}

function Check() {
  return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function SurveyStory() {
  const [index, setIndex] = useState(0);
  const beat = surveyStory[index];

  return <section className="scroll-story" id="student-story" data-presentation-part aria-labelledby="story-title">
    <header className="story-intro">
      <h2 className="section-title" id="story-title">One student’s story</h2>
      <p>A winter trip to China. An internship on the horizon.</p>
    </header>
    <div className="story-deck">
      <div className="story-panel" id="story-panel" aria-live="polite" aria-atomic="true">
        <article className="story-beat" key={beat.value}>
          <div className="story-stat"><strong>{beat.value}</strong><span>{beat.label}</span></div>
          <div className="story-copy"><h3>{beat.heading}</h3><p>{beat.story}</p></div>
        </article>
      </div>
      <div className="story-controls" role="group" aria-label="Story cards">
        <button type="button" aria-controls="story-panel" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
        <span aria-label={`Card ${index + 1} of ${surveyStory.length}`}>{index + 1} / {surveyStory.length}</span>
        <button type="button" aria-controls="story-panel" disabled={index === surveyStory.length - 1} onClick={() => setIndex(index + 1)}>Next card <Arrow /></button>
      </div>
    </div>
  </section>;
}

export default function StudentCompassLanding() {
  const presentation = useRef<HTMLDivElement>(null);
  const [visa, setVisa] = useState<Visa>("F-1");
  const [view, setView] = useState<View>("plan");
  const [focusedPage, setFocusedPage] = useState<"documents" | "plan" | "sources">("plan");
  const [completed, setCompleted] = useState<string[]>([]);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [showContext, setShowContext] = useState<boolean>(false);
  const [flowPhase, setFlowPhase] = useState<FlowPhase>("idle");
  const [flowPaused, setFlowPaused] = useState<boolean>(false);
  const [flowRun, setFlowRun] = useState<number>(0);
  const [evidenceMode, setEvidenceMode] = useState<EvidenceMode>("official");
  const [language, setLanguage] = useState<Language>("en");
  const copy = explanationCopies[language];
  const example = examples[visa];
  const done = example.tasks.filter(task => completed.includes(task.id)).length;

  function selectVisa(next: Visa) {
    setVisa(next);
    setShowContext(false);
  }

  function toggleTask(id: string) {
    setCompleted(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
  }

  function runFlow() {
    setFlowRun(previous => previous + 1);
    setFlowPaused(false);
    setFlowPhase("input");
  }

  function advanceFlow(phase: AnimatedFlowPhase, animationName: string) {
    if (animationName !== "sc-flow-work") return;
    setFlowPhase(current => current === phase ? nextFlowPhase[phase] : current);
  }

  function showFlowResult() {
    setFlowPaused(false);
    setFlowPhase("done");
  }

  function selectEvidence(next: EvidenceMode) {
    setEvidenceMode(next);
    setFlowPaused(false);
    setFlowPhase("idle");
    setFlowRun(previous => previous + 1);
  }

  function resetDemo() {
    setVisa("F-1");
    setView("plan");
    setFocusedPage("plan");
    setCompleted([]);
    setDates({});
    setShowContext(false);
  }

  return <div className="sc-landing" ref={presentation}>
    <a className="skip" href="#compass-main">Skip to content</a>
    <div className="container">
      <header className="nav">
        <a className="brand" href="#compass-main" aria-label="Cal Student Compass home"><Compass /><span>Cal Student Compass<small>International student planning</small></span></a>
        <nav className="nav-links" aria-label="Landing page">
          <a className="desktop-link" href="#compass-benefits">Planner</a>
          <a className="desktop-link" href="#how-compass">Student demo</a>
          <a className="desktop-link" href="#compass-setup">Setup</a>
          <a className="repo-link" href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">GitHub <Arrow diagonal /></a>
        </nav>
      </header>
    </div>
    <ScrollCue root={presentation} />
    <main id="compass-main" tabIndex={-1}>
      <div className="container">
        <section className="intro campus-hero" id="compass-intro" data-presentation-part aria-labelledby="intro-title">
          <div className="campus-hero-copy">
            <p className="eyebrow">Cal Student Compass · UC Berkeley</p>
            <h1 id="intro-title">International Student <span>Stress Reliever</span></h1>
            <p className="intro-copy">From a trip home to an internship, keep official updates and your next steps in one place.</p>
            <div className="hero-actions">
              <a className="primary" href="#story-title">Follow the story <span aria-hidden="true">↓</span></a>
              <a className="text-link" href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">View project on GitHub</a>
            </div>
          </div>
          <p className="campus-citation"><a href={surveyUrl} target="_blank" rel="noopener noreferrer">(Stop AAPI Hate, 2025)</a></p>
        </section>
        <SurveyStory />
        <section className="hero prototype-section" id="compass-benefits" data-presentation-part aria-labelledby="hero-title">
          <div>
            <h2 className="section-title" id="hero-title">Turn a plan into tasks</h2>
            <p className="section-description">Check off steps, edit sample dates, or see what a watched page changed.</p>
            <details className="project-details"><summary>What Compass does today</summary><p>The local app tracks page changes, manages tasks and dates, and exports a calendar file. The web demo uses fictional records and prepared explanations. Live translation and native notifications are planned.</p><p><a href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">Explore the source on GitHub</a></p></details>
            <dl className="public-dates">
              {academicDates.map(item => <div key={item.date}><dt>{item.label}</dt><dd><time dateTime={item.date}>{item.display}</time></dd></div>)}
            </dl>
            <p className="calendar-source"><a className="text-link" href={academicCalendarUrl} target="_blank" rel="noopener noreferrer">UC Berkeley 2026–27 academic calendar</a></p>
            <p className="task-note">The June 1 internship and reminder dates are part of the student’s sample plan. Ask Berkeley which CPT course and start date fit.</p>
          </div>
          <div className="page-showcase">
            <h3 className="prototype-pages-title">Explore the <strong>prototype</strong> pages</h3>
            <div className="page-focus-controls">
              <div className="segments" role="group" aria-label="Explore the prototype pages">
                <button type="button" aria-pressed={focusedPage === "plan"} aria-controls="compass-demo" onClick={() => { setFocusedPage("plan"); setView("plan"); }}>Tasks</button>
                <button type="button" aria-pressed={focusedPage === "documents"} aria-controls="compass-documents" onClick={() => setFocusedPage("documents")}>Documents</button>
                <button type="button" aria-pressed={focusedPage === "sources"} aria-controls="compass-sources" onClick={() => setFocusedPage("sources")}>Sources</button>
              </div>
            </div>
            <div className="page-stage">
              <section className="demo-shell documents-page" id="compass-documents" aria-labelledby="documents-title" hidden={focusedPage !== "documents"}>
                <div className="demo-top"><span className="demo-brand"><Compass small /> Compass / documents</span><span className="demo-label">Sample</span></div>
                <h2 id="documents-title">Travel document records</h2>
                <p className="demo-subtitle">{example.route}</p>
                <ul className="document-list">
                  <li><div><strong>{visa === "F-1" ? "Form I-20" : "Form DS-2019"}</strong><p>{visa === "F-1" ? "Ask Berkeley about the travel signature." : "Check the travel signature with your sponsor."}</p></div><span>Needs review</span></li>
                  <li><div><strong>Passport</strong><p>Confirm validity before booking travel.</p></div><span>On file</span></li>
                  <li><div><strong>I-94 record</strong><p>Review your arrival record after re-entry.</p></div><span>On file</span></li>
                </ul>
                <details className="document-preview"><summary>View the sample record</summary><div className="document-paper"><h3>{visa === "F-1" ? "Form I-20 review" : "Form DS-2019 review"}</h3><dl><div><dt>Student</dt><dd>Berkeley demo student</dd></div><div><dt>Student’s review date</dt><dd><time dateTime={scenario.travelCheckDate}>{travelDueDate}</time></dd></div><div><dt>Next step</dt><dd>Confirm the travel signature with {example.adviser}.</dd></div></dl></div></details>
                <div className="demo-bottom"><p>Sample metadata. Personal identifiers and document files are omitted.</p><a className="text-link" href={travelUrl} target="_blank" rel="noopener noreferrer">Berkeley re-entry guidance</a></div>
              </section>
              <section className="demo-shell documents-page" id="compass-sources" aria-labelledby="sources-title" hidden={focusedPage !== "sources"}>
                <div className="demo-top"><span className="demo-brand"><Compass small /> Compass / sources</span><span className="demo-label">Official links</span></div>
                <h2 id="sources-title">Official sources</h2>
                <p className="demo-subtitle">References for this Berkeley student scenario.</p>
                <ul className="document-list">
                  <li><div><a href={travelUrl} target="_blank" rel="noopener noreferrer"><strong>Travel and re-entry</strong></a><p>Berkeley International Office · travel documents and signatures.</p></div></li>
                  <li><div><a href={cptUrl} target="_blank" rel="noopener noreferrer"><strong>Curricular Practical Training</strong></a><p>Berkeley International Office · F-1 internship and course guidance.</p></div></li>
                  <li><div><a href={academicCalendarUrl} target="_blank" rel="noopener noreferrer"><strong>2026–27 academic calendar</strong></a><p>Office of the Registrar · published spring and summer dates.</p></div></li>
                </ul>
              </section>
              <section className="demo-shell plan-page" id="compass-demo" aria-labelledby="demo-title" hidden={focusedPage !== "plan"}>
            <div className="demo-top"><span className="demo-brand"><Compass small /> Compass / your plan</span><span className="demo-label">Sample demo</span></div>
            <div className="demo-heading">
              <div><h2 id="demo-title">{example.name}</h2><p className="demo-subtitle">{example.route}</p></div>
              <div className="segments" role="group" aria-label="Sample visa type">
                <button type="button" aria-pressed={visa === "F-1"} onClick={() => selectVisa("F-1")}>F-1</button>
                <button type="button" aria-pressed={visa === "J-1"} onClick={() => selectVisa("J-1")}>J-1</button>
              </div>
            </div>
            <div className="demo-tabs" role="group" aria-label="Demo view">
              <button type="button" aria-pressed={view === "plan"} aria-controls="compass-demo-panel" onClick={() => setView("plan")}>My tasks</button>
              <button type="button" aria-pressed={view === "changes"} aria-controls="compass-demo-panel" onClick={() => setView("changes")}>Page changes</button>
            </div>
            <div className="plan-panel" id="compass-demo-panel">
              {view === "plan" ? <>
                <div className="plan-intro"><div><h3>Your next steps</h3><p>Check a task when it is done. You can change the dates.</p></div><span className="count">{done} / {example.tasks.length} done</span></div>
                {example.tasks.map(task => <div className={`task${completed.includes(task.id) ? " completed" : ""}`} key={task.id}>
                  <input id={`check-${task.id}`} type="checkbox" checked={completed.includes(task.id)} onChange={() => toggleTask(task.id)} />
                  <div className="task-body"><label className="task-title" htmlFor={`check-${task.id}`}>{task.title}</label><p className="task-note">{task.note}</p>
                    <div className="date-row"><label htmlFor={`date-${task.id}`}>Example date</label><input id={`date-${task.id}`} type="date" value={dates[task.id] ?? task.date} aria-label={`Example date for ${task.title}`} onChange={event => { const value = event.currentTarget.value; setDates(previous => ({ ...previous, [task.id]: value })); }} /></div>
                  </div>
                </div>)}
                {done === example.tasks.length && <p className="complete-note" role="status">All sample tasks are done. This does not mean you have visa or work approval.</p>}
              </> : <>
                <div className="plan-intro"><div><h3>Read the changed page</h3><p>A page change does not always mean a rule changed.</p></div></div>
                <article className="change-card">
                  <span className="sample-chip">Example only · not a real update</span>
                  <h3>{example.changeTitle}</h3><p>{example.changeNote}</p>
                  <button type="button" className="source-button" aria-expanded={showContext} aria-controls="compass-source-context" onClick={() => setShowContext(previous => !previous)}>{showContext ? "Hide details" : "Show details"} <Arrow diagonal /></button>
                  {showContext && <div className="source-context" id="compass-source-context"><strong>{example.source}</strong>{example.context}{visa === "F-1" && <p><a href={cptUrl} target="_blank" rel="noopener noreferrer">Open Berkeley’s CPT page</a></p>}<p>This text is an example. It is not a quote from an official page or an AI result.</p></div>}
                </article>
                <p className="task-note" style={{ marginTop: 16 }}>In the app, read the official page and check with {example.adviser}.</p>
              </>}
            </div>
            <div className="demo-bottom"><p>{visa === "F-1" ? "Sample reminders. June 1 is a proposed internship start." : "Sample reminders for a J-1 student."}</p><button type="button" className="reset" onClick={resetDemo}>Reset demo</button></div>
            <p className="sr-only" aria-live="polite">{visa} sample, {view === "plan" ? `${done} of ${example.tasks.length} tasks done` : "page changes view"}</p>
          </section>
            </div>

          </div>
          <section className="prototype-gallery" aria-labelledby="prototype-gallery-title">
            <h3 id="prototype-gallery-title">Inside the Compass app</h3>
            <p className="gallery-hint"><span className="gallery-hover-hint">Hover over a screenshot to enlarge it.</span><span className="gallery-open-hint">Open a screenshot for a closer look.</span><Arrow /></p>
            <ScreenshotDeck screens={appScreens} />
          </section>
        </section>
        <section className="section setup" id="compass-setup" data-presentation-part aria-labelledby="setup-title">
          <div className="section-header">
            <div><p className="eyebrow">Install once</p><h2 className="section-title" id="setup-title">Explore the desktop setup</h2></div>
          </div>
          <div className="setup-journey">
            <section aria-labelledby="install-step-title">
              <h3 id="install-step-title">Install the app</h3>
              <p>A one-click desktop installer is planned. The developer prototype can run locally now.</p>
          <details className="setup-today" id="setup-today"><summary>How to run the local prototype today</summary><p>This is the developer setup, not the planned one-click installer. You need the project source, Node.js 24 or newer, and Docker with Compose running.</p><ol><li>In the changedetection.io project folder, start the page monitor.<pre><code>docker compose up -d</code></pre></li><li>In a second terminal, from the same project folder, start Compass.<pre><code>{"cd companion\nnpm start"}</code></pre></li><li>Open Compass at <code>http://127.0.0.1:4173</code>. Open the separate monitor at <code>http://127.0.0.1:5000</code>. Port 5000 may conflict with AirPlay on macOS.</li><li>Find the key in the monitor’s Settings → API. In Compass Settings, save the local monitor URL and API key. Select Check sources. Enable automatic checks if you want background updates; keep both services running. The current app uses an interval, not a fixed morning time. Keep your API key private.</li><li>Export pending, confirmed task dates as a calendar file (.ics). Import it into Google Calendar or Apple Calendar and add reminders there. The export has no built-in reminder alarms. Re-export when your dates change; this is not live sync.</li></ol><p>The current app does not automatically install an agent CLI or show native desktop pop-ups. This demo does not run any of these commands.</p></details>
            </section>
            <section className="setup-screens" aria-labelledby="open-step-title">
              <h3 id="open-step-title">Open the app</h3>
              <p>Follow the four setup screens to choose your language, student profile, connections, and reminders.</p>
              <ScreenshotDeck screens={setupScreens} />
            </section>
            <section className="setup-reminder" aria-labelledby="reminder-step-title">
              <h3 id="reminder-step-title">Plan your trip home</h3>
              <p>In the planned desktop app, Compass would track trips from your connected calendar and send a Mac notification when it’s time to check travel documents.</p>
              <MacTravelReminder />
            </section>
          </div>
        </section>
      </div>
    <section className="how" id="how-compass" data-presentation-part aria-labelledby="how-title"><div className="container section">
      <div className="section-header">
        <div><p className="eyebrow">Interactive student scenario</p><h2 className="section-title" id="how-title">A winter trip. A June internship.</h2></div>
        <p>Follow a Berkeley F-1 student visiting their parents in China before a proposed June 1, 2027 internship.</p>
      </div>
      <div className="case-intake">
        <blockquote>“{scenario.question}”</blockquote>
      </div>
      <div className="evidence-controls" role="group" aria-label="Sources for the workflow">
        <button type="button" aria-pressed={evidenceMode === "official"} onClick={() => selectEvidence("official")}>Use Berkeley sources</button>
        <button type="button" aria-pressed={evidenceMode === "question-only"} onClick={() => selectEvidence("question-only")}>Student question only</button>
      </div>
      <div className="language-controls"><label htmlFor="explanation-language">Answer language</label><select id="explanation-language" value={language} onChange={event => setLanguage(event.currentTarget.value as Language)}><option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">中文（简体）</option><option value="vi" lang="vi">Tiếng Việt</option></select></div>
      <div className="flow-toolbar">
        <p>Simulated agent workflow · 6 seconds.</p>
        <div className="flow-controls">
          <div className="run-demo-callout">
            <span className="run-demo-cue" aria-hidden="true">Start here <Arrow /></span>
            <button type="button" className="flow-run" onClick={runFlow} disabled={flowPhase !== "idle" && flowPhase !== "done"}>{flowPhase === "done" ? "Run again" : "Run demo"}</button>
          </div>
          {flowPhase !== "idle" && flowPhase !== "done" && <>
            <button type="button" className="flow-pause" aria-pressed={flowPaused} onClick={() => setFlowPaused(previous => !previous)}>{flowPaused ? "Continue" : "Pause"}</button>
            <button type="button" className="flow-pause" onClick={() => setFlowPhase(nextFlowPhase[flowPhase])}>Next step</button>
          </>}
          <button type="button" className="flow-instant" onClick={showFlowResult}>Show result without motion</button>
        </div>
      </div>
      <ol className="system-flow" key={flowRun} data-phase={flowPhase} data-paused={flowPaused} aria-label="Student planning workflow">
        {flowSteps.map((step, index) => <li className="scenario-step" key={step.phase} data-step={step.phase} data-complete={flowPhase === "done" || flowSteps.findIndex(item => item.phase === flowPhase) > index} aria-current={flowPhase === step.phase ? "step" : undefined}>
          <article className="flow-node" data-active={flowPhase === step.phase || (step.phase === "output" && flowPhase === "done")}>
            <span className="number">{step.label}</span><h3>{step.title}</h3>
            <p>{evidenceMode === "question-only" && step.phase === "reader" ? "Identifies the travel and work questions before the prepared guidance is shown." : evidenceMode === "question-only" && step.phase === "explainer" ? "Separates the document check from the internship authorization check." : step.description}</p>
            {flowPhase === step.phase && <div className="flow-progress" aria-hidden="true"><span onAnimationEnd={event => advanceFlow(step.phase, event.animationName)} /></div>}
          </article>
          {index < flowSteps.length - 1 && <div className="scenario-connector" aria-hidden="true">{flowPhase === step.phase && <span />}</div>}
        </li>)}
      </ol>
      <div className="flow-status" role="status" aria-live="polite">{flowPaused && flowPhase !== "done" ? "Paused · " : ""}{flowMessages[flowPhase]}</div>
      {flowPhase === "reader" && <div className="agent-evidence">
        <strong>Evidence the agent will pass to the planner</strong>
        {evidenceMode === "official" ? <p><a href={travelUrl} target="_blank" rel="noopener noreferrer">Travel and re-entry</a> · <a href={cptUrl} target="_blank" rel="noopener noreferrer">CPT guidance</a> · <a href={academicCalendarUrl} target="_blank" rel="noopener noreferrer">Berkeley academic calendar</a></p> : <p>The run starts with the student’s question. The final answer includes the relevant Berkeley references.</p>}
      </div>}
      {flowPhase === "explainer" && <div className="agent-evidence">
        <strong>Planner’s handoff</strong>
        <p>{evidenceMode === "official" ? "Separate the December 15 document check from the June 1 target. Ask the adviser about the CPT course and the timing before accepting a start date." : "Prepare two answers for the student: what to check before traveling and what to confirm before starting the internship."}</p>
      </div>}
      {flowPhase === "done" && <div className="prepared-result" id="scenario-result" data-answer-only={evidenceMode === "question-only"}>
        <article lang={language}>
          <p className="result-label" lang="en">Prepared from Berkeley guidance · {copy.name}</p>
          <h3>{evidenceMode === "question-only" ? "Answer to the student’s question" : "Travel and CPT plan"}</h3>
          <ul>
            <li>{copy.travel} <a href={travelUrl} target="_blank" rel="noopener noreferrer" lang="en">Berkeley travel guidance</a></li>
            <li>{copy.work} <a href={cptUrl} target="_blank" rel="noopener noreferrer" lang="en">Berkeley CPT guidance</a></li>
          </ul>
        </article>
        {evidenceMode === "official" && <>
          <article><h3>Ask an adviser</h3><p lang={language}>{copy.question}</p><a className="text-link" href={bioAdvisingUrl} target="_blank" rel="noopener noreferrer">Open Berkeley advising</a></article>
          <div className="scenario-reminder">
            <p><strong>Travel document check</strong> · Due {travelDueDate}</p>
            <a className="text-link" href="#mac-travel-reminder">See the Mac travel reminder</a>
            <a className="text-link" href="#compass-demo" onClick={() => { selectVisa("F-1"); setView("plan"); setFocusedPage("plan"); }}>Open sample tasks</a>
          </div>
        </>}
      </div>}
      <details className="project-details"><summary>What the demo can show</summary><p>The scenario uses sample dates and prewritten translations. The published page simulates the workflow. The local project tracks changes to pages you follow. Review travel questions and CPT timing with Berkeley before acting.</p><p><a href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">View the local project on GitHub</a></p></details>
    </div></section>
    <div id="compass-finish" data-presentation-part>
    <div className="container">
      <section className="section faq" id="compass-faq" aria-labelledby="faq-title">
        <div><p className="eyebrow">Common questions</p><h2 className="section-title" id="faq-title">Things to know</h2></div>
        <div>
          <details><summary>Does the AI work now?</summary><p>The agents in this web demo are simulated. Both use prepared examples to show how source checking would feed a student plan. The local prototype can track page changes, manage task dates, and export a calendar file.</p></details>
          <details><summary>Can I read the explanation in my language?</summary><p>Choose English, Simplified Chinese, or Vietnamese in the student scenario. Live translation is planned. The original Berkeley pages remain available in English.</p></details>
          <details><summary>Can I install the desktop app now?</summary><p>You can run the developer prototype with Node.js and Docker. A one-click installer and automatic AI helper setup are planned. <a href="#setup-today" onClick={() => { const setup = document.getElementById("setup-today") as HTMLDetailsElement | null; if (setup) setup.open = true; }}>Read the local setup steps</a>.</p></details>
          <details><summary>Will it add dates to my calendar automatically?</summary><p>Direct calendar sync is planned. In the local app, export confirmed task dates to an .ics file, import it into Google Calendar or Apple Calendar, and set reminders there.</p></details>
          <details><summary>Does the Berkeley button send my email?</summary><p>No. It opens Berkeley International Office’s student advising page. You can choose email, virtual, or in-person advising and decide what to share.</p></details>
          <details><summary>Can I use this instead of a visa adviser?</summary><p>Use Compass to organize questions and dates. Ask your school’s international student adviser or J-1 program sponsor to confirm which requirements apply to you.</p></details>
          <details><summary>What do CPT, OPT, and Academic Training mean?</summary><p>Curricular Practical Training (CPT) is training connected to an F-1 student’s curriculum. Optional Practical Training (OPT) is work related to an F-1 student’s field of study. Academic Training is a separate option for eligible J-1 students. Each has its own authorization process.</p><p><a href={cptUrl}>Berkeley CPT</a> · <a href="https://internationaloffice.berkeley.edu/students/employment/opt">Berkeley OPT</a> · <a href="https://internationaloffice.berkeley.edu/students/employment/at">Berkeley Academic Training</a></p></details>
          <details><summary>Will I get reminders when my computer is off?</summary><p>The Mac Notification Center card shows a planned feature. Local checks require the computer and Compass services to be running. For reminders on another device, import your dates into a synced calendar and enable alerts there.</p></details>
          <details><summary>Does it cover every school?</summary><p>The scenario starts with UC Berkeley. For other schools, use your own international office’s guidance. J-1 students can check with the sponsor listed on their DS-2019.</p></details>
          <details><summary>Does this demo use my personal information?</summary><p>The planner uses fictional records and sample dates. It sends no student information to an AI service. The desktop background is blurred to keep personal details out of the preview.</p></details>
        </div>
      </section>
      <section className="closing" aria-labelledby="closing-title">
        <h2 id="closing-title">Less time reading,<br /><em>more time studying.</em></h2>
        <p>See how a trip home and a summer internship become a plan you can follow.</p>
        <a href="#how-compass">Try the student demo <Arrow /></a>
      </section>
    </div>
    <div className="container">
      <footer className="footer">
        <a className="brand" href="#compass-main"><Compass small /><span>Cal Student Compass</span></a>
        <p>
          Independent student project · starts with Berkeley<br />
          Not legal advice. Check with your school adviser or J-1 sponsor.<br />
          <a className="text-link" href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">View source on GitHub <Arrow diagonal /></a>
        </p>
      </footer>
    </div>
    </div>
    </main>
  </div>;
}
