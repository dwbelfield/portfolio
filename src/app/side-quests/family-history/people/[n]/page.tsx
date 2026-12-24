import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/family/Avatar";
import { Arrow } from "@/components/Doors";
import { GRADES, HOME, ancestors, chaptersOf, docs, docsOf, generation, line, people, personHref, portraitCredit, portraitOf, recordHref, relation, servedAs, settingOf, shortTitle, sourceHref, sources, years } from "@/content/family";
import { site } from "@/content/site";
import { familyCard, openGraph } from "@/lib/social";

export function generateStaticParams() {
  return ancestors.map((n) => ({ n: String(n) }));
}

export async function generateMetadata(props: PageProps<"/side-quests/family-history/people/[n]">): Promise<Metadata> {
  const { n } = await props.params;
  const p = people[n];
  if (!p || !ancestors.includes(+n)) return {};
  const title = `${p.name}${years(p) ? `, ${years(p)}` : ""}`;
  return { title: { absolute: `${title} · Belfield family history` }, description: p.blurb ?? `${p.name}, ${relation(+n).toLowerCase()} of Derek Belfield.`, alternates: { canonical: personHref(n) }, openGraph: openGraph({ title: `${title} · ${site.name}`, description: p.blurb ?? "", path: personHref(n), image: familyCard }) };
}

/** A relative in the small family map: a face or initials, a name, and what they are to the person on the page. */
function Kin({ n, role }: { n: number; role: string }) {
  const p = people[n];
  if (!p) return null;
  const inner = (
    <>
      <Avatar n={n} className="h-12 w-12 shrink-0 rounded-full" sizes="48px" text="text-base" />
      <span className="min-w-0">
        <span className="block text-[12px] text-[#7F8B95]">{role}</span>
        <span className="fam-serif block truncate text-lg leading-tight">{p.name}</span>
      </span>
    </>
  );
  return (
    <li>
      {p.living || n === 1 ? <span className="flex items-center gap-3 rounded-2xl p-2">{inner}</span> : <Link href={personHref(n)} className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/[0.05]">{inner}</Link>}
    </li>
  );
}

const LABEL = "text-[11px] uppercase tracking-[0.14em] text-[#7F8B95]";

export default async function PersonPage(props: PageProps<"/side-quests/family-history/people/[n]">) {
  const { n: raw } = await props.params;
  const n = +raw;
  const p = people[n];
  if (!p || !ancestors.includes(n)) notFound();

  const c = line(n).color;
  const g = generation(n);
  const img = portraitOf(n);
  const served = servedAs(n);
  const inChapters = chaptersOf(n);
  const copies = docsOf(n);
  const others = (p.sources ?? []).filter((k) => sources[k] && !docs[k]);
  const setting = settingOf(n);
  const spouse = n % 2 === 0 ? n + 1 : n - 1;
  // The way home: each child in turn, down to Derek.
  const trail: number[] = [];
  for (let k = Math.floor(n / 2); k >= 1; k = Math.floor(k / 2)) trail.push(k);
  // Someone else to meet: the next ancestor in the same generation who has a life written up, else the next at all.
  const at = ancestors.indexOf(n);
  const next = ancestors[(at + 1) % ancestors.length];
  const prev = ancestors[(at - 1 + ancestors.length) % ancestors.length];

  return (
    <div className="home-surface">
      <article className="mx-auto w-full max-w-[1216px] px-6 pb-40 pt-32 md:px-8 md:pt-40">
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[#9AA6B0]">
          <Link href={HOME} className="inline-flex min-h-11 items-center gap-2.5 transition-colors hover:text-fg">
            <Arrow className="h-4 w-4 rotate-180" /> Family history
          </Link>
          <Link href={`${HOME}people/`} className="inline-flex min-h-11 items-center transition-colors hover:text-fg">
            All the people
          </Link>
        </nav>

        <header className="mt-6 grid items-end gap-x-14 gap-y-8 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h1 className="fam-serif max-w-[16ch] text-[3rem] leading-[0.98] sm:text-[4.25rem] lg:text-[5.5rem]">{p.name}</h1>
            {years(p) && <p className="fam-serif mt-4 text-2xl italic tabular-nums text-[#9AA6B0] md:text-3xl">{years(p)}</p>}
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-5 text-[14px] font-medium">
              <span style={{ color: c }}>{relation(n)}</span>
              <span className="text-[#5b6670]">·</span>
              <span className="text-[#9AA6B0]">{line(n).label} line</span>
              <span className="text-[#5b6670]">·</span>
              <span className="text-[#9AA6B0]">{g} generation{g > 1 ? "s" : ""} back</span>
            </p>
            {p.origin && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-1.5 text-[13px] text-[#C9D1D8]">
                <span className="text-[11px] uppercase tracking-[0.14em] text-accent">Roots in</span>
                {p.origin}
              </p>
            )}
          </div>
          <div className="shrink-0">
            <Avatar n={n} className={img ? "aspect-[4/5] w-44 rounded-[28px] md:w-60" : "h-32 w-32 rounded-full md:h-44 md:w-44"} sizes="240px" text="text-5xl md:text-6xl" />
            {img && portraitCredit(n) && <p className="mt-2 w-44 text-[11px] leading-snug text-muted-foreground md:w-60">{portraitCredit(n)}</p>}
          </div>
        </header>
        <span className="mt-10 block h-px w-full" style={{ background: `linear-gradient(90deg, ${c}, ${c}00 70%)` }} />

        <div className="mt-10 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            {p.blurb && <p className="fam-serif max-w-[30ch] text-[1.75rem] leading-[1.25] text-[#E6EAED] md:text-[2.25rem]">{p.blurb}</p>}

            {served.map((s) => (
              <div key={s.war} className="mt-8 rounded-[22px] border border-accent/25 bg-accent/[0.06] p-5 md:p-6">
                <p className="text-[13px] font-medium text-accent">
                  In uniform · {s.war} · <span className="tabular-nums">{s.dates}</span>
                </p>
                <p className="fam-serif mt-1 text-2xl leading-tight">{s.branch}</p>
                <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-[#C9D1D8]">{s.detail}</p>
              </div>
            ))}

            {!!p.bio?.length && (
              <div className="mt-10 max-w-[66ch] space-y-5 text-[17px] leading-[1.7] text-[#C9D1D8] md:text-lg">
                {p.bio.map((t, i) => (
                  <p key={i} className={i === 0 ? "first-letter:fam-serif first-letter:float-left first-letter:mr-2 first-letter:text-[3.4rem] first-letter:leading-[0.85] first-letter:text-fg" : ""}>
                    {t}
                  </p>
                ))}
              </div>
            )}

            {!!p.facts?.length && (
              <dl className="mt-10 grid gap-x-8 gap-y-5 sm:grid-cols-3">
                {p.facts.map(([k, v]) => (
                  <div key={k} className="border-t border-white/10 pt-3">
                    <dt className={LABEL}>{k}</dt>
                    <dd className="fam-serif mt-1 text-xl leading-snug">{v}</dd>
                  </div>
                ))}
              </dl>
            )}

            {!!copies.length && (
              <section className="mt-16">
                <h2 className="fam-serif text-3xl md:text-4xl">In the records</h2>
                <p className="mt-2 text-[15px] text-[#9AA6B0]">Copies of the originals, kept on this site. Open one to read it.</p>
                <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                  {copies.map((k) => {
                    const d = docs[k];
                    return (
                      <li key={k}>
                        <Link href={recordHref(k)} className="home-raised home-lift group flex h-full flex-col overflow-hidden rounded-[22px]">
                          <span className="relative block aspect-[16/9] overflow-hidden bg-[#e9e4d8]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={d.detail ?? d.full} alt="" loading="lazy" className={`absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-[1.04] ${d.detail ? "object-cover object-left" : "object-cover object-top"}`} />
                          </span>
                          <span className="flex flex-1 flex-col p-5">
                            <span className="text-[15px] font-medium leading-snug">{shortTitle(sources[k].title)}</span>
                            <span className="mt-auto pt-3 text-[13px] text-accent">{d.pages?.length ? `Read all ${d.pages.length} pages` : "Open the record"} →</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {(p.why || !!others.length) && (
              <section className="mt-16 max-w-[66ch]">
                <h2 className="fam-serif text-3xl md:text-4xl">How we know</h2>
                {p.grade && (
                  <p className="mt-4 inline-flex items-center gap-2.5 rounded-full border border-white/10 px-4 py-2 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: c, opacity: p.grade === "H" ? 1 : p.grade === "M" ? 0.6 : 0.3 }} />
                    <span className="font-medium">{GRADES[p.grade]}</span>
                    <span className="text-[#9AA6B0]">link to {people[Math.floor(n / 2)]?.name.split(" ")[0] ?? "the next generation"}</span>
                  </p>
                )}
                {p.why && <p className="mt-4 text-[15px] leading-relaxed text-[#A9B4BD]">{p.why}</p>}
                {!!others.length && (
                  <ul className="mt-5 space-y-2 text-[14px] leading-snug">
                    {others.map((k) => (
                      <li key={k} className="border-l border-white/10 pl-4">
                        {sources[k].url ? (
                          <a href={sourceHref(k)} target="_blank" rel="noreferrer" className="text-[#9AA6B0] underline decoration-white/20 underline-offset-4 transition-colors hover:text-fg">
                            {sources[k].title}
                          </a>
                        ) : (
                          <span className="text-[#9AA6B0]">{sources[k].title}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {!!setting.length && (
              <section className="mt-16">
                <h2 className="fam-serif text-3xl md:text-4xl">Their world</h2>
                <ul className="mt-6 grid gap-5 sm:grid-cols-2">
                  {setting.slice(0, 6).map((s) => (
                    <li key={s.id}>
                      <figure>
                        <Image src={s.src} alt={s.title} width={s.w} height={s.h} sizes="(min-width: 640px) 400px, 92vw" className="aspect-[4/3] w-full rounded-[18px] border border-white/[0.07] object-cover object-[50%_30%]" />
                        <figcaption className="px-1 pt-2.5">
                          <span className="block text-sm font-medium leading-snug">{s.title}</span>
                          <span className="mt-0.5 block text-[12px] leading-snug text-[#7F8B95]">{[s.date, s.credit].filter(Boolean).join(" · ")}</span>
                        </figcaption>
                      </figure>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="space-y-10 lg:sticky lg:top-28 lg:self-start">
            <section>
              <h2 className={LABEL}>Family</h2>
              <ul className="mt-3 space-y-0.5">
                <Kin n={2 * n} role="Father" />
                <Kin n={2 * n + 1} role="Mother" />
                <Kin n={spouse} role={n % 2 === 0 ? "Wife" : "Husband"} />
                <Kin n={Math.floor(n / 2)} role={Math.floor(n / 2) % 2 === 0 ? "Son" : Math.floor(n / 2) === 1 ? "Son" : "Daughter"} />
              </ul>
              {!people[2 * n] && !people[2 * n + 1] && <p className="mt-3 px-2 text-[13px] leading-snug text-[#7F8B95]">Parents not found yet. This is where the trail ends for now.</p>}
            </section>

            <section>
              <h2 className={LABEL}>The line down to Derek</h2>
              <ol className="mt-4 border-l border-white/[0.14]">
                <li className="relative pb-3 pl-5">
                  <span className="absolute -left-[5px] top-[7px] h-[9px] w-[9px] rounded-full" style={{ background: c }} />
                  <span className="text-sm font-medium">{p.name}</span>
                </li>
                {trail.map((k) => (
                  <li key={k} className="relative pb-3 pl-5 last:pb-0">
                    <span className="absolute -left-[3px] top-[9px] h-[5px] w-[5px] rounded-full bg-[#5b6670]" />
                    {k === 1 || people[k].living ? (
                      <span className="text-sm text-[#9AA6B0]">{people[k].name}</span>
                    ) : (
                      <Link href={personHref(k)} className="text-sm text-[#9AA6B0] transition-colors hover:text-fg">
                        {people[k].name}
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </section>

            {!!inChapters.length && (
              <section>
                <h2 className={LABEL}>Their part of the story</h2>
                <ul className="mt-3 space-y-3">
                  {inChapters.map((ch) => (
                    <li key={ch.slug}>
                      <Link href={`${HOME}${ch.slug}/`} className="group block">
                        <span className="fam-serif block text-xl leading-tight transition-colors group-hover:text-accent">{ch.title} →</span>
                        <span className="block text-[13px] text-[#7F8B95]">
                          {ch.era} · {ch.place}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>

        <nav className="mt-24 grid grid-cols-1 gap-4 border-t border-white/10 pt-8 sm:grid-cols-2" aria-label="More people">
          {[
            [prev, "Previous"],
            [next, "Next"],
          ].map(([k, label]) => (
            <Link key={label as string} href={personHref(k as number)} className={`home-raised home-lift flex min-w-0 items-center gap-4 rounded-[22px] p-4 ${label === "Next" ? "sm:flex-row-reverse sm:text-right" : ""}`}>
              <Avatar n={k as number} className="h-14 w-14 shrink-0 rounded-full" sizes="56px" text="text-lg" />
              <span className="min-w-0">
                <span className="block text-[12px] text-[#7F8B95]">{label as string}</span>
                <span className="fam-serif block truncate text-xl">{people[k as number].name}</span>
                <span className="block truncate text-[13px] text-[#9AA6B0]">{relation(k as number)}</span>
              </span>
            </Link>
          ))}
        </nav>
      </article>
    </div>
  );
}
