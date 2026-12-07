import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import CredentialCarousel from "@/components/CredentialCarousel";
import { Arrow } from "@/components/Doors";
import { site, chapters, career, credentials, author } from "@/content/site";
import { openGraph } from "@/lib/social";

const description =
  "Derek Belfield: fourteen years of programs in Marine aviation, payments, and manufacturing. No failed audits. Now delivering with AI agents.";

export const metadata: Metadata = {
  alternates: { canonical: "/about/" },
  title: "About",
  description,
  openGraph: openGraph({ title: `About · ${site.name}`, description, path: "/about/" }),
};

/* The page is his career on one page, set on the same measure as a case study. */
const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const H2 = "home-display text-[1.75rem] font-medium leading-[1.15] md:text-4xl";
const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";
/** A part of the page: ruled off from the one before. */
const PART = "border-t border-white/[0.08] pt-16 md:pt-20";

/** The career in four figures. Each is stated in full on a role page. */
const figures = [
  { to: "14", text: "years inside highly regulated industries" },
  { to: "60", text: "people in the largest team I led" },
  { to: "0", text: "failed audits or examinations, in aviation safety and payments" },
  { to: "295", text: "students I trained in Lean Six Sigma" },
];

/** Where each book's cover lives (under /public). */
const cover = (title: string) => `/media/books/${title.toLowerCase()}.jpg`;

export default function AboutPage() {
  // Employers newest first, then what he builds on his own time.
  const employers = chapters.filter((c) => c.kind !== "side").reverse();
  const own = chapters.filter((c) => c.kind === "side");
  const facts = [
    ["Based in", site.location],
    ["Looking for", "Program management and AI roles, remote or relocation"],
    ["Service", "United States Marine Corps, 2012 to 2020"],
  ];

  return (
    <div className="home-surface">
      <div className={`${WRAP} pb-8`}>
        {/* Who he is, in his own words, beside his photo. */}
        <header className="grid gap-x-16 gap-y-12 pt-32 md:pt-40 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
          <div>
            <p className={LABEL}>About</p>
            <h1 className="home-display mt-4 text-[2.5rem] font-medium leading-[1.08] md:text-[3.5rem]">{site.name}</h1>
            <div className="mt-7 flex max-w-[640px] flex-col gap-5 text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">
              <p>
                I’ve managed <b className="font-medium text-fg">highly regulated programs</b> for 14 years across a variety of industries: eight in{" "}
                <b className="font-medium text-fg">aviation</b>, six in <b className="font-medium text-fg">payments</b> and{" "}
                <b className="font-medium text-fg">consumer products</b>.
              </p>
              <p>
                Now I’m focused on using <b className="font-medium text-fg">AI</b> to improve operational and program management outcomes. On nights and
                weekends I build software with AI agents and write a dark fantasy series.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={`mailto:${site.email}`} className="inline-flex min-h-12 items-center rounded-full bg-[#F5F6F7] px-6 font-medium text-[#111315] transition-colors hover:bg-white">
                Get in touch
              </a>
              <a
                href={site.linkedin}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center rounded-full border border-white/15 px-6 font-medium text-fg transition-colors hover:border-white/40"
              >
                LinkedIn<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </div>
          <div>
            <div className="home-raised relative mx-auto aspect-[48/50] w-full max-w-[360px] overflow-hidden rounded-[28px]">
              <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,rgba(245,246,247,0.08),transparent_60%)]" />
              <Image src="/media/derek.png" alt="Derek Belfield" fill priority sizes="(min-width: 1024px) 360px, 88vw" className="object-contain object-bottom" />
            </div>
            <dl className="mx-auto mt-6 max-w-[360px]">
              {facts.map(([label, value]) => (
                <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0">
                  <dt className={LABEL}>{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        {/* The career in four figures, on hairlines. */}
        <ul className="mt-16 grid grid-cols-2 gap-x-4 gap-y-8 md:mt-24 lg:grid-cols-4">
          {figures.map((f) => (
            <li key={f.text} className="border-t border-white/[0.1] pt-4">
              <span className="home-display text-2xl font-medium leading-none md:text-[1.9rem]">{f.to}</span>
              <span className="mt-3 block text-[13px] leading-snug text-[#9AA6B0]">{f.text}</span>
            </li>
          ))}
        </ul>

        {/* The career, newest first: each row opens the role's summary. */}
        <section className={`mt-24 md:mt-32 ${PART}`}>
          <h2 className={H2}>Career</h2>
          <ol className="mt-8">
            {employers.map((c) => {
              const e = career.find((x) => x.slug === c.slug);
              return (
                <li key={c.slug} className="border-b border-white/[0.08] last:border-b-0">
                  <Link href={`/work/${c.slug}/`} className="group grid gap-x-8 gap-y-1.5 py-6 md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-baseline">
                    <span className="text-sm text-[#9AA6B0]">{c.period}</span>
                    <span>
                      <span className="home-display block text-xl font-medium leading-snug md:text-2xl">{c.name}</span>
                      <span className="mt-1 block text-[15px] text-[#C9D1D8]">{e?.roles ?? c.roles.join(", ")}</span>
                      {e?.scope && <span className="mt-2 block max-w-[62ch] text-sm leading-[1.55] text-[#9AA6B0]">{e.scope}</span>}
                    </span>
                    <span className="hidden items-center gap-2 text-sm font-medium text-fg transition-colors group-hover:text-accent md:inline-flex">
                      Role summary <Arrow className="h-4 w-4" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>

        {/* What he builds on his own time. */}
        <section className={`mt-16 md:mt-20 ${PART}`}>
          <h2 className={H2}>Nights and weekends</h2>
          <ol className="mt-8">
            {own.map((c) => (
              <li key={c.slug} className="border-b border-white/[0.08] last:border-b-0">
                <Link href={`/work/${c.slug}/`} className="group grid gap-x-8 gap-y-1.5 py-6 md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-baseline">
                  <span className="text-sm text-[#9AA6B0]">{c.period}</span>
                  <span>
                    <span className="home-display block text-xl font-medium leading-snug md:text-2xl">{c.name}</span>
                    <span className="mt-1 block text-[15px] text-[#C9D1D8]">{c.descriptor}</span>
                  </span>
                  <span className="hidden items-center gap-2 text-sm font-medium text-fg transition-colors group-hover:text-accent md:inline-flex">
                    Summary <Arrow className="h-4 w-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        {/* Education, service and recognition, as a plain list. */}
        <section className={`mt-16 md:mt-20 ${PART}`}>
          <h2 className={H2}>Education and recognition</h2>
          <ul className="mt-8 grid gap-x-12 md:grid-cols-2">
            {credentials.map((c) => (
              <li key={c} className="border-b border-white/[0.08] py-4 text-[15px] leading-snug text-[#C9D1D8]">
                {c}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Course badges, the full width of the page. */}
      <section className="px-6 pt-16 md:px-8 md:pt-20">
        <div className="mx-auto w-full max-w-[1216px]">
          <p className="home-display mb-8 text-center text-2xl font-medium md:mb-10 md:text-3xl">AI learns quickly—so do I</p>
          <CredentialCarousel level="h3" />
        </div>
      </section>

      {/* The books: the covers themselves, each opening its store page. */}
      <section className={`${WRAP} pb-8 pt-24 md:pt-32`}>
        <div className={PART}>
          <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-end">
            <div>
              <h2 className={H2}>{author.series}</h2>
              <p className="mt-3 text-sm text-[#9AA6B0]">
                {author.penName} · {author.claim}
              </p>
            </div>
            <p className="text-base leading-[1.55] text-[#9AA6B0]">{author.seriesBlurb} I write it under the name {author.penName}.</p>
          </div>
          <ol className="mt-10 grid grid-cols-3 gap-4 md:gap-5 lg:grid-cols-6">
            {author.books.map((b) => {
              const art = (
                <Image
                  src={cover(b.title)}
                  alt={`${b.title}: ${author.series} ${b.number}, cover`}
                  width={480}
                  height={720}
                  sizes="(min-width: 1024px) 180px, 30vw"
                  className={`h-auto w-full rounded-lg shadow-[0_18px_30px_-16px_rgba(0,0,0,0.9)] transition-transform duration-300 group-hover:-translate-y-1 ${b.href ? "" : "opacity-60"}`}
                />
              );
              return (
                <li key={b.title}>
                  {b.href ? (
                    <a href={b.href} target="_blank" rel="noreferrer" className="group block">
                      {art}
                      <span className="mt-3 block text-sm font-medium">{b.title}</span>
                      <span className="block text-[13px] text-[#9AA6B0]">
                        {b.number} · {b.status}
                      </span>
                      <span className="sr-only"> on Amazon (opens in a new tab)</span>
                    </a>
                  ) : (
                    <div className="group">
                      {art}
                      <span className="mt-3 block text-sm font-medium">{b.title}</span>
                      <span className="block text-[13px] text-[#9AA6B0]">
                        {b.number} · {b.status}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-1">
            {author.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-fg transition-colors hover:text-accent">
                  {l.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
