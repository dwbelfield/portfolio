import type { Metadata } from "next";
import { familyCard, openGraph } from "@/lib/social";
import Link from "next/link";
import RecordsBrowser, { type RecordCard } from "@/components/family/RecordsBrowser";
import { Arrow } from "@/components/Doors";
import { DOC_KINDS, HOME, citedBy, docKind, docYear, docs, people, shortTitle, sources, type DocKind } from "@/content/family";

export const metadata: Metadata = {
  alternates: { canonical: `${HOME}records/` },
  title: { absolute: "The records · Belfield family history" },
  description: "Copies of the original documents we worked from: census pages, service files, court papers and the family Bible.",
  openGraph: openGraph({ title: `The records · Belfield family history`, description: "Copies of the original documents we worked from: census pages, service files, court papers and the family Bible.", path: "/side-quests/family-history/records/", image: familyCard }),
};

const items: RecordCard[] = Object.keys(docs)
  .filter((k) => sources[k])
  .map((k) => ({ k, title: shortTitle(sources[k].title), year: docYear(k), kind: docKind(k), kindLabel: DOC_KINDS[docKind(k)], thumb: docs[k].full, pages: docs[k].pages?.length ?? 1, who: citedBy(k).map((n) => people[n].name) }))
  .sort((a, b) => a.year - b.year);
const kinds = (Object.keys(DOC_KINDS) as DocKind[]).map((id) => ({ id, label: DOC_KINDS[id], count: items.filter((i) => i.kind === id).length })).filter((k) => k.count);

export default function RecordsPage() {
  return (
    <div className="home-surface">
      <div className="mx-auto w-full max-w-[1216px] px-6 pb-40 pt-32 md:px-8 md:pt-40">
        <Link href={HOME} className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
          <Arrow className="h-4 w-4 rotate-180" /> Family history
        </Link>
        <h1 className="fam-serif mt-4 text-[3.25rem] leading-[0.98] md:text-[6rem]">
          The <em className="text-accent">records</em>
        </h1>
        <p className="mt-6 max-w-[54ch] text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">
          {items.length} original documents, copied here so the evidence never depends on someone else’s link. Oldest first.
        </p>
        <div className="mt-10 md:mt-14">
          <RecordsBrowser items={items} kinds={kinds} />
        </div>
      </div>
    </div>
  );
}
