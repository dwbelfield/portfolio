import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Rich from "@/components/Rich";
import Toc from "@/components/Toc";
import { Arrow } from "@/components/Doors";
import { anchor } from "@/lib/anchor";
import { chapters, cover, people, photo, record, relation, docs, sourceHref, sources, years } from "@/content/family";
import { site } from "@/content/site";
import { familyCard, openGraph } from "@/lib/social";

const HOME = "/side-quests/family-history/";

export function generateStaticParams() {
  return chapters.map((c) => ({ chapter: c.slug }));
}

export async function generateMetadata(props: PageProps<"/side-quests/family-history/[chapter]">): Promise<Metadata> {
  const { chapter } = await props.params;
  const c = chapters.find((x) => x.slug === chapter);
  if (!c) return {};
  return {
    title: { absolute: `${c.title}: ${c.place}, ${c.era}` },
    description: c.teaser,
    alternates: { canonical: `${HOME}${c.slug}/` },
    openGraph: openGraph({ title: `${c.title} · ${site.name}`, description: c.teaser, path: `${HOME}${c.slug}/`, image: familyCard }),
    twitter: { card: "summary_large_image", images: [familyCard.url] },
  };
}

export default async function ChapterPage(props: PageProps<"/side-quests/family-history/[chapter]">) {
  const { chapter } = await props.params;
  const at = chapters.findIndex((x) => x.slug === chapter);
  if (at < 0) notFound();
  const c = chapters[at];
  const next = chapters[at + 1];
  const img = cover(c);

  // Sources are numbered in the order the chapter first cites them.
  const cited: string[] = [];
  for (const s of c.sections) for (const b of s.blocks) if ("p" in b) for (const k of b.s ?? []) if (sources[k] && !cited.includes(k)) cited.push(k);
  const headings = c.sections.filter((s) => s.heading);
  const who = c.people.filter((n) => people[n] && !people[n].living);

  return (
    <div className="home-surface">
      <div className="essay-progress" aria-hidden="true" />
      <article>
        <header className="mx-auto w-full max-w-[1216px] px-6 pt-32 md:px-8 md:pt-40">
          <Link href={HOME} className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
            <Arrow className="h-4 w-4 rotate-180" /> Three centuries of an American family
          </Link>
          <div className="mt-5 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_276px]">
            <div>
              <h1 className="fam-serif max-w-[828px] text-[2.75rem] leading-[1.02] md:text-[4.5rem]">{c.title}</h1>
              <p className="mt-6 max-w-[736px] text-lg leading-[1.4] text-[#9AA6B0] md:text-xl">{c.teaser}</p>
            </div>
            <dl>
              {[
                ["Chapter", `${at + 1} of ${chapters.length}`],
                ["Years", c.era],
                ["Where", c.place],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0">
                  <dt className="text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]">{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {img && (
            <div className="relative mt-14 aspect-[4/3] overflow-hidden rounded-[28px] bg-[#171b1f] sm:aspect-[16/9] md:mt-24">
              {/* A tall portrait is shown whole, over a blurred copy of itself; a wide picture fills the panel. */}
              {img.h > img.w ? (
                <>
                  <Image src={img.src} alt="" fill sizes="92vw" className="scale-110 object-cover opacity-35 blur-3xl" />
                  <Image src={img.src} alt={img.alt} fill priority sizes="(min-width: 1280px) 1152px, 92vw" className="object-contain py-6 drop-shadow-2xl md:py-10" />
                </>
              ) : (
                <Image src={img.src} alt={img.alt} fill priority sizes="(min-width: 1280px) 1152px, 92vw" className="object-cover" />
              )}
            </div>
          )}
        </header>

        <div className="mx-auto grid w-full max-w-[1216px] gap-x-12 px-6 pb-8 pt-24 md:px-8 md:pt-32 lg:grid-cols-[320px_minmax(0,736px)] lg:justify-between">
          {/* Beside the text on a wide screen: the parts of the chapter, or the people in it when it has no parts. */}
          {headings.length ? (
            <Toc groups={[{ label: "In this chapter", items: headings.map((s) => ({ id: anchor(s.heading), text: s.heading })) }]} />
          ) : (
            <aside className="sticky top-28 hidden self-start border-t border-white/10 pt-5 lg:block">
              <p className="px-3 pb-2 text-[12px] uppercase tracking-[0.08em] text-[#7F8B95]">In this chapter</p>
              <ul>
                {who.map((n) => (
                  <li key={n} className="px-3 py-2 text-[14px] leading-snug">
                    <span className="block font-medium">{people[n].name}</span>
                    <span className="text-[#9AA6B0]">
                      {relation(n)}
                      {years(people[n]) && ` · ${years(people[n])}`}
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
          )}
          <div className="mx-auto w-full min-w-0 max-w-[736px] lg:mx-0">
            {c.sections.map((s, n) => (
              <section key={s.heading || n} id={s.heading ? anchor(s.heading) : undefined} className="mt-14 scroll-mt-28 first:mt-0 md:mt-16">
                {s.heading && <h2 className="fam-serif text-[2rem] leading-[1.1] md:text-[2.6rem]">{s.heading}</h2>}
                {s.blocks.map((b, i) => {
                  if ("p" in b) {
                    return (
                      <p key={i} className={`${i === 0 && !s.heading ? "text-lg text-[#C9D1D8] md:text-xl" : "mt-5 text-base text-[#A9B4BD] md:text-[17px]"} leading-[1.65]`}>
                        <Rich text={b.p} />
                        {(b.s ?? [])
                          .filter((k) => sources[k])
                          .map((k) => (
                            <sup key={k} className="ml-0.5">
                              <a href={`#source-${cited.indexOf(k) + 1}`} className="px-0.5 text-[11px] tabular-nums text-accent no-underline hover:underline" aria-label={`Source ${cited.indexOf(k) + 1}`}>
                                {cited.indexOf(k) + 1}
                              </a>
                            </sup>
                          ))}
                      </p>
                    );
                  }
                  if ("pull" in b) {
                    return (
                      <p key={i} className="fam-serif my-12 border-l-2 border-accent pl-6 text-[1.75rem] italic leading-[1.2] md:text-[2.25rem]">
                        {b.pull}
                      </p>
                    );
                  }
                  if ("facts" in b) {
                    return (
                      <dl key={i} className="my-10 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
                        {b.facts.map(([k, v]) => (
                          <div key={k} className="border-t border-white/[0.14] pt-3">
                            <dd className="fam-serif text-[1.75rem] leading-none md:text-[2rem]">{v}</dd>
                            <dt className="mt-2 text-[13px] leading-snug text-[#9AA6B0]">{k}</dt>
                          </div>
                        ))}
                      </dl>
                    );
                  }
                  if ("aside" in b) {
                    return (
                      <aside key={i} className="home-raised my-10 rounded-[20px] p-6 md:p-7">
                        <p className="home-display text-lg font-medium text-accent">{b.title}</p>
                        <p className="mt-2 text-[15px] leading-relaxed text-[#C9D1D8]">
                          <Rich text={b.aside} />
                        </p>
                      </aside>
                    );
                  }
                  const fig = "photo" in b ? photo(b.photo) : record(b.record);
                  if (!fig) return null;
                  const tall = fig.h > fig.w * 1.15;
                  return (
                    <figure key={i} className={`my-10 ${tall ? "mx-auto max-w-[420px]" : ""}`}>
                      <div className="home-raised overflow-hidden rounded-[20px]">
                        <Image src={fig.src} alt={fig.title} width={fig.w} height={fig.h} sizes="(min-width: 768px) 736px, 92vw" className="h-auto w-full" />
                      </div>
                      <figcaption className="mt-3 text-[13px] leading-snug text-[#7F8B95]">{b.caption}</figcaption>
                    </figure>
                  );
                })}
              </section>
            ))}

            {!!cited.length && (
              <section className="mt-16 border-t border-white/10 pt-8">
                <h2 className="home-display text-xl font-medium">Sources</h2>
                <ol className="mt-4 flex flex-col gap-2 text-[13px] leading-snug text-[#9AA6B0]">
                  {cited.map((k, i) => (
                    <li key={k} id={`source-${i + 1}`} className="grid scroll-mt-28 grid-cols-[2rem_minmax(0,1fr)]">
                      <span className="tabular-nums text-accent">{i + 1}</span>
                      <a href={sourceHref(k)} target={docs[k] ? undefined : "_blank"} rel="noreferrer" className="underline decoration-white/20 underline-offset-4 transition-colors hover:text-fg">
                        {sources[k].title}
                        {docs[k] && <span className="ml-2 whitespace-nowrap text-[11px] uppercase tracking-[0.12em] text-accent no-underline">Copy here</span>}
                      </a>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <div className="mt-16">
              {next ? (
                <Link href={`${HOME}${next.slug}/`} className="home-raised home-lift block rounded-[28px] p-7 transition-colors md:p-9">
                  <span className="text-sm text-[#9AA6B0]">
                    Next · {next.era} · {next.place}
                  </span>
                  <span className="fam-serif mt-2 block text-3xl leading-tight md:text-[2.5rem]">{next.title} →</span>
                </Link>
              ) : (
                <Link href={`${HOME}#tree`} className="home-raised home-lift block rounded-[28px] p-7 transition-colors md:p-9">
                  <span className="text-sm text-[#9AA6B0]">The end, for now</span>
                  <span className="home-display mt-2 block text-2xl font-medium leading-tight md:text-3xl">See the whole family tree →</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
