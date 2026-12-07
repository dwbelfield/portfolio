import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import { notFound } from "next/navigation";
import RoleSelector from "@/components/RoleSelector";
import Programs from "@/components/Programs";
import EntityMap from "@/components/EntityMap";
import Mandate from "@/components/Mandate";
import Architecture from "@/components/Architecture";
import Toc, { type TocGroup } from "@/components/Toc";
import { Arrow } from "@/components/Doors";
import { chapters, career, site, type Stat } from "@/content/site";
import { positions, programs, programLabels, entityMaps, mandates, architectures } from "@/content/positions";
import { studiesFor, studyHref } from "@/content/caseStudies";
import { openGraph } from "@/lib/social";

export function generateStaticParams() {
  return chapters.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata(props: PageProps<"/work/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const c = chapters.find((x) => x.slug === slug);
  if (!c) return {};
  return {
    title: c.name,
    description: c.order,
    alternates: { canonical: `/work/${c.slug}/` },
    openGraph: openGraph({ title: `${c.name} · ${site.name}`, description: c.order, path: `/work/${c.slug}/` }),
  };
}

/*
 * The same measure as a case study: 1152px across, the facts of the job in a
 * 276px column level with the name, figures on hairlines, then the parts of
 * the page in a 736px column with their contents in a column beside it.
 */
const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const H2 = "home-display text-[1.75rem] font-medium leading-[1.15] md:text-4xl";
const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";
const CARD = "rounded-2xl bg-[#1b2025] p-6";
/** A part of the page: ruled off from the one before, and clear of the floating nav when jumped to. */
const PART = "scroll-mt-28 border-t border-white/[0.08] pt-16 first:border-t-0 first:pt-0 md:pt-20";

/** A figure as it is written: "98.3%", "~$350K", "1,754", or a range given as text. */
function figure(s: Stat) {
  if (s.text) return s.text;
  const digits = s.decimals ?? 0;
  const n = s.grouped ? s.value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : s.value.toFixed(digits);
  return `${s.prefix ?? ""}${n}${s.suffix ?? ""}`;
}

/**
 * A role: the summary of one job, laid out like a case study. The name and
 * what it was, the facts of the job beside it, the figures, then the parts of
 * the page with their contents down the left: the case studies from this
 * role, the positions held, the programs owned, and how it worked.
 */
export default async function ChapterPage(props: PageProps<"/work/[slug]">) {
  const { slug } = await props.params;
  const c = chapters.find((x) => x.slug === slug);
  if (!c) notFound();
  // The other roles in the same list: employers, or his own platforms.
  const siblings = chapters.filter((x) => (x.kind ?? "chapter") === (c.kind ?? "chapter") && x !== c);
  const roles = positions[c.slug];
  const progs = programs[c.slug];
  const map = entityMaps[c.slug];
  const mandate = mandates[c.slug];
  const studies = studiesFor(c.slug);
  // The system diagram moves into the case study that tells its story, where there is one.
  const architecture = studies.some((st) => st.diagram === c.slug) ? undefined : architectures[c.slug];
  const side = c.kind === "side";

  const titles = career.find((x) => x.slug === c.slug)?.roles ?? c.roles.join(", ");
  const facts: [string, React.ReactNode][] = [
    [side ? "What it is" : "Company", c.descriptor],
    [roles && roles.length > 1 ? "Roles" : "Role", titles],
    ["When", c.period],
    ["Where", c.location],
  ];
  const rolesHeading = roles && roles.length > 1 ? "Roles" : side ? "My part" : "The role";
  const programsHeading = programLabels[c.slug] ?? "Programs owned";
  const architectureHeading = architecture?.title.split(":")[0];

  const groups: TocGroup[] = [
    {
      label: "On this page",
      items: [
        ...(studies.length ? [{ id: "case-studies", text: "Case studies" }] : []),
        ...(roles ? [{ id: "roles", text: rolesHeading }] : []),
        ...(progs ? [{ id: "programs", text: programsHeading }] : []),
        ...(map ? [{ id: "pieces", text: "How the pieces fit together" }] : []),
        ...(architecture && architectureHeading ? [{ id: "architecture", text: architectureHeading }] : []),
      ],
    },
  ];

  return (
    <div className="home-surface">
      <article className={`${WRAP} pb-8`}>
        {/* The way back, then the name and what it was, with the facts of the job level with the name. */}
        <header className="pt-32 md:pt-40">
          <Link href="/work/" className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
            <Arrow className="h-4 w-4 rotate-180" /> All work
          </Link>
          <div className="mt-5 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_276px]">
            <div>
              <div className="flex items-center gap-5">
                {c.logo && <Logo src={c.logo.src} alt={c.logo.alt} className="h-11 w-11 shrink-0 text-fg md:h-14 md:w-14" />}
                <h1 className="home-display text-[2.25rem] font-medium leading-[1.1] md:text-5xl">{c.name}</h1>
              </div>
              <p className="mt-6 max-w-[736px] text-lg leading-[1.4] text-[#9AA6B0] md:text-xl">{c.summary}</p>
              {c.credit && <p className="mt-4 max-w-[736px] text-base leading-[1.5] text-[#7F8B95]">{c.credit}</p>}
              {c.link && (
                <a
                  href={c.link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-7 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-white/15 px-5 text-sm font-medium text-fg transition-colors hover:border-white/40"
                >
                  {c.link.label}
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-[#9AA6B0]">
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
            </div>
            <dl>
              {facts.map(([label, value]) => (
                <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0">
                  <dt className={LABEL}>{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        {/* The figures, on hairlines. */}
        <dl className={`mt-16 grid grid-cols-2 gap-x-4 gap-y-8 md:mt-24 ${c.stats.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {c.stats.map((s) => (
            <div key={s.label} className="flex flex-col border-t border-white/[0.1] pt-4">
              <dd className="home-display order-first text-2xl font-medium leading-none md:text-[1.9rem]">{figure(s)}</dd>
              <dt className="mt-3 text-[13px] leading-snug text-[#9AA6B0]">
                {s.label}
                {s.from && <span className="mt-1 block text-[#7F8B95]">{s.from}</span>}
              </dt>
            </div>
          ))}
        </dl>

        {/* The parts of the page: their contents down the left on a wide screen, the parts on the right. */}
        <div className="grid gap-x-12 pt-24 md:pt-32 lg:grid-cols-[320px_minmax(0,736px)] lg:justify-between">
          <Toc groups={groups} />
          <div className="flex min-w-0 flex-col gap-16 md:gap-20">
            {/* Case studies: each achievement in this role that has its own story. */}
            {studies.length > 0 && (
              <section id="case-studies" className={PART}>
                <h2 className={H2}>Case studies</h2>
                <ul className="mt-7 grid gap-4 sm:grid-cols-2">
                  {studies.map((st) => (
                    <li key={st.slug}>
                      <Link href={studyHref(st)} className={`${CARD} group flex h-full flex-col gap-2.5 transition-colors hover:bg-[#232a30]`}>
                        <span className="text-[17px] font-medium leading-snug">{st.title}</span>
                        <span className="text-sm leading-[1.55] text-[#9AA6B0]">{st.teaser}</span>
                        <span className="mt-auto inline-flex items-center gap-2 pt-3 text-sm font-medium text-fg transition-colors group-hover:text-accent">
                          Read the case study <Arrow className="h-4 w-4" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Roles: what he owned, position by position. */}
            {roles && (
              <section id="roles" className={PART}>
                <h2 className={H2}>{rolesHeading}</h2>
                <div className={`${CARD} mt-7 md:p-8`}>
                  {mandate && roles.length === 1 ? <Mandate position={roles[0]} lanes={mandate} /> : <RoleSelector positions={roles} />}
                </div>
              </section>
            )}

            {/* Programs */}
            {progs && (
              <section id="programs" className={PART}>
                <h2 className={H2}>{programsHeading}</h2>
                <div className="mt-7">
                  <Programs programs={progs} />
                </div>
              </section>
            )}

            {/* Entity map: how the portfolio fits together */}
            {map && (
              <section id="pieces" className={PART}>
                <h2 className={H2}>How the pieces fit together</h2>
                <div className="mt-7">
                  <EntityMap data={map} />
                </div>
              </section>
            )}

            {/* Architecture: how the AI system works, step by step */}
            {architecture && (
              <section id="architecture" className={PART}>
                <Architecture data={architecture} />
              </section>
            )}
          </div>
        </div>

        {/* The other roles in the same list. */}
        {siblings.length > 0 && (
          <nav aria-label={side ? "More from nights and weekends" : "More roles"} className="pt-24 md:pt-32">
            <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-16 md:pt-20">
              {siblings.map((x) => (
                <Link key={x.slug} href={`/work/${x.slug}/`} className="group flex items-center justify-between gap-6 rounded-2xl bg-[#1b2025] px-6 py-5 transition-colors hover:bg-[#232a30]">
                  <span>
                    <span className="block text-[13px] text-[#9AA6B0]">{x.period}</span>
                    <span className="home-display mt-1.5 block text-lg font-medium leading-snug">{x.name}</span>
                  </span>
                  <Arrow className="h-5 w-5 shrink-0 text-[#9AA6B0] transition-colors group-hover:text-accent" />
                </Link>
              ))}
            </div>
          </nav>
        )}
      </article>
    </div>
  );
}
