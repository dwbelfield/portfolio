"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export type RollEntry = { key: string; name: string; branch: string; relation: string; dates: string; detail: string; grade: string; gradeLabel: string; collateral: boolean; face?: string; href?: string };
export type RollEra = { id: string; war: string; years: string; year: string; note?: string; entries: RollEntry[] };

const DOT: Record<string, string> = { H: "bg-accent", M: "bg-accent/60", L: "bg-accent/30" };

/** Who served, one war at a time: pick a war along the line of years, and its people step forward. */
export default function ServiceRoll({ eras, start }: { eras: RollEra[]; start: string }) {
  const [id, setId] = useState(start);
  const era = eras.find((e) => e.id === id) ?? eras[0];
  return (
    <div>
      <div role="tablist" aria-label="Wars" className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 md:gap-3 lg:grid-cols-6">
        {eras.map((e) => {
          const on = e.id === era.id;
          const n = e.entries.length;
          return (
            <button
              key={e.id}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => setId(e.id)}
              className={`group relative flex h-full min-h-[8.25rem] flex-col rounded-[20px] border p-4 text-left transition-colors ${on ? "border-accent/60 bg-accent/[0.08]" : "border-white/[0.08] hover:border-white/20"}`}
            >
              <span className={`fam-serif block text-[2rem] leading-none tabular-nums ${on ? "text-accent" : n ? "text-fg" : "text-[#5b6670]"}`}>{e.year}</span>
              <span className={`mt-2 block text-[13px] font-medium leading-tight ${n ? "" : "text-[#7F8B95]"}`}>{e.war}</span>
              <span className="mt-auto flex flex-wrap gap-[3px] pt-3" aria-hidden="true">
                {n ? e.entries.map((x) => <span key={x.key} className={`h-1.5 w-1.5 rounded-full ${x.collateral ? "bg-white/25" : "bg-accent"}`} />) : <span className="h-1.5 w-4 rounded-full bg-white/10" />}
              </span>
              <span className="sr-only">{n} served</span>
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid gap-x-12 gap-y-6 md:mt-12 lg:grid-cols-[300px_minmax(0,1fr)]" role="tabpanel">
        <div>
          <p className="fam-serif text-[4.5rem] leading-[0.9] tabular-nums text-accent md:text-[6.5rem]">{era.entries.length || "0"}</p>
          <p className="mt-3 text-lg font-medium">
            {/^(The|After|Colonial|Republic)/.test(era.war) ? (era.war.startsWith("The") ? `served in ${era.war.replace(/^The /, "the ")}` : era.war.startsWith("After") ? "have served since 2001" : `served: ${era.war}`) : `served in the ${era.war}`}
          </p>
          <p className="mt-1 text-sm tabular-nums text-[#7F8B95]">{era.years}</p>
          {era.note && <p className="mt-5 max-w-[36ch] text-[15px] leading-relaxed text-[#9AA6B0]">{era.note}</p>}
        </div>
        {era.entries.length ? (
          <ul className="grid gap-4 self-start sm:grid-cols-2">
            {era.entries.map((e) => {
              const body = (
                <>
                  {e.face && (
                    <span className="relative block h-28 w-[5.5rem] shrink-0 overflow-hidden rounded-xl bg-[#171b1f]">
                      <Image src={e.face} alt="" fill sizes="88px" className="object-cover object-top" />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="fam-serif block text-[1.4rem] leading-tight transition-colors group-hover:text-accent">{e.name}</span>
                    <span className="mt-1 block text-[13px] font-medium text-accent">{e.branch}</span>
                    <span className="block text-[13px] text-[#9AA6B0]">
                      {e.relation}
                      {e.collateral ? ", not a direct ancestor" : ""} · <span className="tabular-nums">{e.dates}</span>
                    </span>
                    <span className="mt-2 block text-sm leading-snug text-[#A9B4BD]">{e.detail}</span>
                    <span className="mt-2.5 flex items-center gap-2 text-[12px] text-[#7F8B95]">
                      <span className={`h-2 w-2 rounded-full ${DOT[e.grade]}`} />
                      {e.gradeLabel}
                      {e.href && <span className="ml-auto font-medium text-fg opacity-0 transition-opacity group-hover:opacity-100">Their story →</span>}
                    </span>
                  </span>
                </>
              );
              const cls = `group flex h-full gap-4 rounded-[22px] p-5 ${e.collateral ? "border border-dashed border-white/[0.14]" : "home-raised"} ${e.href ? "home-lift" : ""}`;
              return <li key={e.key}>{e.href ? <Link href={e.href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
            })}
          </ul>
        ) : (
          <p className="self-center text-[15px] text-[#7F8B95]">Nobody found yet. If someone served, the record is still out there.</p>
        )}
      </div>
    </div>
  );
}
