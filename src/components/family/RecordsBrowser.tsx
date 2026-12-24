"use client";

import { useState } from "react";
import Link from "next/link";

export type RecordCard = { k: string; title: string; year: number; kind: string; kindLabel: string; thumb: string; pages: number; who: string[] };

export default function RecordsBrowser({ items, kinds }: { items: RecordCard[]; kinds: { id: string; label: string; count: number }[] }) {
  const [kind, setKind] = useState("");
  const shown = items.filter((i) => !kind || i.kind === kind);
  const chip = (on: boolean) => `min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${on ? "border-transparent bg-fg text-[#0b0d0f]" : "border-white/10 text-[#C9D1D8] hover:border-white/25 hover:text-fg"}`;
  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button type="button" onClick={() => setKind("")} className={chip(!kind)}>
          Everything <span className="ml-1 tabular-nums opacity-60">{items.length}</span>
        </button>
        {kinds.map((k) => (
          <button key={k.id} type="button" onClick={() => setKind(kind === k.id ? "" : k.id)} className={chip(kind === k.id)}>
            {k.label} <span className="ml-1 tabular-nums opacity-60">{k.count}</span>
          </button>
        ))}
      </div>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => (
          <li key={r.k}>
            <Link href={`/side-quests/family-history/records/${r.k}/`} className="home-raised home-lift group flex h-full flex-col overflow-hidden rounded-[22px]">
              <span className="relative block aspect-[4/3] overflow-hidden bg-[#e9e4d8]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.thumb} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.05]" />
                {r.year < 9999 && <span className="fam-serif absolute left-3 top-3 rounded-full bg-[#0b0d0f]/80 px-3 py-1 text-sm tabular-nums text-fg backdrop-blur">{r.year}</span>}
                {r.pages > 1 && <span className="absolute right-3 top-3 rounded-full bg-[#0b0d0f]/80 px-3 py-1 text-[12px] tabular-nums text-[#C9D1D8] backdrop-blur">{r.pages} pages</span>}
              </span>
              <span className="flex flex-1 flex-col p-5">
                <span className="text-[11px] uppercase tracking-[0.12em] text-accent">{r.kindLabel}</span>
                <span className="mt-1.5 text-[15px] font-medium leading-snug">{r.title}</span>
                {!!r.who.length && <span className="mt-auto pt-3 text-[13px] leading-snug text-[#9AA6B0]">{r.who.slice(0, 3).join(", ")}{r.who.length > 3 ? ` and ${r.who.length - 3} more` : ""}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
