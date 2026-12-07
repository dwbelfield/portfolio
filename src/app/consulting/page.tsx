import type { Metadata } from "next";
import Link from "next/link";
import CredentialCarousel from "@/components/CredentialCarousel";
import { Arrow } from "@/components/Doors";
import Schematic from "@/components/Schematic";
import { caseStudies, studyHref } from "@/content/caseStudies";
import { site, services, engagement, chapters } from "@/content/site";
import { openGraph } from "@/lib/social";

const description =
  "AI enablement consulting in Dallas–Fort Worth and remote: readiness walkthroughs, team training, workflow and agent builds, and AI guardrails.";

export const metadata: Metadata = {
  alternates: { canonical: "/consulting/" },
  title: "AI Enablement Consulting",
  description,
  openGraph: openGraph({ title: `AI Enablement Consulting · ${site.name}`, description, path: "/consulting/" }),
};

const subject = encodeURIComponent("AI enablement inquiry");
const body = encodeURIComponent(
  "Hi Derek,\n\nHere is what is not working:\n\n\nHere is what we have tried:\n\n\nA good outcome would look like:\n\n",
);
const mailto = `mailto:${site.email}?subject=${subject}&body=${body}`;

/** One line icon per service, in the order the services are listed in the content model. */
const icons = [
  // Walkthrough: a route between two points
  <>
    <circle cx="5" cy="18" r="2" />
    <circle cx="19" cy="6" r="2" />
    <path d="M7 18h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6" />
  </>,
  // Training: people
  <>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.8.8 3 2.6 3 4.7" />
  </>,
  // Builds: connected nodes
  <>
    <rect x="3" y="4" width="6" height="6" rx="1" />
    <rect x="15" y="14" width="6" height="6" rx="1" />
    <path d="M9 7h4a2 2 0 0 1 2 2v5" />
  </>,
  // Guardrails: a shield
  <>
    <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
    <path d="M9 12l2 2 4-4" />
  </>,
  // Cadence: a calendar
  <>
    <rect x="4" y="5" width="16" height="15" rx="2" />
    <path d="M4 10h16M9 3v4M15 3v4" />
  </>,
  // Fractional lead: a compass
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M15.5 8.5l-2 5-5 2 2-5z" />
  </>,
];

/** The three Mythener figures shown as proof, relabelled for a reader who does not write software. */
const proof = [
  { match: "Pull requests", label: "changes shipped by AI agents" },
  { match: "Automated tests", label: "automated tests checking them" },
  { match: "Numbered requirements", label: "requirements I wrote first" },
];

/** The two pieces of work a buyer can read in full, each said in the buyer's terms. */
const shown = [
  {
    chapter: "mythener",
    slug: "ai-built-platform",
    where: "Mythener",
    text: "A live publishing platform that AI coding agents built from a specification I wrote. The same method scales down to a quoting workflow or an intake inbox.",
  },
  {
    chapter: "pmb-companies",
    slug: "six-divisions",
    where: "PMB Companies",
    text: "I automated intake, status reporting, and documentation with AI, so a two-person office could carry the load.",
  },
];

/* The same measure and two-column body as a case study: the heading on the left, the substance on the right. */
const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const H2 = "home-display text-[1.75rem] font-medium leading-[1.15] md:text-4xl";
const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";
const BODY = "text-base leading-[1.55] text-[#9AA6B0]";
const PART = "grid gap-x-16 gap-y-8 border-t border-white/[0.08] pt-16 md:pt-20 lg:grid-cols-[320px_minmax(0,736px)] lg:justify-between";
const ASIDE = "lg:sticky lg:top-28 lg:self-start";
const CARD = "rounded-2xl bg-[#1b2025] p-6";
const WHITE = "inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[#F5F6F7] px-6 font-medium text-[#111315] transition-colors hover:bg-white";
const OUTLINE = "inline-flex min-h-12 items-center rounded-full border border-white/15 px-6 font-medium text-fg transition-colors hover:border-white/40";

export default function ConsultingPage() {
  const mythenerStats = chapters.find((c) => c.slug === "mythener")!.stats;
  const stats = proof.flatMap((p) => {
    const s = mythenerStats.find((x) => x.label.startsWith(p.match));
    return s ? [{ figure: `${s.prefix ?? ""}${s.value.toLocaleString("en-US")}`, label: p.label }] : [];
  });
  const studies = shown.flatMap((x) => {
    const study = caseStudies.find((s) => s.chapter === x.chapter && s.slug === x.slug);
    return study ? [{ ...x, study }] : [];
  });
  const facts = [
    ["Where", "Dallas–Fort Worth, or remote"],
    ["Starts with", "A thirty-minute conversation"],
    ["Engagements", "By the project or on retainer"],
  ];

  return (
    <div className="home-surface">
      <div className={`${WRAP} pb-8`}>
        {/* The offer in one line, how to reach him, and the terms at a glance. */}
        <header className="grid gap-x-16 gap-y-12 pt-32 md:pt-40 lg:grid-cols-[minmax(0,1fr)_276px] lg:items-end">
          <div>
            <p className={LABEL}>Consulting</p>
            <h1 className="home-display mt-4 text-[2.5rem] font-medium leading-[1.08] md:text-[3.5rem]">Bring me the mess.</h1>
            <p className="mt-6 max-w-[640px] text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">
              I put <b className="font-medium text-fg">AI to work on the office work that eats your week</b>: intake, quoting, scheduling, and follow-up.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={mailto} className={WHITE}>
                Email me <Arrow />
              </a>
              <Link href="/book/" className={OUTLINE}>
                Book a call
              </Link>
              <a href={site.linkedin} target="_blank" rel="noreferrer" className={OUTLINE}>
                LinkedIn<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </div>
          <dl>
            {facts.map(([label, value]) => (
              <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0 last:pb-0">
                <dt className={LABEL}>{label}</dt>
                <dd className="mt-0.5 text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </header>

        {/* What he takes on: six things, each a plain card. */}
        <section className={`mt-20 md:mt-28 ${PART}`}>
          <div className={ASIDE}>
            <p className={LABEL}>Services</p>
            <h2 className={`${H2} mt-3`}>What I take on</h2>
            <p className={`${BODY} mt-5`}>Most engagements start with the walkthrough and grow into one or two of the others.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {services.map((s, i) => (
              <li key={s.title} className={`${CARD} flex flex-col`}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-6 w-6 text-[#9AA6B0]"
                >
                  {icons[i]}
                </svg>
                <h3 className="mt-5 text-[17px] font-medium leading-snug">{s.title}</h3>
                <p className="mt-2.5 text-sm leading-[1.6] text-[#9AA6B0]">{s.body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* How an engagement runs: three numbered steps on hairlines. */}
        <section className={`mt-16 md:mt-20 ${PART}`}>
          <div className={ASIDE}>
            <p className={LABEL}>Process</p>
            <h2 className={`${H2} mt-3`}>How it works</h2>
          </div>
          <ol>
            {engagement.map((e) => (
              <li key={e.step} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 border-b border-white/[0.08] py-7 first:pt-0 last:border-b-0 last:pb-0 md:grid-cols-[4.5rem_minmax(0,1fr)]">
                <span aria-hidden="true" className="home-display text-2xl font-medium leading-none text-[#5B6772] md:text-[1.75rem]">
                  {e.step}
                </span>
                <div>
                  <h3 className="home-display text-xl font-medium leading-snug md:text-2xl">{e.title}</h3>
                  <p className={`${BODY} mt-2.5 max-w-[56ch]`}>{e.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Proof: the same method at full size, with the work to read. */}
        <section className={`mt-16 md:mt-20 ${PART}`}>
          <div className={ASIDE}>
            <p className={LABEL}>Proof</p>
            <h2 className={`${H2} mt-3`}>I ship with it</h2>
            <p className={`${BODY} mt-5`}>I do not teach this from a slide deck. The method I bring to your office is the one I build my own products with.</p>
          </div>
          <div>
            <dl className="grid grid-cols-3 gap-x-4">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col-reverse justify-end border-t border-white/[0.1] pt-4">
                  <dt className="mt-3 text-[13px] leading-snug text-[#9AA6B0]">{s.label}</dt>
                  <dd className="home-display text-2xl font-medium leading-none md:text-[1.9rem]">{s.figure}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-10 flex flex-col gap-4">
              {studies.map(({ study, where, text }) => (
                <li key={study.slug}>
                  <Link href={studyHref(study)} className="group flex flex-col overflow-hidden rounded-2xl bg-[#1b2025] transition-colors hover:bg-[#1f252b] sm:flex-row sm:items-stretch">
                    {study.art && (
                      <span className="flex shrink-0 items-center justify-center bg-[#171b1f] px-6 py-5 sm:w-[240px]">
                        <Schematic id={study.art} className="max-w-[220px]" />
                      </span>
                    )}
                    <span className="flex flex-1 flex-col p-6 md:p-7">
                      <span className={LABEL}>{where}</span>
                      <span className="home-display mt-2 text-xl font-medium leading-snug">{study.title}</span>
                      <span className="mt-2.5 text-sm leading-[1.6] text-[#9AA6B0]">{text}</span>
                      <span className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-medium text-fg transition-colors group-hover:text-accent">
                        Read the case study <Arrow className="h-4 w-4" />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Course badges, the full width of the page. */}
      <section className="px-6 pt-20 md:px-8 md:pt-28">
        <div className="mx-auto w-full max-w-[1216px]">
          <p className="home-display mb-8 text-center text-2xl font-medium md:mb-10 md:text-3xl">AI learns quickly—so do I</p>
          <CredentialCarousel level="h3" />
        </div>
      </section>

      {/* The ask, in place of the footer's general one. */}
      <section className="px-6 pt-24 md:px-8 md:pt-32">
        <div className="home-raised mx-auto flex w-full max-w-[1216px] flex-col gap-8 rounded-[28px] px-7 py-10 md:flex-row md:items-end md:justify-between md:px-12 md:py-14">
          <div>
            <h2 className="home-display text-4xl font-medium leading-none">Tell me what is not working.</h2>
            <p className="mt-4 max-w-[44ch] text-base leading-relaxed text-[#9AA6B0]">
              Three lines is enough: what is broken, what you have tried, and what good looks like.
            </p>
            {/* The address in full, for anyone whose browser has no mail program to open. */}
            <p className="mt-4 text-sm">
              <a href={`mailto:${site.email}`} className="text-[#C9D1D8] underline decoration-white/25 underline-offset-4 hover:decoration-white/70">
                {site.email}
              </a>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <a href={mailto} className={WHITE}>
              Email me <Arrow />
            </a>
            <Link href="/book/" className={OUTLINE}>
              Book a call
            </Link>
            <a href={site.linkedin} target="_blank" rel="noreferrer" className={OUTLINE}>
              LinkedIn<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
