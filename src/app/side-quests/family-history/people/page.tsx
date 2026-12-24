import type { Metadata } from "next";
import { familyCard, openGraph } from "@/lib/social";
import Link from "next/link";
import PeopleBrowser, { type Card } from "@/components/family/PeopleBrowser";
import { Arrow } from "@/components/Doors";
import { HOME, LINES, ancestors, docsOf, generation, initials, line, people, portraitOf, relation, servedAs, years } from "@/content/family";

export const metadata: Metadata = {
  alternates: { canonical: `${HOME}people/` },
  title: { absolute: "The people · Belfield family history" },
  description: "Everyone we’ve found so far, one generation at a time. Each person has a short biography and the records we used.",
  openGraph: openGraph({ title: `The people · Belfield family history`, description: "Everyone we’ve found so far, one generation at a time. Each person has a short biography and the records we used.", path: "/side-quests/family-history/people/", image: familyCard }),
};

const genName = (g: number) => (g === 1 ? "Parents" : g === 2 ? "Grandparents" : g === 3 ? "Great-grandparents" : `${g - 2}× great-grandparents`);
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f“”"'’.,]/g, "");

const cards: Card[] = ancestors.map((n) => {
  const p = people[n];
  const served = servedAs(n);
  const g = generation(n);
  return {
    n,
    name: p.name,
    years: years(p),
    relation: relation(n),
    gen: g,
    genName: genName(g),
    line: line(n).label,
    color: line(n).color,
    blurb: p.blurb ?? "",
    face: portraitOf(n)?.src,
    initials: initials(p.name),
    served: served[0]?.war,
    docs: docsOf(n).length,
    grade: p.grade,
    find: fold([p.name, relation(n), years(p), p.blurb, (p.facts ?? []).map((f) => f.join(" ")).join(" "), served.map((s) => `${s.war} ${s.branch} ${s.detail}`).join(" "), (p.bio ?? []).join(" ")].join(" ")),
  };
});

export default function PeoplePage() {
  return (
    <div className="home-surface">
      <div className="mx-auto w-full max-w-[1216px] px-6 pb-40 pt-32 md:px-8 md:pt-40">
        <Link href={HOME} className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
          <Arrow className="h-4 w-4 rotate-180" /> Family history
        </Link>
        <h1 className="fam-serif mt-4 text-[3.25rem] leading-[0.98] md:text-[6rem]">
          The <em className="text-accent">people</em>
        </h1>
        <p className="mt-6 max-w-[52ch] text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">
          {cards.length} ancestors so far, a generation at a time. Each has a page: who they were, what the records say, and how they lead to today.
        </p>
        <div className="mt-10 md:mt-14">
          <PeopleBrowser cards={cards} lines={LINES.map((l) => ({ label: l.label, color: l.color }))} />
        </div>
      </div>
    </div>
  );
}
