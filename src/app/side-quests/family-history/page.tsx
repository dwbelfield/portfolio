import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Avatar from "@/components/family/Avatar";
import Carousel from "@/components/family/Carousel";
import FanChart from "@/components/family/FanChart";
import NotableGrid, { type NotableCard } from "@/components/family/NotableGrid";
import ServiceRoll, { type RollEra } from "@/components/family/ServiceRoll";
import { Reveal } from "@/components/primitives";
import { GRADES, HOME, ancestors, chapters, cover, docKind, docYear, docs, face, notables, ownService, people, personHref, photo, portraitOf, record, recordHref, relation, service, shortTitle, sources, years } from "@/content/family";
import { site } from "@/content/site";
import { familyCard, openGraph } from "@/lib/social";

const description =
  "I traced my family back as far as the records go: colonial Virginia, the Panama Canal Zone, West Texas and a lot of military service. Here is what turned up, with the documents.";

export const metadata: Metadata = {
  alternates: { canonical: "/side-quests/family-history/" },
  title: "Three centuries of an American family",
  description,
  openGraph: openGraph({ title: `Three centuries of an American family · ${site.name}`, description, path: "/side-quests/family-history/", image: familyCard }),
  twitter: { card: "summary_large_image", images: [familyCard.url] },
};

const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const GAP = "mt-28 md:mt-40";
/** A section's opening: the serif title, one plain line, and a way further in. */
function Head({ title, lead, more }: { title: React.ReactNode; lead: string; more?: { href: string; label: string } }) {
  return (
    <Reveal className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div>
        <h2 className="fam-serif text-[2.75rem] leading-[1] md:text-[4.5rem]">{title}</h2>
        <p className="mt-4 max-w-[50ch] text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">{lead}</p>
      </div>
      {more && (
        <Link href={more.href} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/15 px-6 text-sm font-medium transition-colors hover:border-accent hover:text-accent">
          {more.label} →
        </Link>
      )}
    </Reveal>
  );
}

const inUniform = service.reduce((a, e) => a + e.entries.length, 0);
const figures = [
  { to: String(ancestors.length), text: "ancestors with a page", href: `${HOME}people/` },
  { to: String(inUniform), text: "found in uniform", href: "#service" },
  { to: String(Object.keys(docs).length), text: "original records to read", href: `${HOME}records/` },
  { to: String(chapters.length), text: "chapters", href: "#story" },
];

/* Ways in: the finds a visitor is most likely to retell. Each leads to a person, a chapter or a record. */
const finds: { kicker: string; title: string; text: string; href: string; img?: string; paper?: boolean; pos?: string }[] = [
  {
    kicker: "1791 · Westmoreland County, Virginia",
    title: "The planter who freed five hundred people",
    text: "My 6th great-grandfather, Robert Carter III, enslaved more than 500 people. In 1791 he signed a deed to free every one of them. His neighbors and his own sons-in-law fought him on it.",
    href: `${HOME}the-resolves-and-the-deed/`,
    img: record("robert-carter-iii")?.src,
    pos: "object-[50%_15%]",
  },
  {
    kicker: "1863 · Civil War",
    title: "“Sympathies with the North”",
    text: "George Belfield joined the Confederate army, quit within a year, and crossed over to the Union side.",
    href: personHref(32),
    img: docs.rcsrgeorge?.full,
    paper: true,
  },
  {
    kicker: "May 1944 · near Minturno, Italy",
    title: "Wounded on the road to Rome",
    text: "My great-grandfather was drafted out of Baltimore at twenty-six. We found the company clerk’s report from the week he was hit.",
    href: personHref(8),
    img: photo(1)?.src,
    pos: "object-[50%_20%]",
  },
  {
    kicker: "1836 · Richmond County, Virginia",
    title: "The family Bible",
    text: "Eleven handwritten pages, kept from the 1680s to 1938. This is the book that ties us to the colonial Belfields.",
    href: recordHref("rbible"),
    img: docs.rbible?.full,
    paper: true,
  },
  {
    kicker: "1862 · Mississippi",
    title: "A train to the fight at Iuka",
    text: "James Ives lost his leg in a train wreck on the way to his regiment. His sworn statement about it still exists.",
    href: personHref(100),
    img: docs.pensionIves?.detail,
    paper: true,
  },
  {
    kicker: "1859–1929 · Natchez to Panama",
    title: "From Natchez to the Panama Canal",
    text: "Joseph Wood was born in Natchez, spent twenty-four years as a Treasury clerk, then moved the family to Panama to run the canal’s pay office.",
    href: `${HOME}between-two-oceans/`,
    img: photo(12)?.src,
  },
  {
    kicker: "1847 · Unterrodach, Bavaria",
    title: "The raft master’s daughter",
    text: "Margaretha Wich grew up in a village that floated timber down the river for a living. She left for Baltimore in 1869 and raised ten children there.",
    href: personHref(37),
    img: photo(60)?.src,
    pos: "object-center",
  },
  {
    kicker: "1841 · Washington, D.C.",
    title: "A president in the family",
    text: "William Henry Harrison was a great-grandson of Robert “King” Carter, which makes him a distant cousin. So is his grandson, President Benjamin Harrison.",
    href: "#notable",
    img: "/media/side-quests/family/notable-william-henry-harrison.jpg",
    pos: "object-[50%_20%]",
  },
  {
    kicker: "1673 · Steeton, Yorkshire",
    title: "A manor house in Yorkshire",
    text: "One line probably runs back to the Fairfaxes of Steeton Hall, where a colonel died fighting for Parliament in the English Civil War.",
    href: `${HOME}before-america/`,
    img: photo(64)?.src,
    pos: "object-center",
  },
];

const DOT = { H: "", M: "probable", L: "unproved" } as const;

export default function FamilyHistoryPage() {
  // Oldest on the left: a 1753 portrait, then photographs from about 1905 to the 1960s.
  const faces = [record("robert-carter-iii"), photo(2), photo(17), photo(3), photo(4), photo(0)].filter((x) => !!x);

  const roll: RollEra[] = service.map((era) => ({
    id: era.id,
    war: era.war,
    years: era.years,
    year: era.years.match(/^\d{4}/)?.[0] ?? "1700s",
    note: era.note,
    entries: era.entries.map((e) => {
      const p = e.n ? people[e.n] : undefined;
      const img = e.photo !== undefined ? photo(e.photo) : e.n ? portraitOf(e.n) : undefined;
      return { key: String(e.name ?? e.n), name: e.name ?? p?.name ?? "", branch: e.branch, relation: e.relation ?? (e.n ? relation(e.n) : ""), dates: e.dates, detail: e.detail, grade: e.grade, gradeLabel: GRADES[e.grade], collateral: !!e.collateral, face: img?.src, href: e.n && e.n > 1 && people[e.n] && !people[e.n].living ? personHref(e.n) : undefined };
    }),
  }));

  // Pictured names first, so the shelf opens on faces.
  const shelf: NotableCard[] = [...notables.filter((p) => face(p)), ...notables.filter((p) => !face(p))].map((p) => ({
    name: p.name,
    years: p.years,
    kind: p.kind,
    known: p.known,
    how: p.how,
    soft: p.grade && p.kind !== "legend" ? DOT[p.grade] || undefined : undefined,
    img: face(p) ?? undefined,
    href: p.n && people[p.n] ? personHref(p.n) : undefined,
  }));

  // People to meet first: everyone with a photograph, then the ones with the most records behind them.
  const meet = [...ancestors.filter((n) => portraitOf(n)), ...ancestors.filter((n) => !portraitOf(n) && people[n].bio?.length).sort((a, b) => (people[b].sources?.filter((k) => docs[k]).length ?? 0) - (people[a].sources?.filter((k) => docs[k]).length ?? 0))].slice(0, 10);

  // A sample of the library: one or two of each kind, oldest first.
  const shelfDocs = ["rbible", "rchanc1818", "rrepclaim977", "rcsrgeorge", "rranger13694", "rcen1900belf", "remma1923", "rwbmr44"].filter((k) => docs[k] && sources[k]);

  return (
    <div className="home-surface pb-28">
      {/* The opening: six faces from six generations, oldest first, with the title rising out of them. */}
      <header className="relative isolate overflow-hidden">
        <div className="absolute inset-x-0 top-0 -z-10 grid h-[68vh] min-h-[460px] grid-cols-3 gap-px md:h-[82vh] md:grid-cols-6" aria-hidden="true">
          {faces.map((f, i) => (
            <div key={f.src} className={`relative overflow-hidden ${[0, 2, 5].includes(i) ? "hidden md:block" : ""}`}>
              <Image src={f.src} alt="" fill priority sizes="(min-width: 768px) 17vw, 34vw" className="object-cover object-top brightness-[0.82] contrast-[1.08] grayscale sepia-[0.25]" />
            </div>
          ))}
          <div className="absolute inset-0 bg-gradient-to-b from-[#131619]/55 via-[#131619]/10 via-25% to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#131619] via-[#131619]/85 to-transparent" />
        </div>
        <div className={`${WRAP} pb-14 pt-[34vh] md:pb-20 md:pt-[40vh]`}>
          <h1 className="fam-serif max-w-[14ch] text-[3.4rem] leading-[0.98] sm:text-[5rem] lg:text-[7.25rem]">
            Three centuries of an <em className="text-accent">American</em> family
          </h1>
          <p className="mt-9 max-w-[46ch] text-xl leading-[1.45] text-[#C9D1D8] md:text-2xl">
            I went looking for where my family came from and found a lot more than I expected. Virginia planters, a pay clerk on the Panama
            Canal, Texas cotton farmers, and somebody in uniform in nearly every generation.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href={`${HOME}${chapters[0].slug}/`} className="inline-flex min-h-13 items-center gap-2 rounded-full bg-accent px-7 py-3.5 text-base font-semibold text-[#0b0d0f] transition-transform hover:scale-[1.02]">
              Start the story →
            </Link>
            <Link href="#tree" className="inline-flex min-h-13 items-center rounded-full border border-white/20 bg-[#131619]/50 px-7 py-3.5 text-base font-medium backdrop-blur transition-colors hover:border-white/50">
              Explore the tree
            </Link>
            <Link href={`${HOME}people/`} className="inline-flex min-h-13 items-center rounded-full border border-white/20 bg-[#131619]/50 px-7 py-3.5 text-base font-medium backdrop-blur transition-colors hover:border-white/50">
              Meet the people
            </Link>
          </div>
          <ul className="mt-14 grid grid-cols-2 gap-x-10 gap-y-8 border-t border-white/10 pt-8 sm:flex sm:flex-wrap sm:gap-x-14 md:mt-20">
            {figures.map((f) => (
              <li key={f.text}>
                <Link href={f.href} className="group block">
                  <span className="fam-serif block text-5xl leading-none transition-colors group-hover:text-accent md:text-6xl">{f.to}</span>
                  <span className="mt-2 block text-[13px] text-[#9AA6B0]">{f.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </header>

      <div className={WRAP}>
        {/* Ways in. One large, the rest smaller: the eye lands on one story, then finds the others. */}
        <section id="start" className="scroll-mt-24 pt-16 md:pt-24">
          <Head title={<>Things we <em>found</em></>} lead="Here are some of the more interesting stories." />
          <ul className="mt-10 grid gap-4 md:mt-14 md:grid-cols-6 md:gap-5">
            {finds.map((f, i) => (
              <li key={f.title} className={i === 0 ? "md:col-span-4 md:row-span-2" : "md:col-span-3 lg:col-span-2"}>
                <Reveal delay={(i % 3) * 0.05} className="h-full">
                  <Link href={f.href} className={`group relative isolate flex h-full flex-col justify-end overflow-hidden rounded-[28px] border border-white/[0.08] ${i === 0 ? "min-h-[440px] md:min-h-[620px]" : "min-h-[300px]"}`}>
                    {f.img && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.img} alt="" loading={i ? "lazy" : "eager"} className={`absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-1000 group-hover:scale-[1.05] ${f.pos ?? "object-top"} ${f.paper ? "opacity-55 sepia-[0.35]" : "brightness-[0.9]"}`} />
                    )}
                    <span className={`absolute inset-0 -z-10 bg-gradient-to-t from-[#0b0d0f] ${f.paper ? "via-[#0b0d0f]/80" : "via-[#0b0d0f]/55"} to-[#0b0d0f]/10`} />
                    <span className={`block ${i === 0 ? "p-7 md:p-12" : "p-6 md:p-7"}`}>
                      <span className={`fam-serif block leading-[1.04] ${i === 0 ? "max-w-[16ch] text-[2.4rem] md:text-[3.75rem]" : "text-[1.7rem]"}`}>{f.title}</span>
                      <span className={`mt-3 block leading-snug text-[#C9D1D8] ${i === 0 ? "max-w-[46ch] text-lg" : "text-[14px]"}`}>{f.text}</span>
                      <span className="mt-3 block text-[12px] tabular-nums text-[#9AA6B0]">{f.kicker}</span>
                      <span className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-fg opacity-70 transition-opacity group-hover:opacity-100">Open →</span>
                    </span>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>

        {/* The documentary, a chapter at a time, oldest first, along one line of years. */}
        <section id="story" className={`scroll-mt-24 ${GAP}`}>
          <Head title="The story" lead="Ten chapters, in order, starting in England in the 1500s and ending with me. Each takes about ten minutes to read." />
        </section>
      </div>
      <div className="mt-10 md:mt-14">
        <Carousel label="The chapters">
          {chapters.map((c, i) => {
            const img = cover(c);
            return (
              <li key={c.slug} className="w-[82vw] shrink-0 sm:w-[400px]">
                <Link href={`${HOME}${c.slug}/`} className="home-raised home-lift group flex h-full flex-col overflow-hidden rounded-[28px]">
                  <span className="relative block aspect-[4/3] overflow-hidden bg-[#171b1f]">
                    {img && <Image src={img.src} alt="" fill sizes="400px" className="object-cover object-[50%_22%] transition-transform duration-700 group-hover:scale-[1.04]" />}
                    <span className="absolute inset-0 bg-gradient-to-t from-[#15191d] via-[#15191d]/20 to-transparent" />
                    <span className="fam-serif absolute bottom-2 left-6 text-[5.5rem] italic leading-none text-accent">{i + 1}</span>
                  </span>
                  <span className="flex flex-1 flex-col p-6 pt-4 md:p-7 md:pt-4">
                    <span className="text-[13px] tabular-nums text-[#9AA6B0]">
                      {c.era} · {c.place}
                    </span>
                    <span className="fam-serif mt-1.5 block text-[1.9rem] leading-[1.06] transition-colors group-hover:text-accent">{c.title}</span>
                    <span className="mt-3 block text-[15px] leading-relaxed text-[#9AA6B0]">{c.teaser}</span>
                    <span className="mt-auto pt-5 text-sm font-medium">Read chapter {i + 1} →</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </Carousel>
      </div>

      <div className={WRAP}>
        {/* The centrepiece: everyone found so far, and how sure each link is. */}
        <section id="tree" className={`scroll-mt-24 ${GAP}`}>
          <Head title="The family tree" lead="Five generations at a time. A solid outline means we have the paperwork for that link. A dashed one means we’re still looking." more={{ href: `${HOME}people/`, label: "Browse everyone as a list" }} />
          <div className="mt-8 md:mt-12">
            <FanChart />
          </div>
        </section>

        {/* Faces and names: a first handful, and the door to all of them. */}
        <section id="people" className={`scroll-mt-24 ${GAP}`}>
          <Head title="Meet the people" lead="Everybody gets a page, even the ones we only know from a line in a census." more={{ href: `${HOME}people/`, label: `All ${ancestors.length} people` }} />
        </section>
      </div>
      <div className="mt-10 md:mt-14">
        <Carousel label="People to meet" speed={22}>
          {meet.map((n) => (
            <li key={n} className="w-[230px] shrink-0">
              <Link href={personHref(n)} className="group block">
                <Avatar n={n} className="aspect-[4/5] w-full rounded-[24px] transition-transform duration-500 group-hover:-translate-y-1" sizes="230px" text="text-6xl" />
                <span className="fam-serif mt-4 block text-[1.5rem] leading-[1.08] transition-colors group-hover:text-accent">{people[n].name}</span>
                <span className="mt-1 block text-[13px] text-[#9AA6B0]">
                  {relation(n)}
                  {years(people[n]) && <span className="tabular-nums"> · {years(people[n])}</span>}
                </span>
              </Link>
            </li>
          ))}
          <li className="w-[230px] shrink-0">
            <Link href={`${HOME}people/`} className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-3 rounded-[24px] border border-dashed border-white/20 text-center transition-colors hover:border-accent hover:text-accent">
              <span className="fam-serif text-6xl leading-none">{ancestors.length - meet.length}</span>
              <span className="text-sm font-medium">more people →</span>
            </Link>
          </li>
        </Carousel>
      </div>

      {/* Who served, war by war: a darker band, one war on stage at a time. */}
      <section id="service" className={`scroll-mt-24 border-y border-white/[0.06] bg-[#0b0d0f] py-24 md:py-32 ${GAP}`}>
        <div className={WRAP}>
          <Head title="A long history of service" lead="Pick a war and see who went. Solid dots are my direct ancestors. Faint ones are their brothers and uncles." />
          <div className="mt-10 md:mt-14">
            <ServiceRoll eras={roll} start="civil-war" />
          </div>

          {/* The newest name on the roll, in his own pictures. */}
          <div className="mt-20 border-t border-white/10 pt-14 md:mt-28 md:pt-20">
            <Reveal>
              <h3 className="fam-serif text-4xl leading-[1.05] md:text-6xl">The latest in the line</h3>
              <p className="mt-5 max-w-[52ch] text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">{ownService.intro}</p>
            </Reveal>
            <Carousel label="Photographs from the Marine Corps" speed={24} className="mt-10 md:mt-14">
              {ownService.items.map((o) => (
                <li key={o.src} className="home-raised w-[300px] shrink-0 overflow-hidden rounded-[22px] md:w-[360px]">
                  {o.video ? (
                    <video src={o.video} poster={o.src} controls muted playsInline preload="none" className="block aspect-[4/3] w-full bg-black object-cover" />
                  ) : (
                    <Image src={o.src} alt={o.title} width={o.w} height={o.h} sizes="(min-width: 1024px) 400px, (min-width: 640px) 46vw, 92vw" className="block aspect-[4/3] w-full object-cover object-[50%_28%]" />
                  )}
                  <div className="p-5">
                    {o.date && <p className="text-[13px] tabular-nums text-accent">{o.date}</p>}
                    <p className="fam-serif mt-0.5 text-xl leading-tight">{o.title}</p>
                    <p className="mt-2 text-sm leading-snug text-[#A9B4BD]">{o.caption}</p>
                  </div>
                </li>
              ))}
            </Carousel>
          </div>
        </div>
      </section>

      <div className={WRAP}>
        {/* The names a history book would know: ancestors, cousins, and one legend kept honest. */}
        {!!shelf.length && (
          <section id="notable" className={`scroll-mt-24 ${GAP}`}>
            <Head title="Notable people" lead="The relatives you can look up. A few are ancestors, most are cousins, and one is a family story that doesn’t hold up." />
            <div className="mt-8 md:mt-12">
              <NotableGrid people={shelf} />
            </div>
          </section>
        )}

        {/* The papers themselves: a few from the shelf, and the door to the library. */}
        <section id="records" className={`scroll-mt-24 ${GAP}`}>
          <Head title="Read the records" lead="The actual documents, saved here so they can’t disappear on us: census pages, service files, court papers and the family Bible." more={{ href: `${HOME}records/`, label: `All ${Object.keys(docs).length} records` }} />
          <ul className="mt-10 grid grid-cols-2 gap-4 md:mt-14 md:grid-cols-4 md:gap-5">
            {shelfDocs.map((k, i) => (
              <li key={k} className={i % 2 ? "md:translate-y-6" : ""}>
                <Link href={recordHref(k)} className="group block">
                  <span className="relative block aspect-[3/4] overflow-hidden rounded-[18px] border border-white/10 bg-[#e9e4d8] shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition-transform duration-500 group-hover:-translate-y-1.5 group-hover:rotate-[-1deg]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={docs[k].full} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
                    {docYear(k) < 9999 && <span className="fam-serif absolute left-3 top-3 rounded-full bg-[#0b0d0f]/80 px-3 py-1 text-sm tabular-nums backdrop-blur">{docYear(k)}</span>}
                  </span>
                  <span className="mt-3 block text-[14px] font-medium leading-snug transition-colors group-hover:text-accent">{shortTitle(sources[k].title)}</span>
                  <span className="mt-0.5 block text-[12px] capitalize text-[#7F8B95]">{docKind(k) === "family" ? "court and family papers" : `${docKind(k)} ${docKind(k) === "census" ? "page" : docKind(k) === "military" ? "file" : ""}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

      </div>
    </div>
  );
}
