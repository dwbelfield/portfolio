/**
 * Single source of truth for site copy. Facts here come from Derek's
 * resumes (Chief of Staff and Technical Program Manager versions).
 * Edit this file to change what the site says; components only render it.
 */

import { facts as measured } from "./facts";

/** Mythener's to-date figures, measured by scripts/refresh-facts.mjs (see ./facts). */
const f = measured.mythener;

export const site = {
  name: "Derek Belfield",
  role: "AI enablement · Technical Program Manager · Marine Corps veteran",
  /** What follows his name in the home page title and on the social card. */
  title: "Technical Program Manager and AI enablement",
  location: "Dallas–Fort Worth, TX",
  email: "dwbelfield@gmail.com",
  linkedin: "https://linkedin.com/in/dwbelfield",
  linkedinLabel: "linkedin.com/in/dwbelfield",
  url: "https://derekbelfield.com",
  /** Under 155 characters; what engines quote when they have nothing better. */
  description:
    "Derek Belfield: AI enablement and technical program management. Ships production software with AI agents. Open to roles, remote or relocation.",
  intro:
    "I put AI to work inside real operations. Eight years owning safety-critical technical programs in Marine aviation, six years running operations in payments and consumer products, and a production software platform built by AI agents working from my specification. I find the constraint holding the schedule, remove it, and leave a team that can run the tooling without me.",
  pullQuote:
    "Things rarely fail because nobody knew. They fail because nobody was watching the date.",
};

/**
 * The resumes offered for download, one per kind of role. Each is a file in
 * `public/resume/`, exported from the Word original with the phone number
 * taken out. `focus` is the line under the role in the list.
 */
export const resumes = [
  { label: "Technical Program Manager", focus: "Safety-critical and infrastructure programs", href: "/resume/Derek-Belfield-Technical-Program-Manager.pdf" },
  { label: "Chief of Staff", focus: "Portfolio operations and projects for an owner", href: "/resume/Derek-Belfield-Chief-of-Staff.pdf" },
  { label: "Program Manager", focus: "Payments compliance and card network rules", href: "/resume/Derek-Belfield-Program-Manager-Payments.pdf" },
  { label: "Senior TPM, AI governance", focus: "Audit remediation and regulated programs", href: "/resume/Derek-Belfield-Senior-TPM-AI-Governance.pdf" },
  { label: "Product Manager", focus: "Internal platforms, operations tooling and AI systems", href: "/resume/Derek-Belfield-Product-Manager.pdf" },
];

export type Stat = {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  label: string;
  from?: string;
  /** Shown in place of the counted value where the figure is a range, such as "4–6". */
  text?: string;
  /** Show a thousands separator. Leave off for years. */
  grouped?: boolean;
};

/** Chapter headers drawn live on a canvas (see components/hero). */
export type HeroScene = "payments" | "floor" | "oracle" | "signal";

export type Chapter = {
  slug: string;
  index: string;
  name: string;
  org: string;
  descriptor: string;
  period: string;
  location: string;
  roles: string[];
  chaos: string;
  order: string;
  summary: string;
  stats: Stat[];
  bullets: string[];
  link?: { href: string; label: string };
  /** "chapter" is an employer; "side" is a company or product of Derek's own. */
  kind?: "chapter" | "side";
  /** Optional live-drawn header. Takes the place of the video when both are set. */
  hero?: { scene: HeroScene; alt: string };
  /** Optional looping background video for the chapter header (path under /public). */
  video?: { src: string; alt: string; rate?: number; opacity?: number; poster?: string };
  /** Organisation logo, white on transparent (path under /public). */
  logo?: { src: string; alt: string; width: number; height: number };
  /** One line under the descriptor saying who built what, where the work was shared. */
  credit?: string;
};

export const chapters: Chapter[] = [
  {
    slug: "marine-corps",
    logo: { src: "/media/logos/usmc.png", alt: "United States Marine Corps eagle, globe, and anchor", width: 617, height: 640 },
    index: "01",
    name: "United States Marine Corps",
    org: "USMC",
    descriptor: "Aviation logistics, maintenance & operations",
    period: "2012 – 2020",
    location: "Okinawa, Japan · Craven County, NC",
    video: {
      src: "/media/usmc-v22-1440.mp4",
      alt: "Wireframe MV-22B Osprey of VMM-265 in a hover, rotors turning",
      poster: "/media/usmc-v22-still.jpg",
    },
    roles: [
      "Senior Operations Manager",
      "Senior Production Manager",
      "Business Process Analyst",
      "Technical Supervisor",
      "Production Manager",
    ],
    chaos:
      "Paper tracking. A three-year parts backlog. A shop coded priority 9 when the governing regulation specified priority 3.",
    order:
      "A digital tracking system that outlived my tenure and became the model adopted across the Navy and Marine Corps.",
    summary:
      "Eight years of ownership over safety-critical programs: aviation life support systems, CBRN protective equipment, ammunition and explosives certification, and maintenance production control.",
    stats: [
      { value: 98.3, decimals: 1, suffix: "%", label: "Parts ready for issue", from: "from 15.1%" },
      { value: 3, suffix: " mo", label: "Time to replenish", from: "from 36 months" },
      { value: 7, suffix: " days", label: "International purchasing turnaround", from: "from 90 days" },
      { value: 295, label: "Lean Six Sigma students trained", from: "across 13 courses" },
    ],
    bullets: [
      "Cleared a three-year parts backlog after finding the shop coded priority 9 when the regulation specified priority 3. Parts availability went from 15.1% to 98.3% and replenishment time from 36 months to 3, eliminating a standing three-day customer downtime.",
      "Built the digital tracking system that replaced paper for parts, status, and accountability. Recognized by the inspection team at two separate sites, then adopted as the model across the Navy and Marine Corps.",
      "Rewrote the qualification standard for the entire trade at the Training & Readiness Working Group. Adopted service-wide.",
      "Established the CBRN protective equipment program in Okinawa, bringing in-house four shipping containers of equipment that had previously been sent back to the United States for inspection every cycle.",
      "Seated on the Ammunition & Explosives Certification Program Board as its only non-ordnance member, with sign-off authority on explosives-handling certification for every technician in the shops.",
      "Relieved the maintenance sign-off bottleneck by training four quality assurance representatives and six inspectors.",
      "Led 60 people across five divisions and $1.4M in assets. 46 direct reports in a later assignment.",
      "Six Sigma coach on three improvement projects. Instructed 13 Lean Six Sigma Yellow and Green Belt courses, training 295 students.",
      "Zero discrepancies across two organizational audits. Navy and Marine Corps Commendation Medal, twice.",
    ],
  },
  {
    slug: "rallypay",
    link: { href: "https://www.crunchbase.com/organization/rally-org", label: "RallyPay on Crunchbase" },
    hero: { scene: "payments", alt: "Transactions streaming through a payment gateway, with attacks stopped at the gate" },
    video: { src: "/media/rallypay.mp4", alt: "Abstract payments network footage", rate: 0.6, opacity: 40 },
    logo: { src: "/media/logos/rallypay.png", alt: "RallyPay mark", width: 474, height: 640 },
    index: "02",
    name: "RallyPay",
    org: "RallyPay",
    descriptor: "Payments infrastructure",
    period: "2020 – 2026",
    location: "Dallas, TX",
    roles: ["Director of Operations", "Chief Operating Officer", "Consultant"],
    chaos:
      "A payments company scaling fast. Inbound support volume up 400%. Card-testing attacks hammering the gateway. Compliance obligations across PCI, KYC/AML, NACHA, and the card networks.",
    order:
      "An operating cadence between decision and delivery, a compliance program that never failed an examination, and a security layer that cut attacks by 99%.",
    summary:
      "Nearly six years across three roles, from Director of Operations to COO, then retained by the CEO post-transition to advise on operations, risk, and compliance continuity.",
    stats: [
      { value: 99, suffix: "%", label: "Fewer card-testing attacks" },
      { value: 32, suffix: "%", label: "Fewer chargebacks" },
      { value: 45, suffix: "%", label: "Lower projected infrastructure cost" },
      { value: 44, suffix: "%", label: "Same-day ticket resolution", from: "from 3.4%" },
    ],
    bullets: [
      "Ran company operations reporting to the CEO. Owned the operating cadence and the accountability layer between decision and delivery.",
      "Owner of record for PCI, KYC/AML, transaction monitoring, NACHA, and card network rules. Named on the filing for every merchant acquirer examination, with no failed examinations.",
      "Deployed a payments security microservice that cut card-testing attacks 99% and chargebacks 32%.",
      "Implemented a proprietary onboarding and underwriting microservice, reducing processing time 33%.",
      "Led an architectural overhaul that cut projected infrastructure costs 45%.",
      "Developed a multi-vendor gateway service, reducing COGS 5.6% and unlocking new strategic verticals.",
      "Executed a pricing initiative that lifted card authorization rates 11% and gross profit 5.7%.",
      "As Director of Operations, raised same-day support ticket resolution from 3.4% to 44% while inbound volume grew 400%.",
      "Launched fraud prevention features and training that prevented $375.5K in fraud within six months.",
      "Led a $1M UI/UX overhaul, delivered on time and under budget.",
    ],
  },
  {
    slug: "pmb-companies",
    hero: { scene: "floor", alt: "A production floor where six divisions run and one is always being rebuilt" },
    video: { src: "/media/pmb-loop.mp4", alt: "Warehouse and production floor footage", rate: 0.6, opacity: 35 },
    index: "03",
    name: "PMB Companies",
    org: "PMB Companies",
    descriptor: "A portfolio of manufacturing, brand, and storefront companies",
    period: "Apr – Oct 2026",
    location: "Salado, TX",
    roles: ["Chief of Staff"],
    chaos:
      "One owner, a dozen businesses, two facilities, four kinds of operation, and decisions that arrive on a few days' notice. Nothing between the decision and the floor except whoever picks it up.",
    order:
      "A chief of staff who owns the follow-through: six production divisions stood up in six months, a safety program adopted at every site, and four to six launches in flight at any time without the owner watching the date.",
    summary:
      "Right hand to the owner of PMB Companies for seven months in 2026. I turned his decisions into shipped outcomes across manufacturing, brands, storefronts, and B2B services, from vendor contract to first production run.",
    stats: [
      { value: 6, label: "Production divisions stood up", from: "in six months" },
      { value: 350, prefix: "~$", suffix: "K", label: "Production equipment brought into service" },
      { value: 6, text: "4–6", label: "Launches in flight at any time", from: "most on days of notice" },
      { value: 5, label: "Parts of the safety program, written from scratch", from: "adopted at every site" },
    ],
    bullets: [
      "Stood up six new production divisions from a standing start in six months: wide-format print, apparel customization, spin-cast metal and metal customization, chemical repackaging and fragrance blending, soil amendments, and food. Sourced raw materials, bought and installed equipment, laid out workstations, hired the staff.",
      "Ran four to six concurrent launches at a time, most initiated on a few days of notice.",
      "Negotiated and closed vendor contracts across chemicals, feedstock, and equipment, including reopening suppliers who had previously refused to sell to us.",
      "Opened B2B accounts and closed partnerships that added a third revenue channel to the business.",
      "Wrote the company safety and compliance program from scratch: hazard communication, lockout/tagout, emergency action plans, PPE, respiratory protection. Drove adoption across every site.",
      "Specified, sourced, and installed roughly $350K in production equipment across two facilities. Ran repair-versus-replace analysis on legacy equipment and retired an unprofitable line.",
    ],
  },
  {
    slug: "mythener",
    kind: "side",
    hero: { scene: "oracle", alt: "A sphere of linked story facts, read by a sweeping ring that flags and resolves contradictions" },
    index: "01",
    name: "Mythener",
    org: "Mythener",
    descriptor: "The OS of indie publishing",
    period: "2026 – Present",
    location: "Co-founder",
    roles: ["Co-Founder"],
    logo: { src: "/media/logos/mythener.png", alt: "Mythener emblem", width: 640, height: 616 },
    chaos:
      "An author's manuscript, outline, story bible, editor notes, beta feedback, and publication files live in six tools that do not know about each other. Across a series, nobody can answer the only question that matters: what is true at this point in this story?",
    order:
      "One workspace where the prose builds the story bible, confirmed facts keep their authority, and a continuity engine checks the manuscript before a reader ever sees it. Built by AI coding agents from my specification, and live at mythener.com.",
    summary:
      `Co-founded from my own need as a series author, and the clearest example of how I work with AI. I wrote the product specification, set the design direction, and designed the Delphi Engine myself: a continuity-review system that chains embedding retrieval, LLM analysis, and a decision model, iterated until it ran 12 reviews and 145 checks on every manuscript. AI coding agents wrote the code from the spec: ${f.prs} pull requests and about ${f.tests} automated tests, on Cloudflare.`,
    stats: [
      { value: f.prsValue, grouped: true, label: "Pull requests by AI coding agents", from: "524 in the first four weeks" },
      { value: f.testsValue, prefix: "~", grouped: true, label: "Automated tests in the codebase" },
      { value: 74, label: "Numbered requirements in the product spec" },
      { value: 145, label: "Checks in the Delphi Engine", from: "across 12 reviews" },
    ],
    bullets: [
      "Originated the product and wrote the full specification: 74 numbered requirements, domain contracts, acceptance scenarios, and a dependency-ordered implementation plan.",
      "Set the visual direction, ancient Greece meets the future, and locked it as a platform design system with a drift guard in the build.",
      "Designed the Delphi Engine iteratively: embedding retrieval over the manuscript and story bible, LLM analysis, and a decision model that gates what reaches the author.",
      `Shipped it with AI coding agents working from the spec, on Cloudflare Workers, D1, and R2: ${f.prs} pull requests and ${f.commits} commits, 524 of those pull requests in the first four weeks.`,
      `Kept the agents honest with about ${f.tests} automated tests and a check suite that every release build has to pass.`,
      "Priced and launched it: author, press, house, and enterprise tiers, free for every author until January 1, 2027.",
    ],
    link: { href: "https://mythener.com", label: "mythener.com" },
  },
  {
    slug: "zenblis",
    kind: "side",
    hero: { scene: "signal", alt: "A map of dots that go stale and are refreshed by waves from each care community" },
    video: { src: "/media/zenblis-loop.mp4", alt: "Zenblis brand footage", rate: 0.7, opacity: 45 },
    logo: { src: "/media/logos/zenblis.png", alt: "Zenblis mark", width: 638, height: 640 },
    index: "02",
    name: "Zenblis",
    org: "Zenblis",
    descriptor: "AI-native senior care marketplace",
    credit: "Built with a co-founder I served with in the Marines: he leads the engineering, I run design, brand, and go-to-market.",
    period: "2026 – Present",
    location: "Co-founder",
    roles: ["Co-Founder"],
    chaos:
      "Families asking ChatGPT about a community and getting years-old complaints repeated as fact. Referral agencies paid to point you somewhere. Directories too thin to help anyone.",
    order:
      "An AI-native marketplace and directory I conceived and designed end to end: the brand, the front-end experience, the go-to-market motion, the content and SEO system, and the facility outreach engine.",
    summary:
      "My idea, co-founded in 2026. I designed the product experience and brand, landed the first customers, and built the operating foundation for autonomous agents across research, content, social media, and community outreach. Partner-run day to day, with my ongoing ownership of GTM systems.",
    stats: [
      { value: 5, label: "AI agents on the go-to-market team", from: "four specialists and a chief of staff" },
      { value: 33, label: "Sections in the agents' operating rules", from: "version 1.0, since September 2026" },
      { value: 0, prefix: "$", label: "Spending an agent can authorize", from: "they recommend, a person decides" },
    ],
    bullets: [
      "Built the go-to-market motion from zero, with agent workflows spanning research, content production, social media, and community outreach.",
      "Designed the content and SEO system that drives organic discovery.",
      "Built the facility outreach engine that fills the supply side of the marketplace.",
      "Partner-run day to day, with an ongoing co-founder role.",
    ],
    link: { href: "https://zenblis.com", label: "zenblis.com" },
  },
];

/** The three employers: `span` is each one's share of the fourteen years, for the bar on the home page; `scope` is who and what he led there. */
export const career = [
  { slug: "marine-corps", name: "Marine Corps", years: "2012 – 2020", roles: "Production Manager → Senior Operations Manager", scope: "Led 60 people across five divisions and $1.4M in assets.", color: "#8E9AA4", span: 8 },
  { slug: "rallypay", name: "RallyPay", years: "2020 – 2026", roles: "Director of Operations → COO → Consultant", scope: "Reported to the CEO. Led both engineering teams and customer success.", color: "#CF7954", span: 5.8 },
  { slug: "pmb-companies", name: "PMB Companies", years: "Apr – Oct 2026", roles: "Chief of Staff", scope: "Right hand to the owner across 16 brands and two facilities.", color: "#91C8D9", span: 0.7 },
];

/** The two 2026 products: each card opens the live platform, and links to its chapter as a case study. */
export const products = [
  {
    name: "Mythener",
    site: "https://mythener.com",
    siteLabel: "mythener.com",
    caseStudy: "/work/mythener/",
    image: "/media/screens/mythener-dashboard.jpg",
    alt: "The Mythener author dashboard: the current book, writing stats, a words-written chart, and Delphi Engine recommendations waiting",
    blurb: `A publishing platform AI agents built from my spec. ${f.prs} pull requests, about ${f.tests} tests.`,
  },
  {
    name: "Zenblis",
    site: "https://zenblis.com",
    siteLabel: "zenblis.com",
    caseStudy: "/work/zenblis/",
    image: "/media/screens/zenblis-home.jpg",
    alt: "The Zenblis home page: a search for senior living over a map of rated communities",
    blurb: "Built with a co-founder: he leads the engineering, I run go-to-market with an agent team.",
  },
];

export type Transformation = {
  /** Starting number, or a short phrase when there is no number to count from. */
  from?: number;
  fromText?: string;
  to: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  label: string;
  note?: string;
};

/** Before-and-after pairs, all Derek's own outcomes. Counters run from -> to. */
export const transformations: Transformation[] = [
  { from: 15.1, to: 98.3, decimals: 1, suffix: "%", label: "Parts ready for issue" },
  { from: 36, to: 3, suffix: " months", label: "Time to replenish" },
  { from: 90, to: 7, suffix: " days", label: "International purchasing turnaround" },
  { from: 3.4, to: 44, decimals: 1, suffix: "%", label: "Same-day ticket resolution", note: "while inbound volume grew 400%" },
  { fromText: "Under attack", to: 99, prefix: "−", suffix: "%", label: "Card-testing attacks", note: "chargebacks down 32% alongside" },
  { fromText: "Standing start", to: 6, label: "Production divisions stood up", note: "in six months" },
];


/** The career in six figures, for the top of the About page. Each is stated in full on a chapter page. */
export const facts: Stat[] = [
  { value: 14, label: "Years inside highly regulated industries", from: "aviation, payments, manufacturing" },
  { value: 0, label: "Failed audits or examinations", from: "aviation safety and payments" },
  { value: 60, label: "Largest team led", from: "five divisions, $1.4M in assets" },
  { value: 295, label: "Lean Six Sigma students trained", from: "across 13 courses" },
  { value: 2, label: "Systems adopted across the Navy and Marine Corps", from: "both outlived my tenure" },
  { value: f.prsValue, grouped: true, label: "Pull requests shipped by AI agents", from: "from a specification I wrote" },
];

export const principles = [
  {
    title: "Follow-through",
    body: "I write down what got decided, who has it, and when it lands. Then I go get it. Things rarely fail because nobody knew. They fail because nobody was watching the date.",
  },
  {
    title: "Systems that stick",
    body: "Anyone can roll out a tracker. The test is whether it is still running in month six, after the novelty wears off and the first person tries to route around it. Mine have been.",
  },
  {
    title: "Filtering",
    body: "I handle what I can handle. If I am bringing it to you, there is a reason, and I will have already done the work to make the decision a short one.",
  },
  {
    title: "Range",
    body: "I read a P&L and a hazard communication plan with the same attention. Equally at home on a production floor and in a software engineering standup.",
  },
  {
    title: "AI-first",
    body: "Every system I build now assumes AI in the loop: intake, tracking, documentation, and the first pass on analysis. People make the decisions. The tooling keeps the date.",
  },
  {
    title: "Method",
    body: "Lean Six Sigma Green Belt. Agile delivery. AI-first operating workflows. Process design, trend analysis, repair-versus-replace, vendor negotiation, compliance program build, safety program build.",
  },
];

export const services = [
  {
    title: "AI readiness walkthrough",
    body: "I walk your intake, scheduling, quoting, and follow-up, and hand you a short list of where AI pays for itself now.",
  },
  {
    title: "Team training",
    body: "Hands-on sessions on your own documents. I taught 13 Lean Six Sigma courses to 295 students the same way.",
  },
  {
    title: "Workflow and agent builds",
    body: "Intake, follow-up, paperwork, and first drafts, rebuilt on the tools you already pay for.",
  },
  {
    title: "Guardrails and AI policy",
    body: "What can go into a model and who checks what comes out, from someone who owned payments compliance and never failed an examination.",
  },
  {
    title: "Operating cadence",
    body: "Who owns what, when it lands, and a system that keeps it visible after the novelty wears off.",
  },
  {
    title: "Fractional AI lead",
    body: "Ongoing advice on what to automate, what to buy, and what to leave alone. Retainer or by the project.",
  },
];

export const engagement = [
  {
    step: "01",
    title: "A conversation",
    body: "Thirty minutes on what is broken, what has been tried, and what a good outcome looks like. No deck.",
  },
  {
    step: "02",
    title: "A short written plan",
    body: "What got decided, who has it, and when it lands. Short enough to read, specific enough to hold people to.",
  },
  {
    step: "03",
    title: "Execution and handoff",
    body: "I do the work alongside your team and hand off a system built to still be running in month six.",
  },
];

export type Book = {
  title: string;
  number: string;
  status: string;
  blurb?: string;
  href?: string;
};

/** Derek's fiction, published as D. W. Belfield. Facts from dwbelfield.com. */
export const author = {
  penName: "D. W. Belfield",
  site: "https://dwbelfield.com",
  siteLabel: "dwbelfield.com",
  series: "The Scourge Wars",
  seriesBlurb:
    "A twelve-book dark LitRPG saga. A murdered politician is revived by an exiled goddess and must turn refugees into a predatory army.",
  claim: "#1 Amazon Best Seller, Military Fiction",
  intro:
    "I write under the name D. W. Belfield. The Scourge Wars is a twelve-book saga; three of its books have hit the Amazon bestseller list, and books four and five arrive in late 2026. The series is where the long-form muscle comes from, and where Mythener came from too: I built the tool I needed to keep a world of this size consistent.",
  links: [
    { label: "Author site", href: "https://dwbelfield.com" },
    { label: "Amazon author page", href: "https://www.amazon.com/stores/Derek-Belfield/author/B07YVNVGZK" },
    { label: "Goodreads", href: "https://www.goodreads.com/author/show/19622809.Derek_Belfield" },
    { label: "Patreon", href: "https://www.patreon.com/cw/dwbelfield" },
  ],
  books: [
    { title: "Evolve", number: "Book I", status: "Available", blurb: "#1 Amazon Best Seller, Military Fiction", href: "https://www.amazon.com/dp/B07YR5PY94" },
    { title: "Adapt", number: "Book II", status: "Available", href: "https://www.amazon.com/dp/B07ZR43NKM" },
    { title: "Resist", number: "Book III", status: "Available", href: "https://www.amazon.com/dp/B082QW5LW5" },
    { title: "Siege", number: "Book IV", status: "Available", href: "https://www.amazon.com/dp/B0HMMCH29S" },
    { title: "Breach", number: "Book V", status: "Pre-order · December 15", href: "https://www.amazon.com/dp/B0HRB6SD4N" },
    { title: "Sunder", number: "Book VI", status: "Next" },
  ] as Book[],
};

export const credentials = [
  "B.A., Intelligence Studies, American Military University, cum laude",
  "Lean Six Sigma Green Belt. Instructor for 13 Yellow and Green Belt courses",
  "Navy and Marine Corps Commendation Medal, twice",
  "Honorably discharged, United States Marine Corps",
];

export type Training = {
  name: string;
  issuer: string;
  kind: string;
  date: string;
  /** The issuer's public verification page: the proof the badge links to. */
  href: string;
  /** The badge shape alone on a transparent background, made with scripts/cut-badge.py (path under /public). */
  image?: { src: string; alt: string; width: number; height: number };
};

/** AI courses completed, each with its public verification link. Add one only once it is earned. */
export const training: Training[] = [
  {
    name: "AI Fluency for Small Businesses",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/24488c4f3592e265ca4dff551380ad14",
    image: {
      src: "/media/badges/claude-academy-ai-fluency-small-businesses-badge.png",
      alt: "Claude Academy course completion badge: AI Fluency for small businesses, presented to Derek, issued November 25, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    name: "AI Fluency for Nonprofits",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/b02b10cbd292e2f6a9b60b9665b01d5d",
    image: {
      src: "/media/badges/claude-academy-ai-fluency-nonprofits.png",
      alt: "Claude Academy course completion badge: AI Fluency for nonprofits, presented to Derek, issued November 25, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    name: "AI Capabilities and Limitations",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/0d522715dcf288a4f72a339a26ac9df4",
    image: {
      src: "/media/badges/claude-academy-ai-capabilities-and-limitations.png",
      alt: "Claude Academy course completion badge: AI capabilities and limitations, presented to Derek, issued November 25, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    name: "AI Fluency for Builders",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/51155a46f4d6a12a441653e8fc46966e",
    image: {
      src: "/media/badges/claude-academy-ai-fluency-builders.png",
      alt: "Claude Academy course completion badge: AI Fluency for builders, presented to Derek, issued November 26, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    // The course was in beta when the badge was issued, and the badge says so.
    name: "Building Effective Human-Agent Teams (beta)",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/b675ac79ce7ef83b71ff38ff1780c2a2",
    image: {
      src: "/media/badges/claude-academy-building-effective-human-agent-teams.png",
      alt: "Claude Academy course completion badge: Building effective human-agent teams (beta), presented to Derek, issued November 26, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    name: "Deploying Claude Enterprise with Confidence: The Five Decisions That Shape Your Rollout",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/506b70f93ee65617d02a0068aec3bb4c",
    image: {
      src: "/media/badges/claude-academy-deploying-claude-enterprise-with-confidence.png",
      alt: "Claude Academy course completion badge: Deploying Claude Enterprise with confidence, the five decisions that shape your rollout, presented to Derek, issued November 26, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    name: "Introduction to Model Context Protocol",
    issuer: "Claude Academy (Anthropic)",
    kind: "Course completion badge",
    date: "November 2026",
    href: "https://academy.claude.com/verify/2c85ea8439d5e37fb84a7178b5a87895",
    image: {
      src: "/media/badges/claude-academy-introduction-to-model-context-protocol.png",
      alt: "Claude Academy course completion badge: Introduction to Model Context Protocol, presented to Derek, issued November 27, 2026",
      width: 640,
      height: 643,
    },
  },
  {
    // Issued November 25, 2026; the credential expires May 25, 2027.
    name: "AI Foundations",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/83748e7a-4b45-4118-be83-5715f625aac1",
    image: {
      src: "/media/badges/openai-academy-ai-foundations.png",
      alt: "OpenAI Academy badge: AI Foundations",
      width: 480,
      height: 480,
    },
  },
  {
    // Issued November 25, 2026; the credential expires May 25, 2027.
    name: "Applied AI Foundations",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/9aa0bd10-5ce5-4dab-97a9-95b4f6a29360",
    image: {
      src: "/media/badges/openai-academy-applied-ai-foundations.png",
      alt: "OpenAI Academy badge: Applied AI Foundations",
      width: 480,
      height: 480,
    },
  },
  {
    // Issued November 25, 2026; the credential expires May 25, 2027.
    name: "Agents and Workflows",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/b8ae443f-bd3d-4a59-8910-4c5c21e9d457",
    image: {
      src: "/media/badges/openai-academy-agents-and-workflows.png",
      alt: "OpenAI Academy badge: Agents and Workflows",
      width: 480,
      height: 480,
    },
  },
  {
    // Issued November 25, 2026; the credential expires May 25, 2027.
    name: "AI Leadership",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/de04ee92-8174-4713-bc0e-71518ef56356",
    image: {
      src: "/media/badges/openai-academy-ai-leadership.png",
      alt: "OpenAI Academy badge: AI Leadership",
      width: 480,
      height: 480,
    },
  },
  {
    // Issued November 26, 2026; the credential expires May 26, 2027.
    name: "Scope AI Solutions",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/5ae45613-8629-48e0-a1c2-3108d8e57697",
    image: {
      src: "/media/badges/openai-academy-scope-ai-solutions.png",
      alt: "OpenAI Academy badge: Scope AI Solutions",
      width: 480,
      height: 480,
    },
  },
  {
    // Issued November 27, 2026; the credential expires May 27, 2027.
    name: "Evaluate AI Applications",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/ca5dc5cc-3f4f-4b6d-9985-d29de670e22f",
    image: {
      src: "/media/badges/openai-academy-evaluate-ai-applications.png",
      alt: "OpenAI Academy badge: Evaluate AI Applications",
      width: 480,
      height: 480,
    },
  },
  {
    // Issued November 27, 2026; the credential expires May 27, 2027.
    name: "Design and Build Agentic Systems",
    issuer: "OpenAI Academy",
    kind: "Course badge, assessment passed",
    date: "November 2026",
    href: "https://oaiacademy.credential.net/5eb3aed3-cd9e-4137-8089-f06aa720fa61",
    image: {
      src: "/media/badges/openai-academy-design-and-build-agentic-systems.png",
      alt: "OpenAI Academy badge: Design and Build Agentic Systems",
      width: 480,
      height: 480,
    },
  },
];

/** The tools he works in, shown as chips on the About page: AI and delivery tooling, then the military systems. */
export const tools = ["Claude", "Jira", "Asana", "Monday", "ClickUp", "Notion", "Google Workspace", "NALCOMIS", "ASM"];
