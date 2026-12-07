import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import EssayFigure from "@/components/essay/Figures";
import Rich from "@/components/Rich";
import Schematic from "@/components/Schematic";
import EssayVideo from "@/components/EssayVideo";
import { Arrow } from "@/components/Doors";
import Toc from "@/components/Toc";
import { anchor } from "@/lib/anchor";
import { essays, formatDate } from "@/content/blog";
import { site } from "@/content/site";
import { openGraph } from "@/lib/social";

export function generateStaticParams() {
  return essays.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata(props: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const e = essays.find((x) => x.slug === slug);
  if (!e) return {};
  return {
    // The tab and the search result carry the subtitle, which names what the essay is about; the essay title alone does not.
    // The site's name is left off so the whole of it fits in a search result.
    title: { absolute: `${e.title}: ${e.subtitle}` },
    description: e.description,
    alternates: { canonical: `/blog/${e.slug}/` },
    openGraph: {
      ...openGraph({ title: `${e.title} · ${site.name}`, description: e.description, path: `/blog/${e.slug}/` }),
      type: "article",
      publishedTime: e.published,
      authors: [site.name],
      images: [{ url: e.ogImage, width: 1200, height: 630, alt: e.ogAlt ?? e.cover.alt }],
    },
    twitter: { card: "summary_large_image", images: [e.ogImage] },
  };
}

export default async function EssayPage(props: PageProps<"/blog/[slug]">) {
  const { slug } = await props.params;
  const e = essays.find((x) => x.slug === slug);
  if (!e) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: e.title,
    alternativeHeadline: e.subtitle,
    description: e.description,
    datePublished: e.published,
    image: `${site.url}${e.ogImage}`,
    url: `${site.url}/blog/${e.slug}/`,
    author: { "@id": `${site.url}/#person` },
  };

  // Reading time at about 230 words a minute, from the text alone.
  const words = e.sections
    .flatMap((x) => x.paragraphs)
    .join(" ")
    .replace(/\{\{([^}|]+)(\|[^}]+)?\}\}/g, "$1")
    .split(/\s+/).length;
  const facts = [
    ["Published", formatDate(e.published)],
    ["Read", `${Math.max(1, Math.round(words / 230))} min`],
    ["By", site.name],
  ];

  return (
    <div className="home-surface">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="essay-progress" aria-hidden="true" />
      <article>
        {/* The way back, then the title and its line, with the facts of the piece level with the title, then the drawing on a wide panel. */}
        <header className="mx-auto w-full max-w-[1216px] px-6 pt-32 md:px-8 md:pt-40">
          <Link href="/blog/" className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
            <Arrow className="h-4 w-4 rotate-180" /> Blog
          </Link>
          <div className="mt-5 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_276px]">
            <div>
              <h1 className="home-display max-w-[828px] text-[2.25rem] font-medium leading-[1.1] md:text-5xl">{e.title}</h1>
              <p className="mt-6 max-w-[736px] text-lg leading-[1.4] text-[#9AA6B0] md:text-xl">{e.subtitle}</p>
            </div>
            <dl>
              {facts.map(([label, value]) => (
                <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0">
                  <dt className="text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]">{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{label === "Published" ? <time dateTime={e.published}>{value}</time> : value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {e.video ? (
            <div className="mt-14 aspect-[4/3] overflow-hidden rounded-[28px] bg-[#171b1f] sm:aspect-[16/9] md:mt-24">
              <EssayVideo src={e.video.src} poster={e.video.poster} label={e.video.label} />
            </div>
          ) : (
            e.art && (
              <div className="mt-14 flex aspect-[4/3] items-center justify-center rounded-[28px] bg-[#171b1f] sm:aspect-[16/9] md:mt-24">
                <Schematic id={e.art} className="w-[88%] max-w-[760px] sm:w-[66%]" />
              </div>
            )
          )}
        </header>

        {/* Body: one readable column, with the essay's contents beside it on a wide screen. */}
        <div className="mx-auto grid w-full max-w-[1216px] gap-x-12 px-6 pb-8 pt-24 md:px-8 md:pt-32 lg:grid-cols-[320px_minmax(0,736px)] lg:justify-between">
          <Toc groups={[{ label: "In this essay", items: e.sections.filter((s) => s.heading).map((s) => ({ id: anchor(s.heading), text: s.heading })) }]} />
          <div className="mx-auto w-full min-w-0 max-w-[736px] lg:mx-0">
          {e.sections.map((s, n) => (
            <section key={s.heading || n} id={s.heading ? anchor(s.heading) : undefined} className="mt-14 scroll-mt-28 first:mt-0 md:mt-16">
              {s.heading && <h2 className="home-display text-[1.75rem] font-medium leading-[1.15] md:text-4xl">{s.heading}</h2>}
              {s.paragraphs.map((p, i) => (
                <Fragment key={i}>
                  {/* A paragraph that starts with "### " is a subheading inside the section. */}
                  {p.startsWith("### ") ? (
                    <h3 className="home-display mt-10 text-xl font-medium leading-snug text-fg md:text-2xl">{p.slice(4)}</h3>
                  ) : /^#\d+ /.test(p) ? (
                    // A paragraph that starts with "#1 " is one of a numbered run: the number stands beside it.
                    <div className="mt-9 grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2 md:grid-cols-[3rem_minmax(0,1fr)]">
                      <span aria-hidden="true" className="home-display pt-0.5 text-xl font-medium tabular-nums leading-[1.3] text-accent md:text-2xl">
                        {p.slice(1, p.indexOf(" ")).padStart(2, "0")}
                      </span>
                      <p className="text-base leading-[1.65] text-[#A9B4BD] md:text-[17px]">
                        <Rich text={p.slice(p.indexOf(" ") + 1)} />
                      </p>
                    </div>
                  ) : (
                    <p className={`${i === 0 && !s.heading ? "" : "mt-5"} text-base leading-[1.65] text-[#A9B4BD] md:text-[17px]`}>
                      <Rich text={p} />
                    </p>
                  )}
                  {s.figures?.filter((f) => f.after === i).map((f) => <EssayFigure key={f.id} id={f.id} />)}
                </Fragment>
              ))}
            </section>
          ))}
          <p className="mt-16">
            <Link href="/blog/" className="inline-flex min-h-11 items-center gap-2 font-medium text-fg transition-colors hover:text-accent">
              ← All posts
            </Link>
          </p>
          </div>
        </div>
      </article>
    </div>
  );
}
