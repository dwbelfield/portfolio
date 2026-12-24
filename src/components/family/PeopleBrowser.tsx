"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

/** One ancestor, slimmed down for the directory. */
export type Card = { n: number; name: string; years: string; relation: string; gen: number; genName: string; line: string; color: string; blurb: string; face?: string; initials: string; served?: string; docs: number; grade?: string; find: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f“”"'’.,]/g, "");

export default function PeopleBrowser({ cards, lines }: { cards: Card[]; lines: { label: string; color: string }[] }) {
  const [q, setQ] = useState("");
  const [line, setLine] = useState("");
  const [only, setOnly] = useState<"" | "served" | "docs" | "faces">("");

  const shown = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return cards.filter((c) => (!line || c.line === line) && (!only || (only === "served" ? !!c.served : only === "docs" ? c.docs > 0 : !!c.face)) && words.every((w) => c.find.includes(w)));
  }, [cards, q, line, only]);
  const groups = useMemo(() => {
    const m = new Map<number, Card[]>();
    for (const c of shown) m.set(c.gen, [...(m.get(c.gen) ?? []), c]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [shown]);

  const chip = (on: boolean) => `min-h-10 rounded-full border px-4 text-sm font-medium transition-colors ${on ? "border-transparent bg-fg text-[#0b0d0f]" : "border-white/10 text-[#C9D1D8] hover:border-white/25 hover:text-fg"}`;

  return (
    <div>
      <div className="sticky top-20 z-30 -mx-3 rounded-[26px] border border-white/[0.08] bg-[#101316]/90 p-3 backdrop-blur-xl md:top-24">
        <label className="flex items-center gap-3 rounded-2xl bg-white/[0.05] px-4">
          <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-[#9AA6B0]" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" strokeLinecap="round" />
          </svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, place or war" aria-label="Search the people" className="min-h-12 w-full bg-transparent text-base text-fg outline-none placeholder:text-[#6f7b85]" />
          <span className="shrink-0 text-[13px] tabular-nums text-[#7F8B95]">
            {shown.length} of {cards.length}
          </span>
        </label>
        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button type="button" onClick={() => setLine("")} className={chip(!line)}>
            Every line
          </button>
          {lines.map((l) => (
            <button key={l.label} type="button" onClick={() => setLine(line === l.label ? "" : l.label)} className={`${chip(line === l.label)} flex shrink-0 items-center gap-2 whitespace-nowrap`}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
              {l.label}
            </button>
          ))}
          <span className="mx-1 w-px shrink-0 self-stretch bg-white/10" aria-hidden="true" />
          {(
            [
              ["served", "In uniform"],
              ["docs", "With records to read"],
              ["faces", "With a photograph"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setOnly(only === k ? "" : k)} className={`${chip(only === k)} shrink-0 whitespace-nowrap`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {groups.length ? (
        groups.map(([gen, list]) => (
          <section key={gen} className="mt-14 md:mt-20">
            <div className="flex items-baseline gap-4">
              <span className="fam-serif text-5xl italic leading-none text-accent md:text-6xl">{gen}</span>
              <h2 className="fam-serif text-3xl leading-none md:text-4xl">{list[0].genName}</h2>
              <span className="text-sm tabular-nums text-[#7F8B95]">{list.length}</span>
            </div>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((c) => (
                <li key={c.n}>
                  <Link href={`/side-quests/family-history/people/${c.n}/`} className="home-raised home-lift group flex h-full gap-4 rounded-[22px] p-4 transition-colors">
                    <span className={`relative block shrink-0 overflow-hidden ${c.face ? "h-24 w-[4.5rem] rounded-2xl" : "h-14 w-14 rounded-full"}`} style={{ background: `linear-gradient(150deg, ${c.color}38, ${c.color}0d 70%)`, boxShadow: `inset 0 0 0 1px ${c.color}40` }}>
                      {c.face ? (
                        <Image src={c.face} alt="" fill sizes="72px" className="object-cover object-top" />
                      ) : (
                        <span className="fam-serif absolute inset-0 flex items-center justify-center text-lg italic" style={{ color: c.color }} aria-hidden="true">
                          {c.initials}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="fam-serif block text-[1.35rem] leading-[1.1] transition-colors group-hover:text-accent">{c.name}</span>
                      <span className="mt-1 block text-[13px] text-[#9AA6B0]">
                        {c.relation}
                        {c.years && <span className="tabular-nums"> · {c.years}</span>}
                      </span>
                      {c.blurb && <span className="mt-2 line-clamp-2 block text-[13px] leading-snug text-[#A9B4BD]">{c.blurb}</span>}
                      {(c.served || c.docs > 0) && (
                        <span className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-medium">
                          {c.served && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-accent">{c.served}</span>}
                          {c.docs > 0 && (
                            <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[#C9D1D8]">
                              {c.docs} record{c.docs > 1 ? "s" : ""}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="mt-16 text-lg text-[#9AA6B0]">Nobody matches that yet. Try a surname, a county or a war.</p>
      )}
    </div>
  );
}
