"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { GRADES, chapters, generation, line, people, relation, service, docs, personHref, sourceHref, sources, years, type Person } from "@/content/family";

/* The fan: one person at the foot and five generations of their ancestors above, father to the left of mother.
   The whole tree is too deep to read at once, so the fan moves instead: follow any line back and that person
   takes the foot, with the next five generations opening above them. */
const DEPTH = 5;
const W = 1120;
const CX = 560;
const CY = 548;
const H = 586;
const R0 = 56;
const RING = [0, 64, 72, 88, 104, 116];
const radius = (g: number) => RING.slice(0, g + 1).reduce((a, b) => a + b, R0);
const RMAX = radius(DEPTH);

const known = (n: number) => !!people[n];
/** How many generations of ancestors are known above someone. */
const tall = new Map<number, number>();
function height(n: number): number {
  if (tall.has(n)) return tall.get(n)!;
  const v = Math.max(known(2 * n) ? 1 + height(2 * n) : 0, known(2 * n + 1) ? 1 + height(2 * n + 1) : 0);
  tall.set(n, v);
  return v;
}
/** The ends of someone's branches within the generations on show: a line with more people gets more room. */
function leaves(n: number, d: number): number {
  if (d === 0) return 1;
  return (known(2 * n) ? leaves(2 * n, d - 1) : 0) + (known(2 * n + 1) ? leaves(2 * n + 1, d - 1) : 0) || 1;
}
type Tile = { n: number; g: number; a0: number; a1: number };
function layout(root: number): Tile[] {
  const out: Tile[] = [];
  const place = (n: number, g: number, a0: number, a1: number) => {
    if (g > 0) out.push({ n, g, a0, a1 });
    if (g === DEPTH) return;
    const f = known(2 * n);
    const m = known(2 * n + 1);
    if (!f && !m) return;
    // Parents and grandparents share evenly; further back, room follows the people found, within limits.
    const w = f && m ? leaves(2 * n, DEPTH - g - 1) / (leaves(2 * n, DEPTH - g - 1) + leaves(2 * n + 1, DEPTH - g - 1)) : f ? 1 : 0;
    const share = f && m ? (g < 2 ? 0.5 : Math.min(0.75, Math.max(0.25, w))) : w;
    const cut = a0 + (a1 - a0) * share;
    if (f) place(2 * n, g + 1, a0, cut);
    if (m) place(2 * n + 1, g + 1, cut, a1);
  };
  place(root, 0, Math.PI, 2 * Math.PI);
  return out;
}

const pt = (r: number, a: number) => `${(CX + r * Math.cos(a)).toFixed(1)} ${(CY + r * Math.sin(a)).toFixed(1)}`;
function wedge({ g, a0: s, a1: e }: Tile) {
  // A hair of space on every side, so each wedge is its own tile.
  const r0 = radius(g - 1) + 2.5;
  const r1 = radius(g) - 2.5;
  const pad = Math.min(2.5 / ((r0 + r1) / 2), (e - s) / 4);
  const a0 = s + pad;
  const a1 = e - pad;
  return { d: `M${pt(r0, a0)}A${r0} ${r0} 0 0 1 ${pt(r0, a1)}L${pt(r1, a1)}A${r1} ${r1} 0 0 0 ${pt(r1, a0)}Z`, mid: (a0 + a1) / 2, r0, r1, arc: ((r0 + r1) / 2) * (a1 - a0) };
}

const OPACITY = { H: 0.92, M: 0.6, L: 0.32 } as const;

const bare = (p: Person) => p.name.replace(/\b(Sr|Jr)\.?$/, "").replace(/\s*\(.*?\)/g, "").replace(/^(Dr|Rev|Capt|Col|Maj|Sir|Gov)\.? /, "").replace(/,.*$/, "").trim().split(" ");
const first = (p: Person) => bare(p)[0];
/** A name short enough for its tile: first name over surname where there is width, initial and surname where there is not. */
function label(p: Person, wide: boolean): string[] {
  const parts = bare(p);
  // "Robert Carter III" keeps its numeral with the surname.
  const numeral = /^[IVX]+$/.test(parts[parts.length - 1]) && parts.length > 2 ? parts.pop() : "";
  const last = [parts[parts.length - 1], numeral].filter(Boolean).join(" ");
  return parts.length < 2 ? [parts[0]] : wide ? [parts[0], last] : [`${parts[0][0]}. ${last}`];
}

/** The first sentences of a research note, so a card never opens on a wall of text. */
function brief(text = "", sentences = 2) {
  return text.split(/(?<=[a-z0-9)]{3}\.)\s+(?=[A-Z])/).slice(0, sentences).join(" ");
}

export default function FanChart() {
  const [root, setRoot] = useState(1);
  const [sel, setSel] = useState(8);
  const tiles = useMemo(() => layout(root), [root]);
  const p = people[sel];
  const inChapters = chapters.filter((c) => c.people.includes(sel));
  const inService = service.flatMap((e) => e.entries.filter((x) => x.n === sel).map((x) => ({ ...x, war: e.war })));
  const reroot = (n: number) => {
    setRoot(n);
    setSel(n);
  };
  /** A first click meets the person; a second follows their line back. */
  const pick = (n: number) => (n === sel && n !== root && height(n) > 0 ? reroot(n) : setSel(n));

  // The line from the person picked down to the foot of the fan is lit, so an ancestor can be traced home.
  const trail = new Set<number>();
  for (let k = sel; k >= root && k >= 1; k = Math.floor(k / 2)) trail.add(k);
  // The way back to Derek from whoever stands at the foot.
  const crumbs: number[] = [];
  for (let k = root; k >= 1; k = Math.floor(k / 2)) crumbs.unshift(k);
  const shown = crumbs.length > 6 ? [crumbs[0], -1, ...crumbs.slice(-4)] : crumbs;
  const rootPerson = people[root] ?? { name: "Derek Wayne Belfield" };
  const rootColor = root === 1 ? "#e3a008" : line(root).color;
  const gen0 = generation(root);
  const chip = "rounded-full border border-white/10 px-3 py-1.5 text-[13px] text-[#B9C2CA] transition-colors hover:border-accent/60 hover:text-fg";

  return (
    <div>
      <style>{`@keyframes fan-in{from{opacity:0;transform:scale(.965)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.fan-in{animation:none!important}}`}</style>

      {/* Where the fan stands: the line from Derek to the person at its foot. */}
      <nav aria-label="Line back to Derek" className="mb-4 flex flex-wrap items-center gap-2 md:mb-2">
        {shown.map((n, i) =>
          n < 0 ? (
            <span key="gap" className="text-[#5b6670]">…</span>
          ) : (
            <span key={n} className="flex items-center gap-2">
              {i > 0 && <span className="text-[#5b6670]">›</span>}
              {n === root ? (
                <span className="rounded-full bg-white/[0.07] px-3 py-1.5 text-[13px] font-medium text-fg">{n === 1 ? "Derek" : people[n].name}</span>
              ) : (
                <button type="button" onClick={() => reroot(n)} className={chip}>
                  {n === 1 ? "Derek" : first(people[n])}
                </button>
              )}
            </span>
          ),
        )}
        {root !== 1 && (
          <span className="ml-auto text-[13px] text-[#7F8B95]">
            {relation(root)} · {height(root)} more generation{height(root) === 1 ? "" : "s"} found above
          </span>
        )}
      </nav>

      {/* Wide screens: the fan itself, drawn straight on the page. */}
      <svg viewBox={`0 0 ${W} ${H}`} className="hidden w-full select-none md:block" role="group" aria-label={`Family tree as a fan chart: ${rootPerson.name} and five generations of ancestors.`}>
        <defs>
          <radialGradient id="fan-glow" cx={CX} cy={CY} r={RMAX} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={rootColor} stopOpacity="0.2" />
            <stop offset="0.5" stopColor="#91c8d9" stopOpacity="0.05" />
            <stop offset="1" stopColor="#91c8d9" stopOpacity="0" />
          </radialGradient>
          <filter id="fan-lit" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>
        <path d={`M${pt(RMAX, Math.PI)}A${RMAX} ${RMAX} 0 0 1 ${pt(RMAX, 2 * Math.PI)}Z`} fill="url(#fan-glow)" />
        {/* One hairline arc a generation, numbered by how far back from Derek it is. */}
        {Array.from({ length: DEPTH }, (_, i) => i + 1).map((g) => (
          <g key={g}>
            <path d={`M${pt(radius(g), Math.PI)}A${radius(g)} ${radius(g)} 0 0 1 ${pt(radius(g), 2 * Math.PI)}`} fill="none" stroke="#fff" strokeOpacity="0.055" strokeDasharray="2 6" />
            <text x={CX + radius(g) - RING[g] / 2} y={CY + 20} textAnchor="middle" fontSize="11" fill="#5b6670" className="font-mono">
              {String(gen0 + g).padStart(2, "0")}
            </text>
          </g>
        ))}
        <g key={root} className="fan-in" style={{ animation: "fan-in .45s cubic-bezier(.2,.7,.2,1)", transformOrigin: `${CX}px ${CY}px`, transformBox: "view-box" }}>
          {tiles.map((tile) => {
            const { n, g } = tile;
            const person = people[n];
            const w = wedge(tile);
            const on = n === sel;
            const lit = trail.has(n);
            const c = person.living ? "#8792a0" : line(n).color;
            const grade = person.grade ?? "M";
            const deg = (w.mid * 180) / Math.PI;
            const rm = (w.r0 + w.r1) / 2;
            const x = +(CX + rm * Math.cos(w.mid)).toFixed(1);
            const y = +(CY + rm * Math.sin(w.mid)).toFixed(1);
            // A wide tile reads along the arc; a narrow one reads along the radius, flipped on the left half so no name is upside down.
            const along = w.arc >= 86;
            const rot = along ? deg + 90 : deg > 270 ? deg : deg + 180;
            const size = g === 1 ? 16 : g === 2 ? 15 : along ? 13.5 : g <= 4 ? 12.5 : 11.5;
            const lines = label(person, along);
            const more = g === DEPTH ? height(n) : 0;
            const bx = +(CX + (RMAX + 15) * Math.cos(w.mid)).toFixed(1);
            const by = +(CY + (RMAX + 15) * Math.sin(w.mid)).toFixed(1);
            return (
              <g key={n}>
                <g
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  aria-label={`${person.name}, ${relation(n)}`}
                  onClick={() => pick(n)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(n))}
                  className="group cursor-pointer outline-none"
                >
                  {on && <path d={w.d} fill={c} opacity="0.55" filter="url(#fan-lit)" className="pointer-events-none" />}
                  {/* A glass tile: a wash of its line’s colour inside a fine edge. The edge is solid for a proved link, lighter and dashed as proof thins. */}
                  <path
                    d={w.d}
                    fill={c}
                    fillOpacity={on ? 0.95 : lit ? 0.42 : 0.2}
                    stroke={c}
                    strokeOpacity={on ? 1 : grade === "H" ? 1 : grade === "M" ? 0.65 : 0.4}
                    strokeWidth="1.25"
                    strokeDasharray={grade === "L" && !on ? "3 3" : undefined}
                    strokeLinejoin="round"
                    className="transition-[fill-opacity] duration-200 group-hover:[fill-opacity:0.55] group-focus-visible:[fill-opacity:0.6]"
                    style={on ? { fillOpacity: 0.95 } : undefined}
                  />
                  {w.arc > size * 0.95 && (
                    <text
                      x={x}
                      y={y}
                      transform={`rotate(${rot.toFixed(1)} ${x} ${y})`}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={size}
                      fontWeight={500}
                      fill={on ? "#0b0d0f" : "#e8ecef"}
                      fillOpacity={on ? 1 : grade === "L" ? 0.6 : 0.92}
                      className="pointer-events-none select-none"
                    >
                      {lines.map((t, k) => (
                        <tspan key={k} x={x} dy={k === 0 ? (lines.length > 1 ? "-0.55em" : 0) : "1.15em"}>
                          {t}
                        </tspan>
                      ))}
                    </text>
                  )}
                </g>
                {/* The line goes on: how many more generations are known, and a way to follow them. */}
                {more > 0 && w.arc > 20 && (
                  <g role="button" tabIndex={0} aria-label={`Follow ${person.name}’s line back ${more} more generation${more === 1 ? "" : "s"}`} onClick={() => reroot(n)} onKeyDown={(e) => e.key === "Enter" && reroot(n)} className="group cursor-pointer outline-none">
                    <circle cx={bx} cy={by} r="11" fill="#101316" stroke={c} strokeOpacity="0.7" className="transition-[stroke-opacity] group-hover:[stroke-opacity:1]" />
                    <text x={bx} y={by} textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight={600} fill={c} className="pointer-events-none font-mono">
                      +{more}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          <g role="button" tabIndex={0} aria-label={rootPerson.name} onClick={() => setSel(root)} onKeyDown={(e) => e.key === "Enter" && setSel(root)} className="cursor-pointer outline-none">
            <path d={`M${pt(R0 - 3, Math.PI)}A${R0 - 3} ${R0 - 3} 0 0 1 ${pt(R0 - 3, 2 * Math.PI)}Z`} fill={rootColor} fillOpacity={sel === root ? 1 : 0.9} />
            <text x={CX} y={CY - 18} textAnchor="middle" fontSize="13.5" fontWeight={600} fill="#0b0d0f" className="pointer-events-none">
              {(root === 1 ? ["Derek"] : label(rootPerson as Person, false)).map((t, k) => (
                <tspan key={k} x={CX} dy={k === 0 ? 0 : "1.1em"}>
                  {t}
                </tspan>
              ))}
            </text>
          </g>
        </g>
      </svg>
      <div className="hidden items-center justify-between gap-4 text-[13px] text-[#7F8B95] md:flex">
        <p>Click anyone to meet them. Click them again, or a +, to follow their line further back.</p>
        {root !== 1 && (
          <span className="flex gap-2">
            <button type="button" onClick={() => reroot(Math.floor(root / 2))} className={chip}>
              ↓ One generation down
            </button>
            <button type="button" onClick={() => reroot(1)} className={chip}>
              Back to Derek
            </button>
          </span>
        )}
      </div>

      {/* Phones: the same tree as a climb. The person, their parents, their grandparents; tap to go up a generation. */}
      <div className="md:hidden">
        <button type="button" onClick={() => setSel(root)} className="block w-full rounded-[22px] p-4 text-left" style={{ background: `color-mix(in srgb, ${rootColor} 22%, #14181c)`, border: `1px solid ${rootColor}` }}>
          <span className="block text-[12px] uppercase tracking-[0.08em] text-[#B9C2CA]">{relation(root)}</span>
          <span className="fam-serif mt-1 block text-2xl leading-tight">{rootPerson.name}</span>
        </button>
        <div className="mx-auto h-4 w-px bg-white/15" />
        <div className="grid grid-cols-2 gap-2">
          {[2 * root, 2 * root + 1].map((n, i) =>
            known(n) ? (
              <button key={n} type="button" onClick={() => reroot(n)} className="min-h-[76px] rounded-2xl p-3 text-left" style={{ background: `color-mix(in srgb, ${line(n).color} 16%, #14181c)`, border: `1px solid color-mix(in srgb, ${line(n).color} 70%, transparent)` }}>
                <span className="block text-[11px] uppercase tracking-[0.08em] text-[#9AA6B0]">{i ? "Mother" : "Father"} ↑</span>
                <span className="mt-1 block text-[15px] font-medium leading-snug">{people[n].name}</span>
              </button>
            ) : (
              <span key={n} className="flex min-h-[76px] items-center rounded-2xl border border-dashed border-white/10 p-3 text-[13px] text-[#7F8B95]">
                {i ? "Mother" : "Father"} not yet found
              </span>
            ),
          )}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[2 * root, 2 * root + 1].map((par) => (
            <div key={par} className="flex flex-col gap-2">
              {[2 * par, 2 * par + 1].filter(known).map((n) => (
                <button key={n} type="button" onClick={() => reroot(n)} className="min-h-11 rounded-xl border border-white/10 px-3 py-2 text-left text-[13px] leading-snug text-[#B9C2CA]">
                  {people[n].name} ↑
                </button>
              ))}
            </div>
          ))}
        </div>
        {root !== 1 && (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => reroot(Math.floor(root / 2))} className={`${chip} min-h-11`}>
              ↓ {Math.floor(root / 2) === 1 ? "Derek" : first(people[Math.floor(root / 2)])}
            </button>
            <button type="button" onClick={() => reroot(1)} className={`${chip} min-h-11`}>
              Back to Derek
            </button>
          </div>
        )}
      </div>

      {/* The person picked: who they are to Derek, how sure the link is, and where their story is told. */}
      <div className="home-raised mt-8 grid gap-x-10 gap-y-6 rounded-[28px] p-6 md:mt-10 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)_minmax(0,0.9fr)] md:p-9" aria-live="polite">
        <div>
          <h3 className="fam-serif text-[1.75rem] leading-[1.1] md:text-[2rem]">{p.name}</h3>
          <p className="mt-2 text-[14px] text-[#9AA6B0]">{relation(sel)}</p>
          {!p.living && years(p) && <p className="mt-2 text-sm tabular-nums text-[#9AA6B0]">{years(p)}</p>}
          {!p.living && p.grade && (
            <p className="mt-4 flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: line(sel).color, opacity: OPACITY[p.grade] }} />
              <span className="font-medium">{GRADES[p.grade]}</span>
            </p>
          )}
        </div>
        <div>
          {p.living ? (
            <p className="text-[15px] leading-relaxed text-[#9AA6B0]">Living relatives appear by name only.</p>
          ) : (
            <>
              {inService.map((x) => (
                <p key={x.war} className="mb-4 border-l-2 border-accent pl-3 text-sm leading-relaxed">
                  <span className="font-medium">{x.branch}</span>
                  <span className="text-[#9AA6B0]"> · {x.war} · {x.dates}</span>
                </p>
              ))}
              {/* A short life in a sentence or two. The reasoning behind the link is kept, but folded away. */}
              <p className="fam-serif text-[1.35rem] leading-[1.35] text-[#E6EAED] md:text-2xl">{p.blurb ?? brief(p.note)}</p>
              {!!p.facts?.length && (
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  {p.facts.map(([k, v]) => (
                    <div key={k} className="border-t border-white/10 pt-2">
                      <dt className="text-[12px] uppercase tracking-[0.06em] text-[#7F8B95]">{k}</dt>
                      <dd className="mt-0.5 text-sm font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {sel !== root && height(sel) > 0 && (
                <button type="button" onClick={() => reroot(sel)} className="mr-3 mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-5 text-sm font-semibold text-fg transition-colors hover:border-accent/70">
                  Follow {first(p)}’s line back
                </button>
              )}
              {sel > 1 && (
                <Link href={personHref(sel)} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-[#0b0d0f] transition-transform hover:scale-[1.02]">
                  Read {p.name.split(" ")[0]}’s story →
                </Link>
              )}
            </>
          )}
        </div>
        <div className="text-sm">
          {!!inChapters.length && (
            <ul className="flex flex-col gap-2">
              {inChapters.map((c) => (
                <li key={c.slug}>
                  <Link href={`/side-quests/family-history/${c.slug}/`} className="font-medium text-fg transition-colors hover:text-accent">
                    {c.title} →
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!p.living && !!p.sources?.length && (
            <ul className={`flex flex-col gap-1.5 text-[13px] leading-snug ${inChapters.length ? "mt-4 border-t border-white/10 pt-4" : ""}`}>
              {p.sources.filter((k) => sources[k]).slice(0, 3).map((k) => (
                <li key={k}>
                  <a href={sourceHref(k)} target={docs[k] ? undefined : "_blank"} rel="noreferrer" className="text-[#9AA6B0] underline decoration-white/20 underline-offset-4 transition-colors hover:text-fg">
                    {sources[k].title}
                  </a>
                  {docs[k] && <span className="ml-2 whitespace-nowrap text-[11px] uppercase tracking-[0.12em] text-accent">Copy here</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
