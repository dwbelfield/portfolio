import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Arrow } from "@/components/Doors";
import Schematic from "@/components/Schematic";
import Rich from "@/components/Rich";
import Toc, { type TocGroup } from "@/components/Toc";
import Architecture from "@/components/Architecture";
import { anchor } from "@/lib/anchor";
import { chapters, site } from "@/content/site";
import { architectures } from "@/content/positions";
import { caseStudies, studyHref, type CaseStudy, type StudyChart } from "@/content/caseStudies";
import { openGraph } from "@/lib/social";

export function generateStaticParams() {
  return caseStudies.map((s) => ({ slug: s.chapter, study: s.slug }));
}

const find = (slug: string, study: string) => caseStudies.find((s) => s.chapter === slug && s.slug === study);

export async function generateMetadata(props: PageProps<"/work/[slug]/[study]">): Promise<Metadata> {
  const { slug, study } = await props.params;
  const s = find(slug, study);
  if (!s) return {};
  return {
    title: s.title,
    description: s.summary,
    alternates: { canonical: studyHref(s) },
    openGraph: openGraph({ title: `${s.title} · ${site.name}`, description: s.summary, path: studyHref(s) }),
    // A draft is not for search engines yet.
    robots: s.draft ? { index: false, follow: false } : undefined,
  };
}

/*
 * The page is set out on one 1152px measure: a title and the facts of the job,
 * a wide panel for the drawing, four figures on hairlines, a full-width band
 * for the short version, then the story in a 736px column with its contents
 * in a 368px column beside it. Cards inside the story are flat, 16px corners.
 */
const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const H2 = "home-display text-[1.75rem] font-medium leading-[1.15] md:text-4xl";
const BODY = "text-base leading-[1.55] text-[#9AA6B0]";
const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";
const CARD = "rounded-2xl bg-[#1b2025] p-6";
/** A part of the story: ruled off from the one before, and clear of the floating nav when jumped to. */
const PART = "scroll-mt-28 border-t border-white/[0.08] pt-16 first:border-t-0 first:pt-0 md:pt-20";

/** A before-and-after chart: a steel bar for where it started, an amber one for the result. */
function Chart({ chart }: { chart: StudyChart }) {
  return (
    <figure className={CARD}>
      <figcaption className="text-lg font-medium">{chart.title}</figcaption>
      <dl className="mt-5 flex flex-col gap-3.5">
        {chart.rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] items-center gap-4 text-sm md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_5.5rem]">
            <dt className="text-[#9AA6B0]">{r.label}</dt>
            <span aria-hidden="true" className="block h-6 overflow-hidden rounded-md">
              <span className={`block h-full min-w-2 rounded-md ${r.result ? "bg-accent" : "bg-[#3A444D]"}`} style={{ width: `${r.width}%` }} />
            </span>
            <dd className="text-right tabular-nums text-[#9AA6B0]">{r.value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

/** Where a part of the story will go once Derek has told it. Only a draft shows these. */
function Pending({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-white/15 bg-[#0f1215] px-6 py-5 text-sm text-[#7F8B95]">{children}</p>;
}

function Paragraphs({ list }: { list: string[] }) {
  return (
    <>
      {list.map((p, i) => (
        <p key={i} className={BODY}>
          <Rich text={p} />
        </p>
      ))}
    </>
  );
}

/** The warning mark on the option he turned down, and the shield on the one he took. */
function Mark({ kind }: { kind: "temptation" | "call" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
      {kind === "temptation" ? (
        <path d="M12 9v4m0 4h.01M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      ) : (
        <path d="M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.400-7-4.500-7-9V6l7-3zm-3 9l2 2 4-4" />
      )}
    </svg>
  );
}

function StudyCard({ s }: { s: CaseStudy }) {
  return (
    <Link href={studyHref(s)} className="group flex items-center justify-between gap-6 rounded-2xl bg-[#1b2025] px-6 py-5 transition-colors hover:bg-[#232a30]">
      <span>
        <span className="block text-[13px] text-[#9AA6B0]">
          {s.meta.company.split(" · ")[0]} · {s.meta.role}
        </span>
        <span className="home-display mt-1.5 block text-lg font-medium leading-snug">{s.title}</span>
      </span>
      <Arrow className="h-5 w-5 shrink-0 text-[#9AA6B0] transition-colors group-hover:text-accent" />
    </Link>
  );
}

const two = (n: number) => String(n).padStart(2, "0");

/** Reading time at about 230 words a minute, from everything the page says. */
function minutes(s: CaseStudy) {
  const text = [
    s.summary,
    ...Object.values(s.short ?? {}),
    ...(s.problem?.paragraphs ?? []),
    ...(s.problem?.cost ?? []),
    ...s.decisions.flatMap((d) => [d.principle, ...d.paragraphs, d.temptation.title, d.temptation.body, d.call.title, d.call.body]),
    ...(s.results ?? []).flatMap((r) => r.paragraphs),
  ].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).length / 230));
}

export default async function CaseStudyPage(props: PageProps<"/work/[slug]/[study]">) {
  const { slug, study } = await props.params;
  const s = find(slug, study);
  const chapter = chapters.find((c) => c.slug === slug);
  if (!s || !chapter) notFound();
  const others = caseStudies.filter((x) => x !== s);
  const meta = [
    ["Company", s.meta.company],
    ["Role", s.meta.role],
    ...(s.meta.team ? [["Team", s.meta.team]] : []),
    ["When", s.meta.when],
    ["Read", `${minutes(s)} min`],
  ];
  // A draft without its short version shows the four cards with what each will hold.
  const short = [
    ["Context", s.short?.context ?? "Where this was, and who depended on it."],
    ["Problem", s.short?.problem ?? "What was going wrong, and what it cost."],
    ["What I did", s.short?.did ?? "The few calls that mattered."],
    ["Impact", s.short?.impact ?? "What changed, in numbers."],
  ];

  // The parts of the story, as the page shows them and as the contents list links to them.
  const problem = s.problem ?? (s.draft ? { heading: "The problem", paragraphs: [] as string[] } : undefined);
  const decisions = s.decisions.length ? s.decisions.map((d) => ({ ...d, id: anchor(d.title) })) : s.draft ? [null] : [];
  const showResults = !!s.results || !!s.draft;
  // The system diagram, where the story has one.
  const architecture = s.diagram ? architectures[s.diagram] : undefined;
  const groups: TocGroup[] = [
    ...(problem ? [{ label: "The problem", items: [{ id: "problem", text: problem.heading }] }] : []),
    ...(s.inside || architecture
      ? [
          {
            label: "What was built",
            items: [
              ...(s.inside ? [{ id: "inside", text: s.inside.heading }] : []),
              ...(architecture ? [{ id: "how-it-works", text: "How it works" }] : []),
            ],
          },
        ]
      : []),
    ...(decisions.length
      ? [
          {
            label: "Key decisions",
            items: decisions.map((d, i) => ({ id: d ? d.id : "decision-01", text: d ? d.title : "The first call you made", n: two(i + 1) })),
          },
        ]
      : []),
    ...(showResults ? [{ label: "Results", items: [{ id: "impact", text: "Impact of the work" }] }] : []),
  ];

  return (
    <div className="home-surface">
      <article>
        <div className={WRAP}>
          {/* The way back, then the title and the story in two lines, with the facts of the job level with the title. */}
          <header className="pt-32 md:pt-40">
            <Link href={`/work/${chapter.slug}/`} className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
              <Arrow className="h-4 w-4 rotate-180" /> {chapter.name}
            </Link>
            <div className="mt-5 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_276px]">
              <div>
                <h1 className="home-display max-w-[828px] text-[2.25rem] font-medium leading-[1.1] md:text-5xl">{s.title}</h1>
                <p className="mt-6 max-w-[736px] text-lg leading-[1.4] text-[#9AA6B0] md:text-xl">{s.summary}</p>
              </div>
              <dl>
                {meta.map(([label, value]) => (
                  <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0">
                    <dt className={LABEL}>{label}</dt>
                    <dd className="mt-0.5 text-sm font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </header>

          {/* The drawing that stands for the story, on a wide panel. */}
          {s.art && (
            <div className="mt-14 flex aspect-[4/3] items-center justify-center rounded-[28px] bg-[#171b1f] sm:aspect-[16/9] md:mt-24">
              <Schematic id={s.art} className="w-[88%] max-w-[760px] sm:w-[66%]" />
            </div>
          )}

          {/* The figures, on hairlines. */}
          <ul className={`grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 ${s.art ? "mt-10" : "mt-16 md:mt-24"}`}>
            {s.stats.map((x) => (
              <li key={x.text} className="border-t border-white/[0.1] pt-4">
                <span className="home-display flex flex-wrap items-baseline gap-x-2 text-2xl font-medium leading-none md:text-[1.9rem]">
                  {x.from && (
                    <>
                      <span className="text-[#7F8B95]">{x.from}</span>
                      <span aria-hidden="true" className="text-accent">→</span>
                      <span className="sr-only">to</span>
                    </>
                  )}
                  {x.to}
                </span>
                <span className="mt-3 block text-[13px] leading-snug text-[#9AA6B0]">{x.text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* The short version: the whole story in four cards, on a band the full width of the page. */}
        <section className="mt-24 border-y border-white/[0.05] bg-[#14181b] py-20 md:mt-32 md:py-32">
          <div className={WRAP}>
            <h2 className="home-display text-[1.75rem] font-medium leading-none md:text-[2rem]">The short version</h2>
            <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {short.map(([label, text]) => (
                <div key={label} className={CARD}>
                  <dt className="text-[13px] font-medium uppercase tracking-[0.06em] text-fg">{label}</dt>
                  <dd className={`mt-3 text-sm leading-[1.55] ${s.short ? "text-[#9AA6B0]" : "text-[#5B6772]"}`}>
                    <Rich text={text} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* The full story: its contents down the left on a wide screen, the parts on the right. */}
        <div className={`${WRAP} grid gap-x-12 pt-20 md:pt-32 lg:grid-cols-[320px_minmax(0,736px)] lg:justify-between`}>
          <Toc groups={groups} />
          <div className="flex min-w-0 flex-col gap-16 md:gap-20">
            {/* The problem, and what it cost. */}
            {problem && (
              <section id="problem" className={PART}>
                <p className={LABEL}>The problem</p>
                <h2 className={`${H2} mt-3`}>{problem.heading}</h2>
                <div className="mt-7 flex flex-col gap-5">
                  <Paragraphs list={problem.paragraphs} />
                  {s.draft && problem.paragraphs.length === 0 && (
                    <Pending>The problem in your words: where this was, who depended on it, and what an ordinary day looked like.</Pending>
                  )}
                  {s.problem?.costHeading && <h3 className="home-display mt-6 text-[1.4rem] font-medium">{s.problem.costHeading}</h3>}
                  {s.problem?.cost && <Paragraphs list={s.problem.cost} />}
                  {s.problem?.chart && (
                    <div className="mt-3">
                      <Chart chart={s.problem.chart} />
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* The hard parts of what was built, as cards, each with a figure where there is one. */}
            {s.inside && (
              <section id="inside" className={PART}>
                <p className={LABEL}>{s.inside.label}</p>
                <h2 className={`${H2} mt-3`}>{s.inside.heading}</h2>
                {s.inside.intro && <p className={`${BODY} mt-6`}>{s.inside.intro}</p>}
                <ul className="mt-7 grid gap-4 sm:grid-cols-2">
                  {s.inside.items.map((x) => (
                    <li key={x.name} className={`${CARD} flex flex-col`}>
                      {x.figure && <span className="home-display text-[1.6rem] font-medium leading-none">{x.figure}</span>}
                      <span className={`text-[17px] font-medium leading-snug ${x.figure ? "mt-4" : ""}`}>{x.name}</span>
                      <span className="mt-2.5 text-sm leading-[1.6] text-[#9AA6B0]">{x.body}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* How the system works, step by step, where the story is about a system. */}
            {architecture && (
              <section id="how-it-works" className={PART}>
                <Architecture data={architecture} />
              </section>
            )}

            {/* The decisions, in the order he made them. A draft shows one, empty, so the shape is clear. */}
            {decisions.map((d, i) => (
              <section key={d ? d.id : "pending"} id={d ? d.id : "decision-01"} className={PART}>
                <p className={LABEL}>
                  Decision {two(i + 1)} of {d ? two(decisions.length) : "0X"}
                </p>
                <h2 className={`home-display mt-3 text-[2rem] font-medium leading-[1.1] md:text-[2.5rem] ${d ? "" : "text-[#7F8B95]"}`}>{d ? d.title : "The first call you made"}</h2>
                <p className={`home-display mt-8 border-l-[3px] border-fg pl-6 text-[1.35rem] font-medium leading-[1.2] md:text-[1.75rem] ${d ? "" : "text-[#7F8B95]"}`}>
                  {d ? d.principle : "The principle behind it, in one line."}
                </p>
                <div className="mt-8 flex flex-col gap-5">{d ? <Paragraphs list={d.paragraphs} /> : <Pending>The story of the decision, from your answers.</Pending>}</div>
                <div className="mt-8 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/[0.12] bg-[#0f1215] p-6">
                    <p className={`${LABEL} flex items-center gap-2`}>
                      <Mark kind="temptation" /> The temptation
                    </p>
                    {d && <p className="mt-4 text-[17px] font-medium leading-snug">{d.temptation.title}</p>}
                    <p className={`text-sm leading-[1.55] ${d ? "mt-2.5 text-[#9AA6B0]" : "mt-4 text-[#7F8B95]"}`}>{d ? d.temptation.body : "The easier or expected option you turned down."}</p>
                  </div>
                  <div className="rounded-2xl bg-[#E6E9EC] p-6 text-[#111315]">
                    <p className="flex items-center gap-2 text-[13px] uppercase tracking-[0.06em] text-[#4A555F]">
                      <Mark kind="call" /> My call
                    </p>
                    {d && <p className="mt-4 text-[17px] font-medium leading-snug">{d.call.title}</p>}
                    <p className={`text-sm leading-[1.55] text-[#303A42] ${d ? "mt-2.5" : "mt-4"}`}>{d ? d.call.body : "What you did instead, and why."}</p>
                  </div>
                </div>
                {d?.chart && (
                  <div className="mt-8">
                    <Chart chart={d.chart} />
                  </div>
                )}
              </section>
            ))}

            {/* What changed, what lasted, and what he would do differently. */}
            {showResults && (
              <section id="impact" className={PART}>
                <p className={LABEL}>Results</p>
                <h2 className={`${H2} mt-3`}>Impact of the work</h2>
                <div className="mt-8 flex flex-col gap-10">
                  {s.results?.map((r) => (
                    <div key={r.heading}>
                      <h3 className="home-display text-[1.4rem] font-medium">{r.heading}</h3>
                      <div className="mt-4 flex flex-col gap-5">
                        <Paragraphs list={r.paragraphs} />
                      </div>
                    </div>
                  ))}
                  {s.draft && !s.results && <Pending>What changed, what outlasted you, what you would do again, and what you would not.</Pending>}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* The other case studies, and the role this one belongs to. */}
        <nav aria-label="More work" className={`${WRAP} pt-24 md:pt-32`}>
          <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-16 md:pt-20">
            {others.map((o) => (
              <StudyCard key={o.slug} s={o} />
            ))}
            <Link href={`/work/${chapter.slug}/`} className="mt-5 inline-flex min-h-11 w-fit items-center gap-2.5 text-sm font-medium text-fg transition-colors hover:text-accent">
              The whole role: {chapter.name} <Arrow className="h-4 w-4" />
            </Link>
          </div>
        </nav>
      </article>
    </div>
  );
}
