import Image from "next/image";
import Link from "next/link";
import ContactActions from "@/components/ContactActions";
import CredentialCarousel from "@/components/CredentialCarousel";
import RotatingTitle from "@/components/RotatingTitle";
import { Reveal } from "@/components/primitives";
import { site, author, career } from "@/content/site";
import { facts } from "@/content/facts";
import { caseStudies, studyHref } from "@/content/caseStudies";
import Schematic from "@/components/Schematic";
import { essays } from "@/content/blog";

/** The titles that rotate under the portrait: the roles he is after first, then the ones he has held. His own platforms are left to the nights-and-weekends section. */
const titles = [
  "Technical Program Manager",
  "Chief Operating Officer",
  "Chief of Staff",
  "Best-selling author",
];

/** Four figures for the top of the page, each read as a sentence. All are stated in full on a chapter page. */
const proof = [
  { from: "15.1%", to: "98.3%", text: "of parts ready for issue, after I cleared a three-year backlog in Marine aviation" },
  { to: "−99%", text: "card-testing attacks at RallyPay, from a security service I deployed as COO" },
  { to: "0", text: "failed audits or examinations, across aviation safety and payments" },
  { to: facts.mythener.prs, text: "pull requests shipped by AI agents, from a specification I wrote" },
];

/** Where to find him elsewhere. Icons are drawn inline; each link is named for screen readers. */
const profiles = [
  {
    label: "LinkedIn",
    href: site.linkedin,
    icon: (
      <>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </>
    ),
  },
  {
    label: "GitHub",
    href: "https://github.com/dwbelfield",
    icon: (
      <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
    ),
  },
  { label: "X", href: "https://x.com/derekbelfield", icon: <path d="M4 4l16 16M20 4L4 20" /> },
  {
    label: "Author site: the books",
    href: author.site,
    icon: (
      <>
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </>
    ),
  },
];

/** The space above every section after the hero. Sections are set apart by this gap alone, with no rules or bands between them. */
const GAP = "pt-28 md:pt-44";

/** The projects named in the nights-and-weekends sentence. The two platforms open their case study; the series opens the author site. */
const lab = {
  mythener: { name: "Mythener", href: "/work/mythener/", logo: "/media/logos/mythener.png" },
  zenblis: { name: "Zenblis", href: "/work/zenblis/", logo: "/media/logos/zenblis.png" },
  books: { name: author.series, href: author.site, external: true },
};

/** A project's name set inside the sentence as a pill, with its mark and any punctuation that follows it. */
function Chip({ name, href, logo, external, after }: { name: string; href: string; logo?: string; external?: boolean; after?: string }) {
  const inner = (
    <>
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 md:h-8 md:w-8">
        {logo ? (
          <Image src={logo} alt="" width={20} height={20} className="h-[18px] w-[18px] object-contain md:h-5 md:w-5" />
        ) : (
          // The eye from dwbelfield.com: the series' own mark, in its own yellow.
          <svg viewBox="2 2 20 20" className="h-[18px] w-[18px] md:h-5 md:w-5">
            <path
              fill="#f7cb2d"
              fillRule="evenodd"
              d="M12 2.4a9.6 9.6 0 1 0 0 19.2 9.6 9.6 0 1 0 0-19.2ZM12 4.6c1.9 3.4 1.9 11.4 0 14.8-1.9-3.4-1.9-11.4 0-14.8Z"
            />
          </svg>
        )}
      </span>
      {name}
    </>
  );
  const className =
    "mx-0.5 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-[#20272d] py-1 pl-1.5 pr-4 align-middle text-[0.8em] font-medium leading-none text-fg transition-colors hover:border-white/30";
  const pill = external ? (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {inner}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <Link href={href} className={className}>
      {inner}
    </Link>
  );
  // Punctuation that follows the name stays on the same line as the pill.
  return after ? (
    <span className="whitespace-nowrap">
      {pill}
      {after}
    </span>
  ) : (
    pill
  );
}

/** Things built for the fun of it. Each has a page of its own. */
const quests = [
  {
    href: "/side-quests/perfect-house/",
    title: "Designing the perfect house",
    teaser: "A family house I designed from a rough plan to a 3D model you can walk through, with floor plans and a cost estimate.",
    action: "Walk through it",
    cover: "/media/side-quests/perfect-house.jpg",
  },
  {
    href: "/side-quests/family-history/",
    title: "Three centuries of an American family",
    teaser: "I went looking for where my family came from. It goes back further than I expected, and somebody served in nearly every war.",
    action: "Start the story",
    cover: "/media/side-quests/family-history.jpg",
  },
];

/** What the dashed tiles say, in order, when the row under the newest essay is short. */
const pending = ["I’m writing the next one", "And the one after it"];
/** How many of them it takes to fill that row of three. */
const unwritten = (3 - ((essays.length - 1) % 3)) % 3;

/** The case studies picked for the home page. */
const selected = caseStudies.filter((s) => s.featured);

export default function Home() {
  return (
    <div className="home-surface">
      {/* Hero: a belief in his own voice, who he is in three sentences, then four figures. The portrait sits beside it on a wide screen and under the figures on a phone. */}
      <section>
        <div className="mx-auto grid w-full max-w-[1280px] gap-x-16 gap-y-14 px-6 pt-32 md:grid-cols-[minmax(0,1fr)_minmax(0,400px)] md:items-center md:gap-y-24 md:px-8 md:pt-44">
          <div className="flex flex-col gap-8 md:gap-10">
            <h1 className="home-display text-[2.55rem] font-medium leading-[1.08] sm:text-6xl lg:text-[4.25rem]">
              I build AI for the people who have to use it, <span className="text-[#7F8B95]">not for the demo.</span>
            </h1>
            <p className="max-w-[60ch] text-lg leading-relaxed text-[#9AA6B0] md:text-[21px]">
              I’m <b className="font-medium text-fg">Derek</b>. I’ve managed <b className="font-medium text-fg">highly regulated programs</b>{" "}
              for 14 years across a variety of industries—eight in <b className="font-medium text-fg">aviation</b>, six in{" "}
              <b className="font-medium text-fg">payments</b> and <b className="font-medium text-fg">consumer products</b>. Now, I’m focused on
              using <b className="font-medium text-fg">AI</b> to improve operational and program management outcomes.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <ContactActions />
              <ul className="flex gap-1 sm:ml-2">
                {profiles.map((p) => (
                  <li key={p.label}>
                    <a
                      href={p.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={p.label}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-[#9AA6B0] transition-colors hover:text-fg"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                        {p.icon}
                      </svg>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Four figures, each a plain sentence. */}
          <ul className="grid gap-4 sm:grid-cols-2 md:order-3 md:col-span-2 md:gap-6 lg:grid-cols-4">
            {proof.map((p) => (
              <li key={p.text} className="home-raised flex flex-col gap-3 rounded-[28px] px-7 py-8">
                <span className="home-display flex flex-wrap items-baseline gap-x-2.5 text-[2rem] font-medium leading-none">
                  {p.from && (
                    <>
                      <span className="text-[#7F8B95]">{p.from}</span>
                      <span aria-hidden="true" className="text-accent">→</span>
                      <span className="sr-only">to</span>
                    </>
                  )}
                  {p.to}
                </span>
                <span className="text-[15px] leading-snug text-[#9AA6B0]">{p.text}</span>
              </li>
            ))}
          </ul>

          {/* The portrait, in a panel of its own, with his name and a rotating title at its foot. */}
          <div className="home-raised relative mx-auto aspect-[48/50] w-full max-w-[400px] overflow-hidden rounded-[28px] md:order-2">
            <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,rgba(245,246,247,0.08),transparent_60%)]" />
            <Image
              src="/media/derek.png"
              alt="Derek Belfield"
              fill
              priority
              sizes="(min-width: 768px) 400px, 88vw"
              className="object-contain object-bottom"
              style={{
                WebkitMaskImage: "linear-gradient(to bottom, #000 62%, rgba(0,0,0,0.15) 96%)",
                maskImage: "linear-gradient(to bottom, #000 62%, rgba(0,0,0,0.15) 96%)",
              }}
            />
            <div className="absolute inset-x-0 bottom-0 px-7 pb-6">
              <p className="text-lg font-medium text-fg">{site.name}</p>
              <RotatingTitle titles={titles} className="text-accent" />
            </div>
          </div>
        </div>
      </section>

      {/* Selected case studies: each card opens the story itself. */}
      {selected.length > 0 && (
        <section className={`mx-auto w-full max-w-[1280px] px-6 md:px-8 ${GAP}`}>
          <Reveal>
            <h2 className="home-display text-4xl font-medium leading-none md:text-5xl">Case studies</h2>
          </Reveal>
          <ul className="mt-10 grid gap-4 md:mt-14 md:grid-cols-3 md:gap-6">
            {selected.map((st, i) => {
              // The first is the lead: the drawing beside the words. The rest are smaller, three to a row, drawing on top.
              const lead = i === 0;
              return (
                <li key={st.slug} className={lead ? "md:col-span-3" : undefined}>
                  <Reveal delay={i * 0.06} className="h-full">
                    <Link
                      href={studyHref(st)}
                      className={`home-raised home-lift group flex h-full flex-col rounded-[28px] transition-[translate,border-color] duration-300 hover:-translate-y-1 ${
                        lead ? "md:min-h-[370px] md:flex-row md:items-center" : ""
                      }`}
                    >
                      {st.art && (
                        <span className={`flex shrink-0 items-center justify-center px-6 pt-6 ${lead ? "md:w-[44%] md:px-8 md:py-6" : ""}`}>
                          <Schematic id={st.art} className={lead ? "max-w-[300px] md:max-w-[440px]" : "max-w-[260px]"} />
                        </span>
                      )}
                      <span className={`flex flex-1 flex-col gap-3 px-7 pb-8 pt-4 ${lead ? "md:py-10 md:pl-2 md:pr-12" : ""}`}>
                        <span className="text-[13px] text-[#9AA6B0]">
                          {st.meta.company.split(" · ")[0]} · {st.meta.role}
                        </span>
                        <span className={`home-display font-medium leading-[1.15] ${lead ? "text-2xl md:text-[2rem]" : "text-xl"}`}>{st.title}</span>
                        {lead && <span className="max-w-[52ch] text-base leading-relaxed text-[#9AA6B0]">{st.teaser}</span>}
                        <span className="mt-1 inline-flex items-center gap-2 text-[15px] font-medium text-fg transition-colors group-hover:text-accent">
                          Read the case study <span aria-hidden="true">→</span>
                        </span>
                      </span>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Career: one line for the fourteen years, cut where he changed employer, and a card for each. Each card opens the role's summary. */}
      <section className={`mx-auto w-full max-w-[1280px] px-6 md:px-8 ${GAP}`}>
        <Reveal>
          <h2 className="home-display text-4xl font-medium leading-[1.05] md:text-5xl">14 years inside highly regulated industries</h2>
        </Reveal>
        <ol className="mt-10 grid gap-4 md:mt-14 md:gap-6">
          <li aria-hidden="true" className="hidden md:block">
            <div className="flex items-center gap-2">
              {career.map((c) => (
                <span key={c.slug} className="flex min-w-16 items-center gap-2" style={{ flex: `${c.span} 1 0%` }}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#9AA6B0]" />
                  <span className="h-px flex-1 bg-[#4A555F]" />
                </span>
              ))}
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
            </div>
            <div className="mt-3 flex gap-2 text-[13px] text-[#9AA6B0]">
              {career.map((c) => (
                <span key={c.slug} className="min-w-16" style={{ flex: `${c.span} 1 0%` }}>
                  {c.years.match(/\d{4}/)?.[0] ?? c.years.split(" – ")[0]}
                </span>
              ))}
              <span className="shrink-0 text-fg">Now</span>
            </div>
          </li>
          <li>
            <ul className="grid gap-4 md:grid-cols-3 md:gap-6">
              {career.map((c, i) => (
                <li key={c.slug}>
                  <Reveal delay={0.08 + i * 0.06} className="h-full">
                    <Link
                      href={`/work/${c.slug}/`}
                      className="home-raised home-lift group flex h-full flex-col gap-3 rounded-[28px] px-7 py-8 transition-[translate,border-color] duration-300 hover:-translate-y-1"
                    >
                      <span className="text-[13px] text-[#9AA6B0]">{c.years}</span>
                      <span className="home-display text-2xl font-medium md:text-[1.75rem]">{c.name}</span>
                      <span className="text-[15px] text-[#C9D1D8]">{c.roles}</span>
                      <span className="text-[15px] leading-relaxed text-[#9AA6B0]">{c.scope}</span>
                      <span className="mt-auto inline-flex items-center gap-2 pt-3 text-[15px] font-medium text-fg transition-colors group-hover:text-accent">
                        Role summary <span aria-hidden="true">→</span>
                      </span>
                    </Link>
                  </Reveal>
                </li>
              ))}
            </ul>
          </li>
        </ol>
      </section>

      {/* What he builds outside the day job: one sentence, with each project a chip that opens its case study or site. */}
      <section>
        <div className={`mx-auto w-full max-w-[1280px] px-6 md:px-8 ${GAP}`}>
          <Reveal>
            <h2 className="home-display text-4xl font-medium leading-none md:text-5xl">Nights and weekends</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-10 max-w-[34ch] text-[26px] leading-[1.55] text-[#9AA6B0] sm:max-w-[40ch] md:text-[34px]">
              I build with AI on my own time: a publishing platform for series authors called <Chip {...lab.mythener} after="," /> and a
              senior living marketplace called <Chip {...lab.zenblis} /> with a friend from the Marines. I also write a dark fantasy
              series, <Chip {...lab.books} after="." />
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <Link href="/work/" className="mt-10 inline-flex min-h-11 items-center gap-2 font-medium text-fg transition-colors hover:text-accent">
              See how they were built <span aria-hidden="true">→</span>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* What he does for fun: each side quest is a card, picture beside the words, that opens its own page. */}
      <section id="side-quests" className={`mx-auto w-full max-w-[1280px] scroll-mt-24 px-6 md:px-8 ${GAP}`}>
        <Reveal>
          <h2 className="home-display text-4xl font-medium leading-none md:text-5xl">Fun side quests</h2>
        </Reveal>
        <ul className="mt-10 grid gap-4 md:mt-14 md:gap-6">
          {quests.map((q, i) => (
            <li key={q.href}>
              <Reveal delay={i * 0.06} className="h-full">
                <Link
                  href={q.href}
                  className="home-raised home-lift group flex h-full flex-col overflow-hidden rounded-[28px] transition-[translate,border-color] duration-300 hover:-translate-y-1 md:min-h-[370px] md:flex-row md:items-stretch"
                >
                  <span className="relative block aspect-[8/5] shrink-0 md:aspect-auto md:w-[56%]">
                    <Image src={q.cover} alt="" fill sizes="(min-width: 768px) 680px, 92vw" className="object-cover" />
                  </span>
                  <span className="flex flex-1 flex-col justify-center gap-3 px-7 pb-8 pt-6 md:py-10 md:pl-10 md:pr-12">
                    <span className="home-display text-2xl font-medium leading-[1.15] md:text-[2rem]">{q.title}</span>
                    <span className="text-base leading-relaxed text-[#9AA6B0]">{q.teaser}</span>
                    <span className="mt-1 inline-flex items-center gap-2 text-[15px] font-medium text-fg transition-colors group-hover:text-accent">
                      {q.action} <span aria-hidden="true">→</span>
                    </span>
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      {/* The blog: the newest essay leads, cover beside the words; any others sit three to a row beneath. */}
      {essays.length > 0 && (
        <section className={`mx-auto w-full max-w-[1280px] px-6 md:px-8 ${GAP}`}>
          <Reveal>
            <h2 className="home-display text-4xl font-medium leading-none md:text-5xl">Blog</h2>
          </Reveal>
          <ul className="mt-10 grid gap-4 md:mt-14 md:grid-cols-3 md:gap-6">
            {essays.map((e, i) => {
              const lead = i === 0;
              return (
                <li key={e.slug} className={lead ? "md:col-span-3" : undefined}>
                  <Reveal delay={i * 0.06} className="h-full">
                    <Link
                      href={`/blog/${e.slug}/`}
                      className={`home-raised home-lift group flex h-full flex-col overflow-hidden rounded-[28px] transition-[translate,border-color] duration-300 hover:-translate-y-1 ${
                        lead ? "md:min-h-[370px] md:flex-row md:items-stretch" : ""
                      }`}
                    >
                      {e.art ? (
                        <span className={`flex shrink-0 items-center justify-center px-6 pt-6 ${lead ? "md:w-[44%] md:px-8 md:py-6" : ""}`}>
                          <Schematic id={e.art} className={lead ? "max-w-[300px] md:max-w-[440px]" : "max-w-[260px]"} />
                        </span>
                      ) : (
                        <span className={`relative block aspect-[5/2] shrink-0 ${lead ? "md:aspect-auto md:w-[56%]" : ""}`}>
                          <Image src={e.cover.src} alt="" fill sizes="(min-width: 768px) 680px, 92vw" className="object-cover" />
                        </span>
                      )}
                      <span className={`flex flex-1 flex-col justify-center gap-3 px-7 pb-8 pt-4 ${lead ? "md:py-10 md:pl-2 md:pr-12" : ""}`}>
                        <span className="text-[13px] text-[#9AA6B0]">
                          {new Date(`${e.published}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                        </span>
                        <span className={`home-display font-medium leading-[1.15] ${lead ? "text-2xl md:text-[2rem]" : "text-xl"}`}>{e.title}</span>
                        <span className="text-base leading-relaxed text-[#9AA6B0]">{e.subtitle}</span>
                        <span className="mt-1 inline-flex items-center gap-2 text-[15px] font-medium text-fg transition-colors group-hover:text-accent">
                          Read the essay <span aria-hidden="true">→</span>
                        </span>
                      </span>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
            {/* Fewer than three under the lead: dashed tiles stand in for the essays not yet written, so the row is whole. Wide screens only; on a phone the list simply ends. */}
            {pending.slice(0, unwritten).map((line, i) => (
              <li key={line} aria-hidden="true" className="hidden md:block">
                <Reveal delay={(essays.length + i) * 0.06} className="h-full">
                  <div className="flex h-full flex-col rounded-[28px] border border-dashed border-white/15">
                    <span className="flex shrink-0 items-center justify-center px-6 pt-6">
                      <Schematic id="in-progress" className={`max-w-[260px] ${i % 2 ? "schem-offset" : ""}`} />
                    </span>
                    <span className="flex flex-1 flex-col justify-center gap-3 px-7 pb-8 pt-4">
                      <span className="text-[13px] text-[#9AA6B0]">In progress</span>
                      <span className="home-display text-xl font-medium leading-[1.15] text-[#7F8B95]">{line}</span>
                    </span>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Credentials: the last thing on the page, a strip of badges with nothing around it. */}
      <section className={`px-6 md:px-8 ${GAP}`}>
        <div className="mx-auto w-full max-w-[1216px]">
          <p className="home-display mb-8 text-center text-2xl font-medium md:mb-10 md:text-3xl">AI learns quickly—so do I</p>
          <CredentialCarousel />
        </div>
      </section>
    </div>
  );
}
