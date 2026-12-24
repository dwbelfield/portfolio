"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export type NotableCard = { name: string; years: string; kind: "ancestor" | "cousin" | "legend"; known: string; how: string; soft?: string; img?: { src: string; alt: string; credit: string }; href?: string };

const KIND = { ancestor: ["Direct ancestor", "text-accent"], cousin: ["Cousin", "text-[#91c8d9]"], legend: ["Family legend", "text-[#9AA6B0]"] } as const;
const TABS = [
  ["", "Everyone"],
  ["ancestor", "Direct ancestors"],
  ["cousin", "Cousins"],
  ["legend", "Legends"],
] as const;

/** The names a history book would know. Six at a time, so the section is a shelf and not a wall. */
export default function NotableGrid({ people }: { people: NotableCard[] }) {
  const [kind, setKind] = useState<string>("");
  const [all, setAll] = useState(false);
  const list = people.filter((p) => !kind || p.kind === kind);
  const shown = all ? list : list.slice(0, 6);
  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(([k, label]) => {
          const n = people.filter((p) => !k || p.kind === k).length;
          if (!n) return null;
          return (
            <button
              key={k}
              type="button"
              onClick={() => (setKind(k), setAll(false))}
              className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${kind === k ? "border-transparent bg-fg text-[#0b0d0f]" : "border-white/10 text-[#C9D1D8] hover:border-white/25 hover:text-fg"}`}
            >
              {label} <span className="ml-1 tabular-nums opacity-60">{n}</span>
            </button>
          );
        })}
      </div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-3">
        {shown.map((p) => {
          const body = (
            <>
              <span className="relative block aspect-[5/4] overflow-hidden bg-[#171b1f]">
                {p.img ? (
                  <Image src={p.img.src} alt={p.img.alt} fill sizes="(min-width: 1024px) 380px, (min-width: 640px) 46vw, 92vw" className="object-cover object-[50%_18%] transition-transform duration-700 group-hover:scale-[1.04]" />
                ) : (
                  <span className="fam-serif absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgba(227,160,8,0.16),transparent_60%)] text-[5.5rem] italic leading-none text-white/[0.14]" aria-hidden="true">
                    {p.name.replace(/^(Dr|Capt|Maj|Col|Gov|Rev|Commodore)\.? /, "")[0]}
                  </span>
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-[#15191d] via-transparent to-transparent" />
                <span className={`absolute bottom-3 left-5 text-[12px] font-medium ${KIND[p.kind][1]}`}>{KIND[p.kind][0]}</span>
              </span>
              <span className="flex flex-1 flex-col p-5 pt-3 md:p-6 md:pt-3">
                <span className="fam-serif block text-[1.6rem] leading-[1.08] transition-colors group-hover:text-accent">{p.name}</span>
                <span className="mt-1 block text-[13px] tabular-nums text-[#7F8B95]">{p.years}</span>
                <span className="mt-3 block text-[15px] leading-snug text-[#C9D1D8]">{p.known}</span>
                <span className="mt-auto block pt-4">
                  <span className="block border-t border-white/10 pt-3 text-[13px] leading-snug text-[#9AA6B0]">
                    {p.how}
                    {p.soft && <span className="text-[#7F8B95]"> · {p.soft}</span>}
                  </span>
                </span>
              </span>
            </>
          );
          const cls = `home-raised group flex h-full flex-col overflow-hidden rounded-[26px] ${p.kind === "legend" ? "border-dashed" : ""} ${p.href ? "home-lift" : ""}`;
          return <li key={p.name}>{p.href ? <Link href={p.href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
        })}
      </ul>
      {list.length > 6 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-5 text-sm font-medium transition-colors hover:border-accent/60">
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </div>
  );
}
