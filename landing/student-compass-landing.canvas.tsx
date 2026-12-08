import { useCanvasState } from "qoder/canvas";

export const canvasConfig = {
  shell: {
    mode: "full-bleed" as const,
    padding: 0,
    background: "#F3EFE9",
    color: "#2A2420",
    fontFamily: '"Geist", "Inter", system-ui, sans-serif',
    fontSize: 16,
    lineHeight: 1.5,
  },
};

type Visa = "F-1" | "J-1";
type View = "plan" | "changes";
type FlowPhase = "idle" | "input" | "reader" | "explainer" | "output" | "done";
type EvidenceMode = "official" | "email-only";
type Language = "en" | "zh-Hans" | "vi";

const flowMessages: Record<FlowPhase, string> = {
  idle: "Choose Run demo to follow the email from start to finish",
  input: "Step 1 of 4 — passing the saved email and selected sources to the first helper",
  reader: "Step 2 of 4 — showing how the first helper would check claims against sources",
  explainer: "Step 3 of 4 — showing how the next helper would explain the hard words",
  output: "Step 4 of 4 — showing the prepared explanation and questions",
  done: "Demo complete — no live AI ran and no personal deadline was added",
};

const policyDemo = {
  title: "Duration of Status (D/S) Policy Preserved",
  emailDate: "2026-11-18",
  checkedLabel: "Dec 4, 2026 · Pacific time",
  email: {
    displayedSender: "Berkeley International Office",
    verification: "User-supplied screenshot · sender not authenticated",
    paragraphs: [
      "On Monday November 16, 2026, the U.S. District Court for the District of Massachusetts ruled in favor of a coalition of higher education organizations including NAFSA: Association of International Educators. The coalition challenged the Department of Homeland Security’s (DHS) final rule, Establishing a Fixed Time Period of Admission and an Extension of Stay Procedure for Nonimmigrant Academic Students, Exchange Visitors, and Representatives of Foreign Information Media, which aimed to end the Duration of Status (D/S) policy for international students, exchange visitors, and representatives of foreign media. The ruling preserves the longstanding D/S framework and prevents the rule’s new fixed admission periods, extension-of-stay requirements, and restrictions on academic mobility from taking effect.",
      "In summary, Duration of Status will remain in place and the additional proposed changes related to fixed admission periods, new extension-of-stay requirements, and restrictions on academic mobility will not take effect. While DHS is expected to appeal, D/S remains the standard unless a higher court overturns this decision. For information and updates on the D/S rule policy change, see the Elimination of Duration of Status for F-1/J-1 Students web page.",
    ],
    excerpt: "The ruling preserves the longstanding D/S framework and prevents the rule’s new fixed admission periods, extension-of-stay requirements, and restrictions on academic mobility from taking effect.",
    limit: "Only the visible D/S section is included. The email mentions two decisions, but the second section is not visible. Links hidden in the screenshot were not treated as verified URLs.",
  },
  sources: [
    {
      id: "bio-news",
      agency: "Berkeley International Office",
      title: "Court update",
      url: "https://internationaloffice.berkeley.edu/news/us-district-court-blocks-dhs-rule-ending-duration-status-ds",
      publishedAt: "2026-11-17",
      retrievedAt: "2026-12-05T04:06:29.330Z",
      status: "Page content checked",
      quote: "the existing D/S framework remains fully intact",
      note: "Campus report of the decision. BIO says an appeal is likely; that is not proof an appeal has been filed.",
    },
    {
      id: "bio-students",
      agency: "Berkeley International Office",
      title: "D/S student guidance",
      url: "https://internationaloffice.berkeley.edu/immigration/end-of-ds-students",
      publishedAt: null,
      retrievedAt: "2026-12-05T04:06:28.979Z",
      status: "Page content checked",
      quote: "Rule Vacated November 16, 2026 and NOT IN EFFECT",
      note: "The top update discusses the decision. BIO labels the rule details below as background about the vacated rule, not current instructions.",
    },
    {
      id: "dhs-notice",
      agency: "DHS · Study in the States",
      title: "Government court notice",
      url: "https://studyinthestates.dhs.gov/final-rule-establishing-a-fixed-time-period-of-admission-and-an-extension-of-stay-procedure-quick",
      publishedAt: null,
      displayedBodyUpdatedAt: "2026-09-10",
      retrievedAt: "2026-12-05T04:03:42.946Z",
      status: "Page and rendered notice checked",
      quote: "On November 16, 2026, the U.S. District Court for the District of Massachusetts issued an order vacating the final rule",
      note: "The court notice appears above older rule text. The displayed September 10 update date is not the date of the November notice. This guidance page is not the court order itself.",
    },
  ],
  output: [
    "Berkeley says D/S stays in place after the court’s November 16 decision.",
    "DHS also reports that the court set aside the rule.",
    "D/S does not mean you can stay without limits or start work.",
    "Ask your adviser about your own plans. Later court updates were not checked.",
  ],
  emailOnlyOutput: "The email says D/S stays in place. Without the official pages, this demo cannot check that claim. Read the source and ask your adviser before you act.",
  limits: "Source text was checked, not your legal status. A primary court order and later appeal or stay status were not independently verified. No dates, eligibility or work permission are calculated here.",
  glossary: [
    { term: "D/S", meaning: "Duration of Status · your stay depends on following your visa program rules" },
    { term: "Vacated", meaning: "The court set aside this rule" },
    { term: "Admission", meaning: "Permission to enter the U.S. · not a place at a university" },
    { term: "Appeal", meaning: "Asking a higher court to review a decision" },
  ],
};

const bioAdvisingUrl = "https://internationaloffice.berkeley.edu/students/student-services";
const projectRepositoryUrl = "https://github.com/samueldotrung03/CalStudentCompass";

const explanationCopies = {
  en: {
    name: "English",
    title: "A short explanation",
    wordsTitle: "Words made simpler",
    summary: policyDemo.output,
    emailOnly: policyDemo.emailOnlyOutput,
    limits: policyDemo.limits,
    glossary: policyDemo.glossary,
    nextStep: "Your next step",
    askF1: "Ask your school’s international student adviser (DSO):",
    askJ1: "Ask the J-1 sponsor listed on your DS-2019 form:",
    question: "Do I need to change my plans because of this update?",
    warning: "No deadline, visa approval or work permission is created by this demo.",
  },
  "zh-Hans": {
    name: "中文（简体）",
    title: "简明说明",
    wordsTitle: "用简单的话解释术语",
    summary: [
      "伯克利表示，法院于11月16日作出裁决后，D/S继续适用。",
      "DHS也报告，法院已撤销该规则。",
      "D/S不代表可以无限期停留，也不等于获得工作许可。",
      "请向顾问咨询自己的计划。本示例未核查后续法院动态。",
    ],
    emailOnly: "邮件称D/S继续适用。但本次示例未包含官方网页，因此无法核查这一说法。采取行动前，请阅读官方来源并咨询顾问。",
    limits: "本示例核查的是来源文字，不是你的法律身份。法院原始命令，以及后续上诉或暂缓执行情况，尚未独立核实。本示例不计算截止日期、资格或工作许可。",
    glossary: [
      { term: "D/S", meaning: "Duration of Status，即身份持续期间。你的停留取决于是否遵守签证项目规则" },
      { term: "Vacated", meaning: "法院撤销了该规则" },
      { term: "Admission", meaning: "获准进入美国，不是大学录取" },
      { term: "Appeal", meaning: "请求上级法院重新审查裁决" },
    ],
    nextStep: "下一步",
    askF1: "请向学校的国际学生顾问（DSO）询问：",
    askJ1: "请向DS-2019表上列出的J-1项目主办方询问：",
    question: "这次更新意味着我需要改变自己的计划吗？",
    warning: "本示例不会生成截止日期、签证批准或工作许可。",
  },
  vi: {
    name: "Tiếng Việt",
    title: "Giải thích ngắn gọn",
    wordsTitle: "Giải thích từ khó",
    summary: [
      "Berkeley cho biết D/S vẫn được áp dụng sau quyết định của tòa ngày 16 tháng 11.",
      "DHS cũng cho biết tòa đã hủy bỏ quy định này.",
      "D/S không có nghĩa là bạn được ở lại vô thời hạn hoặc được phép làm việc.",
      "Hãy hỏi cố vấn về kế hoạch của bạn. Bản mẫu chưa kiểm tra các cập nhật sau đó từ tòa.",
    ],
    emailOnly: "Email nói rằng D/S vẫn được áp dụng. Nhưng bản mẫu này không có các trang chính thức nên không thể kiểm tra thông tin đó. Hãy đọc nguồn chính thức và hỏi cố vấn trước khi hành động.",
    limits: "Chỉ nội dung nguồn được kiểm tra, không phải tình trạng pháp lý của bạn. Lệnh gốc của tòa và tình trạng kháng cáo hoặc tạm hoãn sau đó chưa được xác minh độc lập. Bản mẫu không tính hạn chót, điều kiện hay quyền làm việc.",
    glossary: [
      { term: "D/S", meaning: "Duration of Status · việc lưu trú phụ thuộc vào việc tuân thủ các quy định của chương trình thị thực" },
      { term: "Vacated", meaning: "Tòa đã hủy bỏ quy định này" },
      { term: "Admission", meaning: "Được phép nhập cảnh vào Mỹ, không phải được nhận vào đại học" },
      { term: "Appeal", meaning: "Yêu cầu tòa cấp trên xem xét lại quyết định" },
    ],
    nextStep: "Bước tiếp theo",
    askF1: "Hỏi cố vấn sinh viên quốc tế của trường (DSO):",
    askJ1: "Hỏi đơn vị bảo trợ J-1 ghi trên mẫu DS-2019:",
    question: "Tôi có cần thay đổi kế hoạch vì thông tin cập nhật này không?",
    warning: "Bản mẫu này không tạo hạn chót, phê duyệt thị thực hay quyền làm việc.",
  },
};

const notificationCopies = [
  { language: "en", name: "English", title: "You have an update of your OPT", body: "A watched OPT page changed. Read the official source before you act." },
  { language: "zh-Hans", name: "中文（简体）", title: "你的OPT有新动态", body: "你关注的OPT网页有变化。采取行动前，请阅读官方来源。" },
  { language: "vi", name: "Tiếng Việt", title: "Có thông tin cập nhật về OPT của bạn", body: "Trang OPT bạn theo dõi đã thay đổi. Hãy đọc nguồn chính thức trước khi hành động." },
  { language: "ja", name: "日本語", title: "OPTに関する更新があります", body: "フォロー中のOPTページに変更がありました。行動する前に公式情報を確認してください。" },
];

const emailWordCount = policyDemo.email.paragraphs.join(" ").split(/\s+/).length;
const draftWordCount = policyDemo.output.join(" ").split(/\s+/).length;
const fewerWords = Math.round((1 - draftWordCount / emailWordCount) * 100);

const examples = {
  "F-1": {
    name: "Your F-1 plan",
    route: "Work permission · CPT and OPT",
    adviser: "your school’s international student adviser (DSO)",
    tasks: [
      { id: "f1-adviser", title: "Ask your school adviser about work", note: "Ask which work rules apply to you before you apply.", date: "2027-01-15" },
      { id: "f1-documents", title: "Get the documents your adviser asks for", note: "Follow the list from your school.", date: "2027-01-22" },
    ],
    changeTitle: "A school information page changed",
    changeNote: "Read the page and ask your adviser before you change your plan.",
    source: "Berkeley International Office · F-1 information",
    context: "CPT and OPT are two types of work permission for F-1 students. They have different rules. This tool cannot tell you if you qualify or have permission to work.",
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

const styles = `
.sc-landing {
  --paper: #F3EFE9; --surface: #FBF9F6; --raised: #FFFFFF; --well: #EAE4DB;
  --ink: #2A2420; --muted: #6E645B; --wood: #E3CFB3; --walnut: #5E4330;
  --line: rgba(42,36,32,.10); --strong-line: rgba(42,36,32,.18);
  --tint: rgba(42,36,32,.04); --accent: #E2782F;
  --s1: 4px; --s2: 8px; --s3: 12px; --s4: 16px; --s6: 24px; --s8: 32px; --s12: 48px; --s16: 64px;
  --r1: 8px; --r2: 16px; --r3: 24px; --pill: 999px;
  --flow-duration: 6s;
  background: var(--paper); color: var(--ink); font-family: "Geist","Inter",system-ui,sans-serif;
  font-size: 16px; line-height: 1.5; width: 100%; min-height: 100vh; isolation: isolate;
}
.sc-landing *, .sc-landing *::before, .sc-landing *::after { box-sizing: border-box; }
.sc-landing h1, .sc-landing h2, .sc-landing h3, .sc-landing p { margin: 0; }
.sc-landing a { color: inherit; text-decoration: none; }
.sc-landing button, .sc-landing input { font: inherit; color: inherit; }
.sc-landing button { cursor: pointer; }
.sc-landing a, .sc-landing button { -webkit-tap-highlight-color: transparent; }
.sc-landing :focus-visible { outline: 2px solid var(--walnut); outline-offset: 4px; }
.sc-landing .container { max-width: 1280px; margin: 0 auto; padding: 0 var(--s12); }
.sc-landing .skip { position: absolute; left: 16px; top: 16px; z-index: 5; background: var(--ink); color: var(--surface); padding: 12px 16px; border-radius: 8px; transform: translateY(-180%); }
.sc-landing .skip:focus { transform: translateY(0); }
.sc-landing .nav { min-height: 96px; display: flex; align-items: center; justify-content: space-between; gap: var(--s6); border-bottom: 1px solid var(--line); }
.sc-landing .brand { display: inline-flex; align-items: center; gap: var(--s3); font-size: 16px; font-weight: 500; letter-spacing: -.02em; }
.sc-landing .brand span { display: block; line-height: 1.3; }
.sc-landing .brand small { display: block; margin-top: var(--s1); font-size: 12px; font-weight: 400; letter-spacing: 0; color: var(--muted); }
.sc-landing .nav-links { display: flex; align-items: center; gap: var(--s8); font-size: 13px; }
.sc-landing .nav-links a:hover { text-decoration: underline; text-underline-offset: 5px; }
.sc-landing .repo-link { display: inline-flex; align-items: center; gap: var(--s1); white-space: nowrap; }
.sc-landing .hero { padding-top: var(--s16); padding-bottom: var(--s16); display: grid; grid-template-columns: 1.02fr 1fr; gap: var(--s12); align-items: center; }
.sc-landing .eyebrow { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); font-weight: 500; display: flex; align-items: center; gap: var(--s2); }
.sc-landing .eyebrow::before { content: ""; width: 20px; height: 1px; background: currentColor; }
.sc-landing h1 { font-size: clamp(40px, 4.5vw, 64px); font-weight: 500; line-height: 1.1; letter-spacing: -.045em; margin-top: var(--s6); }
.sc-landing h1 span { display: block; color: var(--muted); }
.sc-landing .intro { padding: var(--s16) 0 var(--s12); }
.sc-landing .intro h1 { max-width: 820px; }
.sc-landing .intro-copy { max-width: 600px; color: var(--muted); margin-top: var(--s4); }
.sc-landing .hero-benefits { margin-top: var(--s6); }
.sc-landing .hero-benefits article + article { padding-top: var(--s6); margin-top: var(--s6); border-top: 1px solid var(--line); }
.sc-landing .hero-benefits h3 { font-size: 20px; font-weight: 500; line-height: 1.3; }
.sc-landing .hero-benefits p { font-size: 14px; color: var(--muted); line-height: 1.7; margin-top: var(--s2); }
.sc-landing .hero-benefits .text-link { margin-top: var(--s2); }
.sc-landing .hero-benefits .benefit-note { font-size: 12px; }
.sc-landing .language-controls { display: flex; align-items: center; flex-wrap: wrap; gap: var(--s3); margin-top: var(--s6); }
.sc-landing .language-controls label { font-size: 13px; }
.sc-landing .language-controls select { font: inherit; font-size: 13px; padding: var(--s2) var(--s3); border: 1px solid var(--strong-line); border-radius: var(--r1); background: var(--surface); color: var(--ink); max-width: 100%; }
.sc-landing .translation-note { font-size: 12px; color: var(--muted); margin-top: var(--s2); }
.sc-landing .adviser-handoff { grid-column: 1 / -1; border-top: 1px solid var(--strong-line); padding-top: var(--s4); }
.sc-landing .adviser-handoff .source-button { margin-top: var(--s3); }
.sc-landing .prepared-result > * { min-width: 0; }
.sc-landing .hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s6); margin-top: var(--s8); }
.sc-landing .primary { display: inline-flex; align-items: center; justify-content: center; gap: var(--s4); padding: var(--s4) var(--s6); border-radius: var(--pill); background: var(--accent); color: var(--ink); font-size: 14px; font-weight: 500; border: 0; }
.sc-landing .primary:hover { transform: translateY(-2px); }
.sc-landing .text-link { display: inline-flex; align-items: center; gap: var(--s2); font-size: 13px; border-bottom: 1px solid var(--strong-line); padding: var(--s2) 0; }
.sc-landing .hero-note { font-size: 12px; color: var(--muted); margin-top: var(--s4); }
.sc-landing .hero-meta { display: flex; flex-wrap: wrap; gap: var(--s3) var(--s6); margin-top: var(--s12); font-size: 12px; color: var(--muted); }
.sc-landing .hero-meta span { display: inline-flex; gap: var(--s2); align-items: center; }
.sc-landing .hero-meta svg { width: 16px; height: 16px; }
.sc-landing .demo-shell { border: 1px solid var(--strong-line); border-radius: var(--r3); background: var(--surface); padding: var(--s6); min-width: 0; scroll-margin-top: 24px; }
.sc-landing .page-showcase { min-width: 0; }
.sc-landing .page-focus-controls { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--s3); }
.sc-landing .page-focus-controls > span { font-size: 12px; color: var(--muted); }
.sc-landing .page-stage { display: grid; grid-template-columns: minmax(0,1fr); padding: var(--s6) var(--s3) var(--s12); perspective: 1200px; }
.sc-landing .page-stage > .demo-shell { grid-area: 1 / 1; position: relative; width: calc(100% - 36px); align-self: start; transform-origin: top center; transition: transform 520ms cubic-bezier(.22,1,.36,1), filter 520ms cubic-bezier(.22,1,.36,1), opacity 520ms cubic-bezier(.22,1,.36,1); }
.sc-landing .documents-page { justify-self: start; }
.sc-landing .plan-page { justify-self: end; margin-top: var(--s16); }
.sc-landing .page-stage[data-focused="plan"] > .documents-page { transform: translate3d(-8px,-6px,-64px) scale(.9) rotateY(4deg); filter: blur(1.5px); opacity: .55; z-index: 1; }
.sc-landing .page-stage[data-focused="documents"] > .plan-page { transform: translate3d(8px,24px,-64px) scale(.9) rotateY(-4deg); filter: blur(1.5px); opacity: .55; z-index: 1; }
.sc-landing .page-stage[data-focused="documents"] > .documents-page,
.sc-landing .page-stage[data-focused="plan"] > .plan-page { transform: translate3d(0,0,24px) scale(1.02); filter: none; opacity: 1; z-index: 2; }
.sc-landing .page-peek { position: absolute; top: var(--s6); padding: var(--s3) var(--s2); border: 1px solid var(--strong-line); border-radius: var(--r1); background: var(--paper); font-size: 12px; writing-mode: vertical-rl; transition: opacity 520ms cubic-bezier(.22,1,.36,1); }
.sc-landing .documents-page .page-peek { left: -16px; }
.sc-landing .plan-page .page-peek { right: -16px; }
.sc-landing .page-stage[data-focused="documents"] > .documents-page .page-peek,
.sc-landing .page-stage[data-focused="plan"] > .plan-page .page-peek { opacity: 0; pointer-events: none; }
.sc-landing .page-stage > .demo-shell .page-peek:focus-visible { opacity: 1; pointer-events: auto; }
.sc-landing .page-showcase-note { font-size: 12px; color: var(--muted); line-height: 1.65; }
.sc-landing .documents-page h2 { font-size: 20px; font-weight: 500; margin-top: var(--s6); }
.sc-landing .document-list { list-style: none; padding: 0; margin: var(--s6) 0 0; }
.sc-landing .document-list li { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--s3); padding: var(--s3) 0; border-bottom: 1px solid var(--line); }
.sc-landing .document-list strong { font-size: 13px; font-weight: 500; display: block; }
.sc-landing .document-list p { font-size: 12px; color: var(--muted); margin-top: var(--s1); }
.sc-landing .document-list span { font-size: 12px; color: var(--walnut); white-space: nowrap; }
.sc-landing .document-preview { margin-top: var(--s6); }
.sc-landing .document-preview summary { cursor: pointer; font-size: 13px; text-decoration: underline; text-underline-offset: 4px; }
.sc-landing .document-paper { margin-top: var(--s4); padding: var(--s4); border: 1px solid var(--strong-line); background: var(--paper); border-radius: var(--r1); }
.sc-landing .document-paper > span { font-size: 12px; color: var(--muted); }
.sc-landing .document-paper h3 { font-size: 18px; font-weight: 500; margin-top: var(--s2); }
.sc-landing .document-paper dl { margin: var(--s4) 0 0; font-size: 12px; }
.sc-landing .document-paper dl > div { border-top: 1px solid var(--line); padding: var(--s2) 0; }
.sc-landing .document-paper dt { color: var(--muted); }
.sc-landing .document-paper dd { margin: var(--s1) 0 0; }
.sc-landing .documents-page .demo-bottom { margin-top: var(--s6); }
.sc-landing .demo-top { display: flex; justify-content: space-between; align-items: center; gap: var(--s3); font-size: 12px; color: var(--muted); padding-bottom: var(--s4); border-bottom: 1px solid var(--line); }
.sc-landing .demo-top .demo-brand { display: flex; align-items: center; gap: var(--s2); color: var(--ink); font-weight: 500; }
.sc-landing .demo-label { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; }
.sc-landing .demo-heading { display: flex; justify-content: space-between; gap: var(--s3); align-items: center; margin-top: var(--s6); }
.sc-landing .demo-heading h2 { font-size: 20px; font-weight: 500; letter-spacing: -.025em; }
.sc-landing .demo-subtitle { font-size: 12px; color: var(--muted); margin-top: var(--s1); }
.sc-landing .segments { display: flex; gap: var(--s1); padding: var(--s1); border: 1px solid var(--line); border-radius: var(--pill); flex-shrink: 0; }
.sc-landing .segments button { border: 0; background: none; border-radius: var(--pill); padding: var(--s2) var(--s3); font-size: 12px; white-space: nowrap; }
.sc-landing .segments button[aria-pressed="true"] { background: var(--ink); color: var(--surface); }
.sc-landing .segments button:hover:not([aria-pressed="true"]) { background: var(--tint); }
.sc-landing .demo-tabs { display: flex; gap: var(--s6); margin-top: var(--s6); border-bottom: 1px solid var(--line); }
.sc-landing .demo-tabs button { border: 0; border-bottom: 2px solid transparent; padding: 0 0 var(--s3); margin-bottom: -1px; color: var(--muted); background: none; font-size: 13px; }
.sc-landing .demo-tabs button[aria-pressed="true"] { color: var(--ink); border-bottom-color: var(--ink); }
.sc-landing .demo-tabs button:hover { color: var(--ink); }
.sc-landing .plan-panel { padding-top: var(--s6); min-height: 324px; }
.sc-landing .plan-intro { display: flex; justify-content: space-between; align-items: start; gap: var(--s4); }
.sc-landing .plan-intro h3 { font-size: 14px; font-weight: 500; }
.sc-landing .plan-intro p { font-size: 12px; color: var(--muted); margin-top: var(--s1); }
.sc-landing .count { font-size: 12px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.sc-landing .task { display: flex; align-items: flex-start; gap: var(--s3); padding: var(--s4) 0; border-bottom: 1px solid var(--line); }
.sc-landing .task:last-of-type { border-bottom: 0; }
.sc-landing .task input[type="checkbox"] { width: 20px; height: 20px; margin: var(--s1) 0 0; flex-shrink: 0; accent-color: var(--ink); cursor: pointer; }
.sc-landing .task-body { flex: 1; min-width: 0; }
.sc-landing .task-title { font-size: 13px; line-height: 1.5; display: block; font-weight: 500; cursor: pointer; }
.sc-landing .task-note { font-size: 12px; color: var(--muted); margin-top: var(--s1); }
.sc-landing .task.completed .task-title { text-decoration: line-through; font-weight: 400; color: var(--muted); }
.sc-landing .date-row { display: flex; align-items: center; justify-content: space-between; gap: var(--s2); flex-wrap: wrap; margin-top: var(--s3); }
.sc-landing .date-row label { font-size: 12px; color: var(--muted); }
.sc-landing .date-row input { padding: var(--s1) var(--s2); border: 1px solid var(--line); background: var(--raised); border-radius: var(--r1); font-size: 12px; min-height: 32px; max-width: 100%; }
.sc-landing .complete-note { font-size: 12px; color: var(--walnut); padding: var(--s3); background: var(--well); border-radius: var(--r1); margin-top: var(--s2); }
.sc-landing .demo-bottom { padding-top: var(--s4); border-top: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; gap: var(--s3); }
.sc-landing .demo-bottom p { font-size: 12px; color: var(--muted); max-width: 300px; }
.sc-landing .reset { background: none; border: 0; padding: var(--s2) 0; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; flex-shrink: 0; }
.sc-landing .change-card { background: var(--well); border-radius: var(--r2); padding: var(--s4); margin-top: var(--s4); }
.sc-landing .change-card .sample-chip { font-size: 12px; color: var(--walnut); display: block; margin-bottom: var(--s2); }
.sc-landing .change-card h3 { font-size: 14px; font-weight: 500; }
.sc-landing .change-card p { font-size: 12px; color: var(--muted); margin-top: var(--s2); }
.sc-landing .source-button { display: inline-flex; align-items: center; gap: var(--s2); background: var(--ink); color: var(--surface); border: 0; border-radius: var(--pill); padding: var(--s2) var(--s4); margin-top: var(--s4); font-size: 12px; }
.sc-landing .source-context { margin-top: var(--s3); padding-top: var(--s3); border-top: 1px solid var(--strong-line); font-size: 12px; color: var(--muted); }
.sc-landing .source-context strong { display: block; color: var(--ink); font-weight: 500; margin-bottom: var(--s2); }
.sc-landing .setup { border-top: 1px solid var(--line); }
.sc-landing .setup-layout { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s12); align-items: start; margin-top: var(--s8); }
.sc-landing .setup-layout > * { min-width: 0; }
.sc-landing .setup-steps { list-style: none; padding: 0; margin: 0; }
.sc-landing .setup-steps li { position: relative; display: grid; grid-template-columns: 32px 1fr; gap: var(--s4); padding-bottom: var(--s6); }
.sc-landing .setup-steps li:not(:last-child)::before { content: ""; position: absolute; left: 15px; top: 36px; bottom: 4px; width: 1px; background: var(--strong-line); }
.sc-landing .setup-step-number { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--strong-line); border-radius: var(--pill); font-size: 12px; }
.sc-landing .setup-steps h3 { font-size: 18px; font-weight: 500; line-height: 1.35; }
.sc-landing .setup-steps p { font-size: 13px; color: var(--muted); line-height: 1.65; margin-top: var(--s2); }
.sc-landing .setup-choices { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s4); border-top: 1px solid var(--line); padding-top: var(--s4); }
.sc-landing .setup-choices label { display: flex; flex-direction: column; gap: var(--s2); font-size: 12px; min-width: 0; }
.sc-landing .setup-choices label:first-child { grid-column: 1 / -1; }
.sc-landing .setup-choices select, .sc-landing .setup-choices input { width: 100%; min-width: 0; min-height: 40px; font: inherit; padding: var(--s2); color: var(--ink); background: var(--surface); border: 1px solid var(--strong-line); border-radius: var(--r1); }
.sc-landing .setup-note { font-size: 12px; color: var(--muted); line-height: 1.65; margin-top: var(--s3); }
.sc-landing .notification-stage { position: relative; padding: var(--s6); background: var(--wood); border-radius: var(--r3); border: 1px solid var(--strong-line); }
.sc-landing .desktop-bar { display: flex; justify-content: space-between; flex-wrap: wrap; gap: var(--s2); font-size: 12px; color: var(--walnut); }
.sc-landing .notification-stack { display: grid; margin-top: var(--s6); }
.sc-landing .notification-window { grid-area: 1 / 1; align-self: stretch; padding: var(--s6); min-height: 224px; border: 1px solid var(--strong-line); border-radius: var(--r2); background: var(--surface); opacity: 0; transform: translateY(8px); pointer-events: none; }
.sc-landing .notification-window header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--s2); font-size: 12px; color: var(--muted); }
.sc-landing .notification-window header span:first-child { display: inline-flex; align-items: center; gap: var(--s2); color: var(--ink); }
.sc-landing .notification-window h3 { font-size: 22px; font-weight: 500; line-height: 1.3; letter-spacing: -.02em; margin-top: var(--s4); overflow-wrap: anywhere; }
.sc-landing .notification-window p { font-size: 14px; color: var(--muted); line-height: 1.65; margin-top: var(--s3); }
.sc-landing .notification-stack[data-auto="true"] .notification-window { animation: sc-notification-cycle 12s cubic-bezier(.22,1,.36,1) infinite; }
.sc-landing .notification-stack[data-auto="true"] .notification-window:nth-child(2) { animation-delay: -9s; }
.sc-landing .notification-stack[data-auto="true"] .notification-window:nth-child(3) { animation-delay: -6s; }
.sc-landing .notification-stack[data-auto="true"] .notification-window:nth-child(4) { animation-delay: -3s; }
.sc-landing .notification-stack[data-paused="true"] .notification-window { animation-play-state: paused; }
.sc-landing .notification-stack[data-auto="false"] .notification-window[data-selected="true"] { opacity: 1; transform: none; }
.sc-landing .morning-preview { margin-top: var(--s6); padding: var(--s4); border-radius: var(--r1); background: var(--paper); }
.sc-landing .morning-preview h3 { font-size: 14px; font-weight: 500; }
.sc-landing .morning-preview p { font-size: 12px; color: var(--muted); line-height: 1.6; margin-top: var(--s2); }
.sc-landing .morning-preview .morning-line { display: flex; align-items: flex-start; gap: var(--s2); }
.sc-landing .morning-line svg { flex-shrink: 0; margin-top: 2px; }
.sc-landing .notification-controls { display: flex; align-items: center; flex-wrap: wrap; gap: var(--s3); margin-top: var(--s4); }
.sc-landing .notification-controls button { font-size: 12px; padding: var(--s2) var(--s3); border: 1px solid var(--strong-line); border-radius: var(--pill); background: var(--surface); }
.sc-landing .notification-controls button[aria-pressed="true"] { background: var(--ink); color: var(--surface); }
.sc-landing .notification-motion-note { display: none; }
.sc-landing .setup-value { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s8); border-top: 1px solid var(--strong-line); padding-top: var(--s6); margin-top: var(--s8); }
.sc-landing .setup-value h3 { font-size: 18px; font-weight: 500; }
.sc-landing .setup-value p { font-size: 13px; color: var(--muted); line-height: 1.7; margin-top: var(--s2); }
.sc-landing .setup-today { margin-top: var(--s6); padding-top: var(--s4); border-top: 1px solid var(--line); }
.sc-landing .setup-today summary { cursor: pointer; font-size: 14px; }
.sc-landing .setup-today p, .sc-landing .setup-today li { font-size: 13px; line-height: 1.7; color: var(--muted); margin-top: var(--s3); }
.sc-landing .setup-today pre { background: var(--well); border: 1px solid var(--line); border-radius: var(--r1); padding: var(--s4); font-size: 12px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.sc-landing .setup-today code { font-size: 12px; }
@keyframes sc-notification-cycle { 0%, 20%, 100% { opacity: 1; transform: translateY(0); } 25%, 95% { opacity: 0; transform: translateY(8px); } }
.sc-landing .premise { display: flex; justify-content: space-between; align-items: center; gap: var(--s8); padding-top: var(--s8); padding-bottom: var(--s8); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.sc-landing .premise p { font-size: 20px; letter-spacing: -.02em; max-width: 620px; }
.sc-landing .premise span { font-size: 12px; color: var(--muted); max-width: 280px; }
.sc-landing .section { padding-top: var(--s16); padding-bottom: var(--s16); scroll-margin-top: 24px; }
.sc-landing .section-title { font-size: clamp(28px, 3vw, 40px); line-height: 1.15; font-weight: 500; letter-spacing: -.035em; margin-top: var(--s4); }
.sc-landing .problem-layout { display: grid; grid-template-columns: .85fr 1fr; gap: var(--s16); align-items: start; }
.sc-landing .section-description { color: var(--muted); max-width: 420px; font-size: 14px; line-height: 1.7; margin-top: var(--s4); }
.sc-landing .pain-row { display: grid; grid-template-columns: 32px 1fr; gap: var(--s4); padding: var(--s6) 0; border-bottom: 1px solid var(--line); }
.sc-landing .pain-row:first-child { padding-top: 0; }
.sc-landing .pain-row:last-child { border-bottom: 0; padding-bottom: 0; }
.sc-landing .number { font-size: 12px; color: var(--muted); padding-top: var(--s1); font-variant-numeric: tabular-nums; }
.sc-landing .pain-row h3 { font-size: 20px; line-height: 1.3; font-weight: 500; letter-spacing: -.02em; }
.sc-landing .pain-row p { font-size: 14px; color: var(--muted); margin-top: var(--s2); line-height: 1.65; }
.sc-landing .how { background: var(--well); }
.sc-landing .section-header { display: flex; align-items: end; justify-content: space-between; gap: var(--s8); }
.sc-landing .section-header p { font-size: 14px; color: var(--muted); max-width: 320px; }
.sc-landing .flow-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--s4); margin-top: var(--s8); }
.sc-landing .flow-toolbar p { color: var(--muted); font-size: 13px; }
.sc-landing .flow-toolbar strong, .sc-landing .flow-note strong, .sc-landing .flow-check strong { font-weight: 500; color: var(--ink); }
.sc-landing .flow-controls { display: flex; align-items: center; flex-wrap: wrap; gap: var(--s4); }
.sc-landing .flow-run { display: inline-flex; align-items: center; gap: var(--s3); background: var(--ink); color: var(--surface); border: 1px solid var(--ink); border-radius: var(--pill); padding: var(--s3) var(--s4); font-size: 14px; }
.sc-landing .flow-pause { background: var(--surface); border: 1px solid var(--strong-line); border-radius: var(--pill); padding: var(--s3) var(--s4); font-size: 14px; }
.sc-landing .flow-instant { background: none; border: 0; padding: var(--s2) 0; font-size: 13px; text-decoration: underline; text-underline-offset: 4px; }
.sc-landing .system-flow { display: grid; grid-template-columns: minmax(0,1fr) 24px minmax(0,1fr) 24px minmax(0,1fr) 24px minmax(0,1fr); gap: var(--s3); margin-top: var(--s6); }
.sc-landing .flow-node { display: flex; flex-direction: column; position: relative; min-width: 0; padding: var(--s6) var(--s4) var(--s8); border: 1px solid var(--strong-line); border-radius: var(--r2); background: var(--paper); }
.sc-landing .flow-node[data-active="true"] { border-color: var(--walnut); background: var(--surface); }
.sc-landing .flow-node[data-active="true"] .number { color: var(--walnut); font-weight: 500; }
.sc-landing .flow-node h3 { font-size: 20px; font-weight: 500; line-height: 1.3; letter-spacing: -.02em; margin-top: var(--s4); }
.sc-landing .flow-node ul { flex: 1; padding-left: var(--s4); margin: var(--s4) 0 0; font-size: 14px; color: var(--muted); line-height: 1.6; }
.sc-landing .flow-node li + li { margin-top: var(--s2); }
.sc-landing .flow-sample { margin-top: var(--s6); padding-top: var(--s4); border-top: 1px solid var(--line); min-height: 132px; }
.sc-landing .flow-sample span { font-size: 12px; color: var(--muted); }
.sc-landing .flow-sample p { font-size: 14px; line-height: 1.6; margin-top: var(--s2); overflow-wrap: anywhere; }
.sc-landing .flow-link { position: relative; display: grid; place-items: center; align-self: center; color: var(--muted); height: 24px; }
.sc-landing .flow-packet { display: none; position: absolute; width: 8px; height: 8px; border-radius: 4px; background: var(--walnut); }
.sc-landing .system-flow[data-phase="input"] .link-one .flow-packet,
.sc-landing .system-flow[data-phase="reader"] .link-two .flow-packet,
.sc-landing .system-flow[data-phase="explainer"] .link-three .flow-packet { display: block; animation: sc-flow-pass var(--flow-duration) linear both; }
.sc-landing .flow-progress { height: 4px; position: absolute; left: 16px; right: 16px; bottom: 12px; overflow: hidden; border-radius: 4px; background: var(--tint); }
.sc-landing .flow-progress span { display: block; width: 100%; height: 100%; transform-origin: left; background: linear-gradient(to right, rgba(42,36,32,.08), #2A2420 85%); animation: sc-flow-work var(--flow-duration) linear both; }
.sc-landing .system-flow[data-paused="true"] .flow-progress span,
.sc-landing .system-flow[data-paused="true"] .flow-packet { animation-play-state: paused; }
.sc-landing .flow-status { min-height: 48px; display: flex; align-items: center; margin-top: var(--s4); font-size: 14px; color: var(--walnut); }
.sc-landing .flow-check { display: flex; align-items: flex-start; gap: var(--s3); border-top: 1px solid var(--strong-line); padding-top: var(--s4); font-size: 14px; color: var(--muted); }
.sc-landing .flow-check svg { flex-shrink: 0; margin-top: var(--s1); }
.sc-landing .flow-note { margin-top: var(--s4); font-size: 13px; color: var(--muted); line-height: 1.65; max-width: 960px; }
.sc-landing .case-heading { margin-top: var(--s8); padding-top: var(--s6); border-top: 1px solid var(--strong-line); }
.sc-landing .case-heading h3 { font-size: 24px; font-weight: 500; letter-spacing: -.025em; }
.sc-landing .case-heading p { font-size: 13px; color: var(--muted); margin-top: var(--s2); }
.sc-landing .case-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s8); margin-top: var(--s6); }
.sc-landing .email-excerpt { padding: var(--s6); border-left: 2px solid var(--walnut); background: var(--surface); }
.sc-landing .email-excerpt > span, .sc-landing .source-list > span { font-size: 12px; color: var(--muted); }
.sc-landing .email-excerpt blockquote { margin: var(--s4) 0; font-size: 16px; line-height: 1.7; }
.sc-landing .email-excerpt p { font-size: 12px; color: var(--muted); margin-top: var(--s3); }
.sc-landing .email-excerpt details { margin-top: var(--s4); }
.sc-landing .case-inputs summary, .sc-landing .research-details summary { cursor: pointer; font-size: 13px; text-decoration: underline; text-underline-offset: 4px; }
.sc-landing .email-excerpt details p { font-size: 13px; line-height: 1.7; }
.sc-landing .source-entry { padding: var(--s4) 0; border-bottom: 1px solid var(--strong-line); }
.sc-landing .source-entry a { display: inline-flex; align-items: center; gap: var(--s2); font-size: 14px; text-decoration: underline; text-underline-offset: 4px; }
.sc-landing .source-entry p, .sc-landing .source-entry blockquote { font-size: 12px; color: var(--muted); margin: var(--s2) 0 0; }
.sc-landing .source-entry blockquote { color: var(--ink); line-height: 1.6; }
.sc-landing .source-entry details { margin-top: var(--s2); }
.sc-landing .evidence-controls { margin-top: var(--s6); display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); }
.sc-landing .evidence-controls span { font-size: 13px; color: var(--muted); }
.sc-landing .evidence-controls button { border: 1px solid var(--strong-line); background: transparent; padding: var(--s2) var(--s4); border-radius: var(--pill); font-size: 13px; }
.sc-landing .evidence-controls button[aria-pressed="true"] { background: var(--ink); color: var(--surface); }
.sc-landing .missing-evidence { padding: var(--s4); margin-top: var(--s3); border: 1px dashed var(--walnut); font-size: 14px; color: var(--walnut); }
.sc-landing .prepared-result { margin-top: var(--s6); padding: var(--s6); border: 1px solid var(--strong-line); border-radius: var(--r2); background: var(--surface); display: grid; grid-template-columns: 1.2fr 1fr; gap: var(--s8); }
.sc-landing .prepared-result h3 { font-size: 20px; font-weight: 500; }
.sc-landing .prepared-result p { margin-top: var(--s3); font-size: 14px; line-height: 1.7; }
.sc-landing .prepared-result .result-label { font-size: 12px; color: var(--muted); margin: 0 0 var(--s2); }
.sc-landing .prepared-result ul { margin: var(--s4) 0 0; padding-left: var(--s4); font-size: 14px; }
.sc-landing .prepared-result li + li { margin-top: var(--s3); }
.sc-landing .glossary { margin: var(--s4) 0 0; font-size: 13px; }
.sc-landing .glossary dt { margin-top: var(--s3); font-weight: 500; }
.sc-landing .glossary dd { margin: var(--s1) 0 0; color: var(--muted); }
.sc-landing .section.research { border-top: 1px solid var(--line); padding-top: var(--s8); padding-bottom: var(--s8); }
.sc-landing .research-intro { max-width: 640px; margin-top: var(--s4); color: var(--muted); font-size: 14px; }
.sc-landing .research-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: var(--s8); margin-top: var(--s8); }
.sc-landing .research-stat { border-top: 1px solid var(--strong-line); padding-top: var(--s4); }
.sc-landing .research-stat > span { font-size: 12px; color: var(--muted); }
.sc-landing .research-stat strong { display: block; font-size: 40px; font-weight: 500; line-height: 1.2; letter-spacing: -.03em; margin-top: var(--s3); }
.sc-landing .research-stat h3 { font-size: 16px; font-weight: 500; margin-top: var(--s3); }
.sc-landing .research-stat p { font-size: 13px; line-height: 1.7; color: var(--muted); margin-top: var(--s3); }
.sc-landing .research-stat a, .sc-landing .research-details a { text-decoration: underline; text-underline-offset: 4px; }
.sc-landing .research-details { margin-top: var(--s6); padding-top: var(--s4); border-top: 1px solid var(--line); }
.sc-landing .research-details p { font-size: 13px; line-height: 1.7; color: var(--muted); margin-top: var(--s3); max-width: 900px; }
@keyframes sc-flow-work { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes sc-flow-pass { 0% { opacity: 0; transform: translateX(-12px); } 15% { opacity: 1; } 85% { opacity: 1; } 100% { opacity: 0; transform: translateX(12px); } }
.sc-landing .trust { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s12); align-items: center; }
.sc-landing .trust-note { background: var(--ink); color: var(--surface); border-radius: var(--r3); padding: var(--s8); }
.sc-landing .trust-note h3 { font-size: 28px; font-weight: 500; line-height: 1.3; letter-spacing: -.025em; max-width: 360px; }
.sc-landing .trust-note p { font-size: 14px; line-height: 1.7; margin-top: var(--s4); }
.sc-landing .trust-note .trust-caption { font-size: 12px; padding-top: var(--s6); margin-top: var(--s6); border-top: 1px solid currentColor; }
.sc-landing .trust-list { list-style: none; margin: var(--s6) 0 0; padding: 0; }
.sc-landing .trust-list li { display: flex; gap: var(--s3); font-size: 14px; padding: var(--s3) 0; }
.sc-landing .trust-list svg { flex-shrink: 0; margin-top: var(--s1); }
.sc-landing .faq { display: grid; grid-template-columns: .85fr 1fr; gap: var(--s16); border-top: 1px solid var(--line); }
.sc-landing .faq details { border-bottom: 1px solid var(--line); padding: var(--s6) 0; }
.sc-landing .faq details:first-child { padding-top: 0; }
.sc-landing .faq summary { cursor: pointer; font-size: 16px; font-weight: 500; list-style: none; display: flex; justify-content: space-between; gap: var(--s4); align-items: center; }
.sc-landing .faq summary::-webkit-details-marker { display: none; }
.sc-landing .faq summary::after { content: "+"; font-size: 20px; font-weight: 400; }
.sc-landing .faq details[open] summary::after { content: "−"; }
.sc-landing .faq details p { margin-top: var(--s4); font-size: 14px; color: var(--muted); line-height: 1.7; }
.sc-landing .closing { text-align: center; padding: var(--s16) var(--s6); background: var(--wood); border-radius: var(--r3); margin-bottom: var(--s16); }
.sc-landing .closing h2 { font-size: clamp(28px, 3.5vw, 40px); font-weight: 500; letter-spacing: -.035em; line-height: 1.15; }
.sc-landing .closing p { color: var(--muted); font-size: 14px; margin-top: var(--s4); }
.sc-landing .closing a { display: inline-flex; align-items: center; justify-content: center; gap: var(--s4); margin-top: var(--s6); border-radius: var(--pill); background: var(--ink); color: var(--surface); padding: var(--s4) var(--s6); font-size: 14px; }
.sc-landing .footer { display: flex; justify-content: space-between; align-items: start; gap: var(--s8); border-top: 1px solid var(--line); padding: var(--s8) 0; }
.sc-landing .footer .brand { font-size: 13px; }
.sc-landing .footer p { font-size: 12px; color: var(--muted); max-width: 420px; text-align: right; }
.sc-landing .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.sc-landing .primary { transition: transform 200ms cubic-bezier(.22,1,.36,1); }
@media (max-width: 1050px) {
  .sc-landing .container { padding-left: var(--s8); padding-right: var(--s8); }
  .sc-landing .hero { gap: var(--s8); }
  .sc-landing .demo-shell { padding: var(--s4); }
  .sc-landing .demo-heading { align-items: flex-start; flex-direction: column; }
  .sc-landing .problem-layout, .sc-landing .faq { gap: var(--s12); }
}
@media (max-width: 800px) {
  .sc-landing .container { padding-left: var(--s6); padding-right: var(--s6); }
  .sc-landing .nav { min-height: 80px; }
  .sc-landing .nav-links { gap: var(--s4); }
  .sc-landing .nav-links .desktop-link { display: none; }
  .sc-landing .intro { padding-top: var(--s12); }
  .sc-landing .hero { grid-template-columns: 1fr; padding-top: var(--s12); padding-bottom: var(--s12); gap: var(--s12); }
  .sc-landing h1 { font-size: 48px; max-width: 600px; }
  .sc-landing .hero-meta { margin-top: var(--s8); }
  .sc-landing .page-stage { padding: var(--s6) 0 var(--s8); }
  .sc-landing .page-stage > .demo-shell { width: 100%; }
  .sc-landing .plan-page { margin-top: 0; }
  .sc-landing .page-peek { display: none; }
  .sc-landing .page-stage[data-focused="plan"] > .documents-page,
  .sc-landing .page-stage[data-focused="documents"] > .plan-page { transform: translate3d(0,24px,-64px) scale(.94); }
  .sc-landing .demo-shell { padding: var(--s6); }
  .sc-landing .demo-heading { flex-direction: row; align-items: center; }
  .sc-landing .plan-panel { min-height: 0; padding-bottom: var(--s6); }
  .sc-landing .premise { align-items: flex-start; flex-direction: column; gap: var(--s4); }
  .sc-landing .premise span { max-width: 440px; }
  .sc-landing .section { padding-top: var(--s12); padding-bottom: var(--s12); }
  .sc-landing .problem-layout, .sc-landing .trust, .sc-landing .faq { grid-template-columns: 1fr; gap: var(--s8); }
  .sc-landing .section-header { align-items: flex-start; flex-direction: column; gap: var(--s4); }
  .sc-landing .section-header p { max-width: 440px; }
  .sc-landing .case-inputs, .sc-landing .prepared-result, .sc-landing .research-grid { grid-template-columns: 1fr; gap: var(--s6); }
  .sc-landing .setup-layout, .sc-landing .setup-value { grid-template-columns: 1fr; gap: var(--s8); }
  .sc-landing .notification-stage { padding: var(--s4); }
  .sc-landing .notification-window { padding: var(--s4); }
  .sc-landing .system-flow { grid-template-columns: 1fr; gap: var(--s3); }
  .sc-landing .flow-link { transform: rotate(90deg); justify-self: center; width: 24px; }
  .sc-landing .flow-sample { min-height: 0; }
  .sc-landing .flow-toolbar { align-items: flex-start; flex-direction: column; }
  .sc-landing .flow-status { padding: var(--s2) 0; }
  .sc-landing .closing { margin-bottom: var(--s12); padding: var(--s12) var(--s6); }
}
@media (max-width: 440px) {
  .sc-landing .container { padding-left: var(--s4); padding-right: var(--s4); }
  .sc-landing .brand { font-size: 13px; gap: var(--s2); }
  .sc-landing .brand small { font-size: 12px; }
  .sc-landing .nav { gap: var(--s3); }
  .sc-landing .nav-links { gap: var(--s3); }
  .sc-landing .nav-links .repo-link svg { display: none; }
  .sc-landing h1 { font-size: 40px; }
  .sc-landing .hero-actions { gap: var(--s4); }
  .sc-landing .demo-shell { padding: var(--s4); }
  .sc-landing .demo-heading { align-items: flex-start; flex-direction: column; }
  .sc-landing .demo-heading h2 { font-size: 20px; }
  .sc-landing .demo-bottom { align-items: flex-start; }
  .sc-landing .trust-note { padding: var(--s6); }
  .sc-landing .footer { flex-direction: column; gap: var(--s4); }
  .sc-landing .footer p { text-align: left; }
}
@media (prefers-reduced-motion: reduce) {
  .sc-landing *, .sc-landing *::before, .sc-landing *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
  .sc-landing .primary:hover { transform: none; }
  .sc-landing .flow-pause, .sc-landing .flow-packet, .sc-landing .flow-timing { display: none !important; }
  .sc-landing .flow-progress span { animation: sc-flow-work 1ms linear both !important; }
  .sc-landing .notification-stack[data-auto="true"] .notification-window { display: none; }
  .sc-landing .notification-stack[data-auto="true"] .notification-window:first-child { display: block; opacity: 1; transform: none; }
  .sc-landing .notification-play, .sc-landing .notification-timing { display: none; }
  .sc-landing .notification-motion-note { display: block; }
}
@media (prefers-contrast: more) {
  .sc-landing { --muted: #2A2420; --line: #6E645B; --strong-line: #6E645B; }
  .sc-landing .trust-note { border: 2px solid var(--ink); }
}
@media (forced-colors: active) {
  .sc-landing .primary, .sc-landing .source-button, .sc-landing .closing a, .sc-landing .segments button { border: 1px solid ButtonText; }
  .sc-landing .segments button[aria-pressed="true"] { outline: 2px solid Highlight; }
}
`;

function Check() {
  return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function StudentCompassLanding() {
  const [visa, setVisa] = useCanvasState<Visa>("landing-visa", "F-1");
  const [view, setView] = useCanvasState<View>("landing-view", "plan");
  const [focusedPage, setFocusedPage] = useCanvasState<"documents" | "plan">("landing-focused-page", "plan");
  const [completed, setCompleted] = useCanvasState<string[]>("landing-completed", []);
  const [dates, setDates] = useCanvasState<Record<string, string>>("landing-dates", {});
  const [showContext, setShowContext] = useCanvasState<boolean>("landing-source-context", false);
  const [flowPhase, setFlowPhase] = useCanvasState<FlowPhase>("landing-flow-phase", "idle");
  const [flowPaused, setFlowPaused] = useCanvasState<boolean>("landing-flow-paused", false);
  const [flowRun, setFlowRun] = useCanvasState<number>("landing-flow-run", 0);
  const [evidenceMode, setEvidenceMode] = useCanvasState<EvidenceMode>("landing-evidence-mode", "official");
  const [language, setLanguage] = useCanvasState<Language>("landing-explanation-language", "en");
  const [agentChoice, setAgentChoice] = useCanvasState<string>("landing-setup-agent", "Claude");
  const [morningTime, setMorningTime] = useCanvasState<string>("landing-morning-time", "08:00");
  const [calendarChoice, setCalendarChoice] = useCanvasState<string>("landing-setup-calendar", "Google Calendar");
  const [notificationAuto, setNotificationAuto] = useCanvasState<boolean>("landing-notification-auto", true);
  const [notificationPaused, setNotificationPaused] = useCanvasState<boolean>("landing-notification-paused", false);
  const [notificationLanguage, setNotificationLanguage] = useCanvasState<string>("landing-notification-language", "en");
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      showFlowResult();
      return;
    }
    setFlowRun(previous => previous + 1);
    setFlowPaused(false);
    setFlowPhase("input");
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

  return <div className="sc-landing">
    <style>{styles}</style>
    <a className="skip" href="#compass-main">Skip to content</a>
    <div className="container">
      <header className="nav">
        <a className="brand" href="#compass-main" aria-label="Cal Student Compass home"><Compass /><span>Cal Student Compass<small>Clear steps for student life</small></span></a>
        <nav className="nav-links" aria-label="Landing page">
          <a className="desktop-link" href="#compass-benefits">Why Compass</a>
          <a className="desktop-link" href="#how-compass">How it works</a>
          <a className="desktop-link" href="#compass-setup">Setup</a>
          <a className="repo-link" href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">GitHub <Arrow diagonal /></a>
        </nav>
      </header>
    </div>
    <main id="compass-main" tabIndex={-1}>
      <div className="container">
        <section className="intro" aria-labelledby="intro-title">
          <p className="eyebrow">For F-1 and J-1 students, starting at Berkeley</p>
          <h1 id="intro-title">Visa updates in plain language <span>Know what to check next</span></h1>
          <p className="intro-copy">Compass tracks changes to official pages and helps you organize tasks and dates. Try a prepared example that explains a school email, shows its sources, and gives you a question to bring to your adviser.</p>
          <div className="hero-actions">
            <a className="primary" href="#how-compass">Try the email demo <Arrow /></a>
            <a className="text-link" href="#compass-setup">Set up on your computer <Arrow /></a>
          </div>
        </section>
        <section className="section research" aria-labelledby="research-title">
          <h2 className="section-title" id="research-title">Why clearer updates matter</h2><p className="research-intro">A student survey describes the problem. A word-count comparison shows what changes in one prepared example.</p>
          <div className="research-grid">
            <article className="research-stat"><span>RESEARCH / small 2025 survey</span><strong>90%</strong><h3>Reported fear about their visa</h3><p>Respondents said they were moderately, very or extremely fearful about their student visa status. In the same survey, 81% reported negative physical or mental health impacts from changing immigration policies.</p><p>87 international students at 36 U.S. colleges · not an estimate for all international students or Berkeley.</p><p><a href="https://stopaapihate.org/wp-content/uploads/2025/12/25-SAH-IntlStudents-DataBrief-F-2-1.pdf" target="_blank" rel="noopener noreferrer">Stop AAPI Hate report, pp 3 and 5 <Arrow diagonal /></a></p></article>
            <article className="research-stat"><span>PROTOTYPE / English word count only</span><strong>{fewerWords}%</strong><h3>Fewer words in the short answer</h3><p>{emailWordCount} words in the visible D/S email section → {draftWordCount} words in the four-point English summary.</p><p>This is a text-length comparison, not a percentage of stress relief or less mental effort. Source notes, translations, word meanings and adviser questions add reading.</p><p><a href="#how-compass" onClick={() => { setLanguage("en"); selectEvidence("official"); showFlowResult(); }}>Compare the email and answer <Arrow /></a></p></article>
            <article className="research-stat"><span>DESIGN GOAL / not a measured result</span><strong>0%</strong><h3>Left unsure about the next step</h3><p>Our goal is for no student to leave unsure of what to check next. We have not tested whether we meet this goal.</p><p>Stress reduction: not measured. Mental effort reduction: not measured. Clearer information cannot promise zero stress or remove legal uncertainty and visa risk.</p></article>
          </div>
          <details className="research-details"><summary>How to read these numbers</summary><p>The survey ran August 18–October 13, 2025. It was anonymous and online. It used snowball recruitment through faculty, staff, student groups, international student centers and academic networks, not a random sample. The 87 respondents came from 21 countries; 96% held F-1 visas, 4% held J-1 visas, and 87% were graduate or professional students.</p><p>This is a publisher survey report, not a peer-reviewed study. The percentages describe reported fear and perceived impacts, not a clinical diagnosis or proof of cause. The report does not give the number answering each item, so we do not turn the rounded percentages into student counts. It did not study Compass.</p><p>The word comparison counts space-separated words, rounds to the nearest whole percent and compares only the main English email section with the main English summary. It does not measure total reading time or understanding. A future user study would need to test understanding, time to find a next step, and reported stress and mental effort before claiming a relief percentage.</p><p><a href="https://stopaapihate.org/2025/12/10/international-student-survey/" target="_blank" rel="noopener noreferrer">Publisher page</a> · <a href="https://stopaapihate.org/wp-content/uploads/2025/12/25-SAH-IntlStudents-DataBrief-F-2-1.pdf" target="_blank" rel="noopener noreferrer">Full report and methods, p 16</a> · report dated December 2025</p></details>
        </section>
        <section className="hero" id="compass-benefits" aria-labelledby="hero-title">
          <div>
            <p className="eyebrow">Why Compass is different</p>
            <h2 className="section-title" id="hero-title">More than a summary<br />A path to real help</h2>
            <div className="hero-benefits">
              <article><h3>Straight to Berkeley International Office</h3><p>Open the official student advising page in one click. Find email, virtual and in-person options without another search.</p><a className="text-link" href={bioAdvisingUrl} target="_blank" rel="noopener noreferrer">Open Berkeley student advising <Arrow diagonal /></a><p className="benefit-note">For UC Berkeley students. Opens the official site; no message or appointment is sent. J-1 students should check the sponsor on their DS-2019 first.</p></article>
              <article><h3>Read in your first language</h3><p>Mother-language translation would help you understand the update, not just shorten it. Keep the official English source beside the explanation.</p><a className="text-link" href="#how-compass" onClick={() => { setLanguage("zh-Hans"); showFlowResult(); }}>Try a translation example <Arrow /></a><p className="benefit-note">Prepared Simplified Chinese and Vietnamese examples are available here. Live AI translation is planned, not connected.</p></article>
            </div>
            <div className="hero-actions">
              <a className="text-link" href="#compass-demo" onClick={() => { setView("plan"); setFocusedPage("plan"); }}>Try sample tasks <Arrow /></a>
            </div>
            <p className="hero-note">Real email excerpt · saved official pages · no live AI</p>
            <div className="hero-meta"><span><Check /> For F-1 and J-1 students</span><span><Check /> Starts with Berkeley</span><span><Check /> Runs on your computer</span></div>
          </div>
          <div className="page-showcase">
            <div className="page-focus-controls"><span>Explore the prototype pages</span><div className="segments" role="group" aria-label="Bring a prototype page forward"><button type="button" aria-pressed={focusedPage === "documents"} onClick={() => setFocusedPage("documents")}>Documents</button><button type="button" aria-pressed={focusedPage === "plan"} onClick={() => setFocusedPage("plan")}>Your plan</button></div></div>
            <div className="page-stage" data-focused={focusedPage}>
              <section className="demo-shell documents-page" id="compass-documents" aria-labelledby="documents-title" tabIndex={0} onPointerEnter={() => setFocusedPage("documents")} onFocusCapture={() => setFocusedPage("documents")}>
                <button className="page-peek" type="button" onClick={() => setFocusedPage("documents")}>Documents page</button>
                <div className="demo-top" role="group" aria-label="Document page header"><span className="demo-brand"><Compass small /> Compass / documents</span><span className="demo-label">Sample</span></div>
                <h2 id="documents-title">Your documents</h2><p className="demo-subtitle">Keep the records you want to check in one place</p>
                <ul className="document-list"><li><div><strong>{visa === "F-1" ? "Form I-20" : "Form DS-2019"}</strong><p>{visa === "F-1" ? "Ask your school adviser about this copy" : "Check the sponsor on your form"}</p></div><span>Demo record</span></li><li><div><strong>Passport</strong><p>No personal details stored here</p></div><span>Demo record</span></li><li><div><strong>I-94 record</strong><p>A sample entry in your document list</p></div><span>Demo record</span></li></ul>
                <details className="document-preview" open><summary>View the sample document</summary><div className="document-paper"><span>SAMPLE / not a real document</span><h3>{visa === "F-1" ? "Form I-20" : "Form DS-2019"}</h3><dl><div><dt>Student</dt><dd>Demo student</dd></div><div><dt>{visa === "F-1" ? "School" : "J-1 sponsor"}</dt><dd>{visa === "F-1" ? "Demo school" : "Demo sponsor"}</dd></div><div><dt>Dates to check</dt><dd>Not provided · ask your adviser</dd></div></dl></div></details>
                <div className="demo-bottom"><p>Fictional records, not a list of required documents. No files were uploaded or checked.</p></div>
              </section>
          <section className="demo-shell plan-page" id="compass-demo" aria-labelledby="demo-title" tabIndex={0} onPointerEnter={() => setFocusedPage("plan")} onFocusCapture={() => setFocusedPage("plan")}>
            <button className="page-peek" type="button" onClick={() => setFocusedPage("plan")}>Your plan page</button>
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
                  {showContext && <div className="source-context" id="compass-source-context"><strong>{example.source}</strong>{example.context}<p>This text is an example. It is not a quote from an official page or an AI result.</p></div>}
                </article>
                <p className="task-note" style={{ marginTop: 16 }}>In the app, read the official page and check with {example.adviser}.</p>
              </>}
            </div>
            <div className="demo-bottom"><p>These dates and updates are examples. They are not visa application deadlines.</p><button type="button" className="reset" onClick={resetDemo}>Reset demo</button></div>
            <p className="sr-only" aria-live="polite">{visa} sample, {view === "plan" ? `${done} of ${example.tasks.length} tasks done` : "page changes view"}</p>
          </section>
            </div>
            <p className="page-showcase-note">Point at a page to bring it forward. You can also use the buttons above or your keyboard. These are sample pages, not real student records.</p>
          </div>
        </section>
        <section className="section setup" id="compass-setup" aria-labelledby="setup-title">
          <div className="section-header"><div><p className="eyebrow">Install once → A calmer morning</p><h2 className="section-title" id="setup-title">Let the app check<br />You choose what comes next</h2></div><p>A preview of the planned desktop app. Set up your helper, morning check and calendar in one place.</p></div>
          <div className="setup-layout">
            <div>
              <ol className="setup-steps" aria-label="Planned desktop setup">
                <li><span className="setup-step-number">01</span><div><h3>Install the app</h3><p>Open Compass on your computer. Follow one short setup screen. A one-click desktop installer is planned, not available yet.</p></div></li>
                <li><span className="setup-step-number">02</span><div><h3>The app sets up your AI helper</h3><p>Choose a helper. With your approval, the planned app would install its supported CLI and guide you through sign-in. A CLI is the helper’s command-line tool.</p></div></li>
                <li><span className="setup-step-number">03</span><div><h3>Check every morning</h3><p>Choose a time. Compare official pages first, then ask a small, lower-cost model to read only changed text. Show a short update when something needs your attention.</p></div></li>
                <li><span className="setup-step-number">04</span><div><h3>Keep it in your calendar</h3><p>Choose Google Calendar or Apple Calendar. Review dates before saving them. Automatic calendar sync is planned; calendar-file export works in the local app today.</p></div></li>
              </ol>
              <div className="setup-choices" role="group" aria-label="Setup preview choices">
                <label htmlFor="setup-agent">AI helper example<select id="setup-agent" value={agentChoice} onChange={event => setAgentChoice(event.currentTarget.value)}><option>QBot</option><option>ChatGPT</option><option>Claude</option></select></label>
                <label htmlFor="setup-time">Morning check time<input id="setup-time" type="time" required value={morningTime} onChange={event => setMorningTime(event.currentTarget.value)} /></label>
                <label htmlFor="setup-calendar">Your calendar<select id="setup-calendar" value={calendarChoice} onChange={event => setCalendarChoice(event.currentTarget.value)}><option>Google Calendar</option><option>Apple Calendar</option></select></label>
              </div>
              <p className="setup-note">Preview choices only. QBot, ChatGPT and Claude are provider examples, not verified CLI integrations. Nothing is installed, scheduled, connected or sent by this page. Sign-in, model access and pricing depend on the provider.</p>
            </div>
            <div>
              <div className="notification-stage" aria-label="Desktop notification prototype">
                <div className="desktop-bar"><span>Your computer / Compass</span><span>Preview only</span></div>
                <p className="sr-only">Notification preview: You have an update of your OPT. Four prepared language examples rotate. Choose a language below to read a still example.</p>
                <div className="notification-stack" data-auto={notificationAuto} data-paused={notificationPaused}>
                  {notificationCopies.map(alert => <article className="notification-window" key={alert.language} lang={alert.language} data-selected={notificationLanguage === alert.language} aria-hidden={notificationAuto || notificationLanguage !== alert.language}><header><span><Compass small /> Cal Student Compass</span><span>{alert.name}</span></header><h3>{alert.title}</h3><p>{alert.body}</p></article>)}
                </div>
                <div className="morning-preview"><h3>Your morning plan / preview</h3><p className="morning-line"><Check /> {morningTime || "Choose a time"} · your computer’s local time</p><p className="morning-line"><Check /> {agentChoice} · helper example</p><p className="morning-line"><Check /> {calendarChoice} · review before saving</p><p>Keep the app and computer running for local checks. Calendar reminders depend on your calendar settings.</p></div>
              </div>
              <div className="notification-controls" role="group" aria-label="Notification preview controls">
                <button className="notification-play" type="button" onClick={() => { if (!notificationAuto) { setNotificationLanguage("en"); setNotificationPaused(false); setNotificationAuto(true); } else { setNotificationPaused(previous => !previous); } }}>{!notificationAuto ? "Play preview" : notificationPaused ? "Continue preview" : "Pause preview"}</button>
                {notificationCopies.map(alert => <button type="button" key={alert.language} lang={alert.language} aria-pressed={!notificationAuto && notificationLanguage === alert.language} onClick={() => { setNotificationAuto(false); setNotificationPaused(false); setNotificationLanguage(alert.language); }}>{alert.name}</button>)}
              </div>
              <p className="setup-note notification-timing">English → Chinese → Vietnamese → Japanese · each for 3 seconds, with a soft transition. Pause or choose a language to read at your own pace.</p>
              <p className="setup-note notification-motion-note">Reduced motion is on. Choose a language for a still preview.</p>
              <p className="setup-note">Fictional F-1 OPT notification, not a new rule or personal deadline. These translations are prepared examples. Native desktop notifications are planned. J-1 Academic Training is a different process.</p>
              <a className="text-link" href="https://internationaloffice.berkeley.edu/students/employment/opt" target="_blank" rel="noopener noreferrer">Read Berkeley’s official OPT page <Arrow diagonal /></a>
            </div>
          </div>
          <div className="setup-value"><article><h3>Small checks, not long AI chats</h3><p>The plan is to compare pages before using AI. A small model would skim only changed text, with links and an adviser check for important decisions. A small model can still miss details.</p><p>Cost is not measured. The 0.1% claim is not verified and has no defined comparison budget. Actual cost depends on the provider, model, page length and check frequency.</p></article><article><h3>Less to keep in your head</h3><p>One short update. Your next step. A date in the calendar you already use. The goal is to spend less effort checking pages and remembering follow-ups.</p><p>That benefit is a design goal, not a measured reduction in stress or mental effort.</p></article></div>
          <details className="setup-today" id="setup-today"><summary>How to run the local prototype today</summary><p>This is the developer setup, not the planned one-click installer. You need the project source, Node.js 24 or newer, and Docker with Compose running.</p><ol><li>In the changedetection.io project folder, start the page monitor.<pre><code>docker compose up -d</code></pre></li><li>In a second terminal, from the same project folder, start Compass.<pre><code>{"cd companion\nnpm start"}</code></pre></li><li>Open Compass at <code>http://127.0.0.1:4173</code>. Open the separate monitor at <code>http://127.0.0.1:5000</code>. Port 5000 may conflict with AirPlay on macOS.</li><li>Find the key in the monitor’s Settings → API. In Compass Settings, save the local monitor URL and API key. Select Check sources. Enable automatic checks if you want background updates; keep both services running. The current app uses an interval, not a fixed morning time. Keep your API key private.</li><li>Export pending, confirmed task dates as a calendar file (.ics). Import it into Google Calendar or Apple Calendar and add reminders there. The export has no built-in reminder alarms. Re-export when your dates change; this is not live sync.</li></ol><p>The current app does not automatically install an agent CLI or show native desktop pop-ups. This Canvas does not run any of these commands.</p></details>
        </section>
        <div className="premise"><p>Spend less time reading rules<br />Spend more time on your studies</p><span>One place to find page changes, save important dates, and plan your next steps.</span></div>
        <section className="section problem-layout" id="why-compass" aria-labelledby="why-title">
          <div><p className="eyebrow">Why this matters</p><h2 className="section-title" id="why-title">Hard words<br />should not stop you</h2><p className="section-description">When English is your second language, a long visa page can take time to read. You may still be unsure what it means for you.</p></div>
          <div>
            <article className="pain-row"><span className="number">01</span><div><h3>The words are hard</h3><p>Visa pages use words you may not know. The planned AI helper would explain them in short, simple sentences.</p></div></article>
            <article className="pain-row"><span className="number">02</span><div><h3>The information is in many places</h3><p>You may need government, school, and sponsor pages. Keep the links and page changes together.</p></div></article>
            <article className="pain-row"><span className="number">03</span><div><h3>You are not sure what to do next</h3><p>Save dates after you check them with your adviser. Use a task list so you do not have to remember every step.</p></div></article>
          </div>
        </section>
      </div>
    <section className="how" id="how-compass" aria-labelledby="how-title"><div className="container section">
      <div className="section-header"><div><p className="eyebrow">Input → AI agents → Output</p><h2 className="section-title" id="how-title">From a hard email<br />to a clear next step</h2></div><p>Follow a real school email through two planned AI helpers. This animation shows prepared text, not a live AI answer.</p></div>
      <div className="case-heading"><h3>{policyDemo.title}</h3><p>Email dated <time dateTime={policyDemo.emailDate}>Nov 18, 2026</time> · source snapshot checked {policyDemo.checkedLabel} · not live monitoring</p></div>
      <div className="evidence-controls" role="group" aria-label="Sources for the workflow"><span>Include in the demo</span><button type="button" aria-pressed={evidenceMode === "official"} onClick={() => selectEvidence("official")}>Email + Berkeley + DHS</button><button type="button" aria-pressed={evidenceMode === "email-only"} onClick={() => selectEvidence("email-only")}>Email only</button></div>
      <div className="case-inputs">
        <article className="email-excerpt"><span>INPUT / school email excerpt</span><blockquote>“{policyDemo.email.excerpt}”</blockquote><p>Displayed sender: {policyDemo.email.displayedSender}<br />{policyDemo.email.verification}</p><details><summary>Read the visible D/S section</summary>{policyDemo.email.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}<p>{policyDemo.email.limit}</p></details></article>
        <div className="source-list"><span>{evidenceMode === "official" ? "INPUT / saved official pages" : "INPUT / official pages not included"}</span>{evidenceMode === "official" ? policyDemo.sources.map(source => <article className="source-entry" id={source.id} key={source.id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.agency} · {source.title} <Arrow diagonal /></a><blockquote>“{source.quote}”</blockquote><details><summary>Check source dates and limits</summary><p>{source.status} · {policyDemo.checkedLabel}</p><p>Published: {source.publishedAt ?? "not stated in the checked page text"}<br />Retrieved: <time dateTime={source.retrievedAt}>{source.retrievedAt}</time> · UTC</p><p>{source.note}</p></details></article>) : <p className="missing-evidence">The email is still available, but the official pages are not included in this run. The prepared answer will say the claim could not be checked.</p>}</div>
      </div>
      <div className="evidence-controls" role="group" aria-label="Workflow visa type"><span>Sample student</span><button type="button" aria-pressed={visa === "F-1"} onClick={() => selectVisa("F-1")}>F-1</button><button type="button" aria-pressed={visa === "J-1"} onClick={() => selectVisa("J-1")}>J-1</button></div>
      <div className="language-controls"><label htmlFor="explanation-language">Read the explanation in</label><select id="explanation-language" value={language} onChange={event => setLanguage(event.currentTarget.value as Language)}><option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">中文（简体）</option><option value="vi" lang="vi">Tiếng Việt</option></select></div>
      <p className="translation-note">Prepared translation examples, not live AI or official translations. Original English sources stay unchanged. Check them with your adviser.</p>
      <div className="flow-toolbar">
        <p><strong>Workflow demo</strong><span className="flow-timing"> · 6 seconds per step</span> · planned AI, not a live run</p>
        <div className="flow-controls"><button type="button" className="flow-run" onClick={runFlow}>{flowPhase === "idle" ? "Run demo" : "Run again"} <Arrow /></button>{flowPhase !== "idle" && flowPhase !== "done" && <button type="button" className="flow-pause" aria-pressed={flowPaused} onClick={() => setFlowPaused(previous => !previous)}>{flowPaused ? "Continue" : "Pause"}</button>}<button type="button" className="flow-instant" onClick={showFlowResult}>Show result without motion</button></div>
      </div>
      <div className="system-flow" key={flowRun} data-phase={flowPhase} data-paused={flowPaused} aria-label="Email and selected sources pass to a source-checking agent, then an explaining agent, then output">
        <article className="flow-node flow-input" data-active={flowPhase === "input"}><span className="number">01 / INPUT</span><h3>The email and sources</h3><ul><li>The visible D/S email section</li><li>{evidenceMode === "official" ? "Berkeley and DHS page snapshots" : "No official-page evidence"}</li><li>{visa} sample · {copy.name} explanation</li></ul><div className="flow-sample"><span>A real phrase to explain</span><p>“preserves the longstanding D/S framework”</p></div>{flowPhase === "input" && <div className="flow-progress" onAnimationEnd={() => setFlowPhase("reader")} aria-hidden="true"><span /></div>}</article>
        <div className="flow-link link-one" aria-hidden="true"><Arrow /><span className="flow-packet" /></div>
        <article className="flow-node flow-reader" data-active={flowPhase === "reader"}><span className="number">02 / AI AGENT</span><h3>Check the sources</h3><ul><li>Check the email’s claim</li><li>Separate updates from old text</li><li>Pass quotes, links and limits</li></ul><div className="flow-sample"><span>Prepared handoff</span><p>{["explainer", "output", "done"].includes(flowPhase) ? evidenceMode === "official" ? "Berkeley and DHS both report the court decision. Later court updates are not checked." : "No official pages included. The email’s claim is not checked." : "Waiting for the saved input"}</p></div>{flowPhase === "reader" && <div className="flow-progress" onAnimationEnd={() => setFlowPhase("explainer")} aria-hidden="true"><span /></div>}</article>
        <div className="flow-link link-two" aria-hidden="true"><Arrow /><span className="flow-packet" /></div>
        <article className="flow-node flow-explainer" data-active={flowPhase === "explainer"}><span className="number">03 / AI AGENT</span><h3>Explain in your language</h3><ul><li>Use {copy.name} and explain hard words</li><li>Keep English source links and limits</li><li>Prepare adviser questions</li></ul><div className="flow-sample"><span>Prepared explanation</span><p lang={["output", "done"].includes(flowPhase) ? language : "en"}>{["output", "done"].includes(flowPhase) ? `${copy.glossary[1].term} = ${copy.glossary[1].meaning}` : "Waiting for the first helper"}</p></div>{flowPhase === "explainer" && <div className="flow-progress" onAnimationEnd={() => setFlowPhase("output")} aria-hidden="true"><span /></div>}</article>
        <div className="flow-link link-three" aria-hidden="true"><Arrow /><span className="flow-packet" /></div>
        <article className="flow-node flow-output" data-active={flowPhase === "output" || flowPhase === "done"}><span className="number">04 / OUTPUT</span><h3>A next step to check</h3><ul><li>A short, careful explanation</li><li>{evidenceMode === "official" ? "Source links and checked dates" : "A clear missing-source warning"}</li><li>No automatic personal deadlines</li></ul><div className="flow-sample"><span>Prepared result · not legal advice</span><p lang={["output", "done"].includes(flowPhase) ? language : "en"}>{["output", "done"].includes(flowPhase) ? evidenceMode === "official" ? copy.summary[0] : copy.emailOnly : "Your prepared result will appear here"}</p></div>{flowPhase === "output" && <div className="flow-progress" onAnimationEnd={() => setFlowPhase("done")} aria-hidden="true"><span /></div>}</article>
      </div>
      <div className="flow-status" role="status" aria-live="polite">{flowPaused ? "Paused — choose Continue to keep going" : flowMessages[flowPhase]}</div>
      {["output", "done"].includes(flowPhase) && <div className="prepared-result">
        <article lang={language}><p className="result-label" lang="en">OUTPUT / prepared {copy.name} example for {visa}</p><h3>{copy.title}</h3>{evidenceMode === "official" ? <><ul>{copy.summary.map(sentence => <li key={sentence}>{sentence}</li>)}</ul><p lang="en"><a className="text-link" href={policyDemo.sources[0].url} target="_blank" rel="noopener noreferrer">Read Berkeley’s report in English <Arrow diagonal /></a></p><p lang="en"><a className="text-link" href={policyDemo.sources[2].url} target="_blank" rel="noopener noreferrer">Read the DHS notice in English <Arrow diagonal /></a></p></> : <p className="missing-evidence">{copy.emailOnly}</p>}<p>{copy.limits}</p></article>
        <article lang={language}><h3>{copy.wordsTitle}</h3><dl className="glossary">{copy.glossary.map(item => <div key={item.term}><dt>{item.term}</dt><dd>{item.meaning}</dd></div>)}</dl><p><b>{copy.nextStep}</b><br />{visa === "F-1" ? copy.askF1 : copy.askJ1} “{copy.question}”</p><p>{copy.warning}</p></article>
        <div className="adviser-handoff" lang="en"><h3>Go straight to Berkeley International Office</h3><a className="source-button" href={bioAdvisingUrl} target="_blank" rel="noopener noreferrer">Open BIO student advising <Arrow diagonal /></a><p>For UC Berkeley students. Opens the official advising page with email, virtual and in-person options. Your question is not sent and no appointment is booked by this demo.</p>{visa === "J-1" && <p>Check the sponsor on your DS-2019 first. If your sponsor is not Berkeley, use your sponsor’s advising service instead.</p>}</div>
      </div>}
      <div className="flow-check"><Check /><p><strong>You check the result</strong> · AI can make mistakes. Read the official page and ask your adviser before you act. Only add a deadline after you check the date.</p></div>
      <p className="flow-note"><strong>Works now in the local app:</strong> page change tracking, tasks, and calendar export. <strong>Planned:</strong> AI agents, simple explanations, and live mother-language translation. This Canvas uses a transcribed email excerpt, saved source text, and explanations and translations we prepared. The BIO button opens the official website; it does not send documents, questions or appointment requests. The animation does not run AI or check new court updates.</p>
    </div></section>
    <div className="container">
      <section className="section trust" aria-labelledby="trust-title">
        <div><p className="eyebrow">Know what to trust</p><h2 className="section-title" id="trust-title">A helper<br />not a visa adviser</h2><ul className="trust-list"><li><Check /> Check the official page, not just the AI answer</li><li><Check /> Add dates you have checked with your adviser</li><li><Check /> F-1 and J-1 have different work rules</li><li><Check /> Keep your computer on for page tracking</li></ul></div>
        <aside className="trust-note"><h3>Your adviser still makes a difference</h3><p>For F-1, ask your school’s international student adviser, also called a DSO. For J-1, ask the sponsor listed on your DS-2019 form. A sponsor is the organization responsible for your J-1 program.</p><p className="trust-caption">This is an independent student project. It is not part of UC Berkeley, the University of California, or the government. It cannot approve a visa or give you work permission.</p></aside>
      </section>
      <section className="section faq" id="compass-faq" aria-labelledby="faq-title">
        <div><p className="eyebrow">Common questions</p><h2 className="section-title" id="faq-title">Things to know</h2></div>
        <div>
          <details><summary>Does the AI work now?</summary><p>Not yet. The AI agents on this page show our planned design. The demo uses text we wrote, not a live AI answer. The current app tracks page changes and helps you manage tasks and dates.</p></details>
          <details><summary>Can I read the explanation in my language?</summary><p>The email demo includes prepared English, Simplified Chinese and Vietnamese explanations. The notification preview also includes Japanese. Live mother-language translation is planned. These are not official translations; keep the original English source and check with your adviser.</p></details>
          <details><summary>Can I install the desktop app now?</summary><p>The one-click installer and automatic agent CLI setup are planned. You can run the local developer prototype today using Node.js and Docker. Open “How to run the local prototype today” in the setup section for the steps. The preview does not install software or sign you in.</p></details>
          <details><summary>Will it add dates to my calendar automatically?</summary><p>Not yet. The current app exports a calendar file for Google Calendar or Apple Calendar. Import it and set reminders in your calendar. Direct sync, fixed morning checks and native pop-ups are planned. Review personal dates with your adviser before saving them.</p></details>
          <details><summary>Does the Berkeley button send my email?</summary><p>No. It takes you to Berkeley International Office’s official student advising page. You decide what to send or whether to use virtual or in-person advising. No question or appointment request is submitted by Compass.</p></details>
          <details><summary>Can I use this instead of a visa adviser?</summary><p>No. This tool helps you organize information. It does not give legal advice. Ask your school adviser, J-1 sponsor, or an immigration lawyer about your situation.</p></details>
          <details><summary>What do CPT, OPT, and Academic Training mean?</summary><p>CPT and OPT are types of work permission for F-1 students. Academic Training is work permission for J-1 students. They have different rules. Ask your school adviser or sponsor which rules apply to you.</p></details>
          <details><summary>Will I get reminders when my computer is off?</summary><p>Not from the local app. Your computer and the app must be running. You can save your tasks to a calendar and set reminders in your calendar app.</p></details>
          <details><summary>Does it cover every school?</summary><p>No. School information starts with Berkeley. Other schools and J-1 sponsors may have different rules. Check the pages for your own school and sponsor.</p></details>
          <details><summary>Does this demo use my personal information?</summary><p>The email example shows only the supplied D/S text, not recipient details. Tasks and dates are fictional. This Canvas does not read more documents or send information to an AI service. It can save the sample choices you make.</p></details>
        </div>
      </section>
      <section className="closing" aria-labelledby="closing-title"><h2 id="closing-title">Less time reading<br />More time studying</h2><p>See how the email becomes a clear next step to check.</p><a href="#how-compass">See the email demo <Arrow /></a></section>
    </div>
    </main>
    <div className="container">
      <footer className="footer">
        <a className="brand" href="#compass-main"><Compass small /><span>Cal Student Compass</span></a>
        <p>
          Independent student project · starts with Berkeley<br />
          Not legal advice. Check with your school adviser or J-1 sponsor.<br />
          Canvas demo · not a published website.<br />
          <a className="text-link" href={projectRepositoryUrl} target="_blank" rel="noopener noreferrer">View source on GitHub <Arrow diagonal /></a>
        </p>
      </footer>
    </div>
  </div>;
}
