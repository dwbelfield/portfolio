import { Fraunces } from "next/font/google";
import Dock, { type Hit } from "@/components/family/Dock";
import { GENERATIONS, HOME, ancestors, chapters, docs, generation, line, notables, people, personHref, recordHref, relation, servedAs, service, shortTitle, sources, years } from "@/content/family";

// The family history has a voice of its own: a serif for its titles, over the site's own surface, cards and colours.
const serif = Fraunces({ variable: "--font-family-serif", subsets: ["latin"], style: ["normal", "italic"] });

/* Everything a visitor might look for, kept small: a title, one line of small print to match against, and where it leads. */
const index: Hit[] = [
  ...ancestors.map((n): Hit => {
    const p = people[n];
    const war = servedAs(n).map((s) => `${s.war} ${s.branch}`).join(" ");
    return { t: p.name, s: [relation(n), years(p), `${line(n).label} line`, (p.facts ?? []).map((f) => f[1]).join(" "), war, GENERATIONS[generation(n)], p.blurb].filter(Boolean).join(" · "), href: personHref(n), kind: "Person" };
  }),
  ...chapters.map((c, i): Hit => ({ t: c.title, s: `Chapter ${i + 1} · ${c.era} · ${c.place} · ${c.teaser}`, href: `${HOME}${c.slug}/`, kind: "Chapter" })),
  ...notables.map((p): Hit => ({ t: p.name, s: `${p.kind === "ancestor" ? "Direct ancestor" : p.kind === "cousin" ? "Cousin" : "Family legend"} · ${p.years} · ${p.known}`, href: p.n && people[p.n] ? personHref(p.n) : `${HOME}#notable`, kind: "Notable" })),
  ...service.flatMap((e) => e.entries.filter((x) => !x.n && x.name).map((x): Hit => ({ t: x.name!, s: `${x.relation ?? ""} · ${e.war} · ${x.branch} · ${x.detail}`, href: `${HOME}#service`, kind: "Service" }))),
  ...Object.keys(docs)
    .filter((k) => sources[k])
    .map((k): Hit => ({ t: shortTitle(sources[k].title), s: `A copy of the original · ${sources[k].title}`, href: recordHref(k), kind: "Record" })),
];

export default function FamilyHistoryLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={serif.variable}>
      {children}
      <Dock index={index} random={ancestors.filter((n) => people[n].bio?.length).map(personHref)} />
    </div>
  );
}
