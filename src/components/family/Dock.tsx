"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

/** One thing a visitor can jump to: a person, a chapter, a record or a notable name. */
export type Hit = { t: string; s: string; href: string; kind: "Person" | "Chapter" | "Record" | "Notable" | "Service" };

const HOME = "/side-quests/family-history/";
const LINKS = [
  { label: "Story", href: `${HOME}#story`, id: "story" },
  { label: "Tree", href: `${HOME}#tree`, id: "tree" },
  { label: "People", href: `${HOME}people/`, id: "people" },
  { label: "In uniform", href: `${HOME}#service`, id: "service" },
  { label: "Notable", href: `${HOME}#notable`, id: "notable" },
  { label: "Records", href: `${HOME}records/`, id: "records" },
];
const TONE: Record<Hit["kind"], string> = { Person: "text-accent", Chapter: "text-[#91c8d9]", Record: "text-[#d9925e]", Notable: "text-[#a9b98a]", Service: "text-[#C9D1D8]" };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f“”"'’.,]/g, "");

/**
 * The family history's own way around: a dock at the foot of every page, with search one key away.
 * It sits at the bottom so it never fights the site's header.
 */
export default function Dock({ index, random }: { index: Hit[]; random: string[] }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [here, setHere] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const onHome = path === HOME || path === HOME.slice(0, -1);

  // Which section of the front page is on screen.
  useEffect(() => {
    if (!onHome) return;
    const els = ["story", "tree", "service", "notable"].map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) setHere(e.target.id);
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [onHome]);

  // "/" or Ctrl+K opens search from anywhere; Escape closes it.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? "");
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        setQ("");
        setAt(0);
        setOpen(true);
      } else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);
  const show = () => {
    setQ("");
    setAt(0);
    setOpen(true);
  };

  const hits = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return index
      .map((h) => {
        const name = fold(h.t);
        const all = `${name} ${fold(h.s)}`;
        if (!words.every((w) => all.includes(w))) return null;
        // A match in the name beats a match in the small print; a match at the start beats one in the middle.
        const score = words.reduce((a, w) => a + (name.startsWith(w) ? 3 : name.includes(w) ? 2 : 0), 0) + (h.kind === "Person" ? 0.5 : 0);
        return { h, score };
      })
      .filter((x): x is { h: Hit; score: number } => !!x)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.h);
  }, [q, index]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const active = (id: string) => (id === "people" ? path.includes("/people") : id === "records" ? path.includes("/records") : onHome && here === id);

  return (
    <>
      <nav aria-label="Family history" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full border border-white/10 bg-[#101316]/85 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <ul className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {LINKS.map((l) => (
              <li key={l.id}>
                <Link
                  href={l.href}
                  aria-current={active(l.id) ? "true" : undefined}
                  className={`flex min-h-10 items-center whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors md:px-4 md:text-sm ${active(l.id) ? "bg-accent text-[#0b0d0f]" : "text-[#C9D1D8] hover:bg-white/[0.07] hover:text-fg"}`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/10" aria-hidden="true" />
          <button
            type="button"
            onClick={show}
            className="flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-white/[0.07] px-3.5 text-[13px] font-medium text-fg transition-colors hover:bg-white/[0.12] md:text-sm"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5L14 14" strokeLinecap="round" />
            </svg>
            <span className="hidden sm:inline">Find anyone</span>
            <kbd className="hidden rounded border border-white/15 px-1.5 font-mono text-[11px] text-[#9AA6B0] md:inline">/</kbd>
          </button>
        </div>
      </nav>

      {open && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-[#07090a]/75 px-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Search the family history" className="w-full max-w-[640px] overflow-hidden rounded-[24px] border border-white/10 bg-[#14181b] shadow-[0_30px_80px_rgba(0,0,0,0.6)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-5">
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-[#9AA6B0]" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5L14 14" strokeLinecap="round" />
              </svg>
              <input
                ref={input}
                value={q}
                onChange={(e) => (setQ(e.target.value), setAt(0))}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setAt((a) => Math.min(a + 1, hits.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setAt((a) => Math.max(a - 1, 0));
                  }
                  else if (e.key === "Enter" && hits[at]) go(hits[at].href);
                }}
                placeholder="A name, a place, a war, a record…"
                aria-label="Search"
                className="min-h-14 w-full bg-transparent text-lg text-fg outline-none placeholder:text-[#6f7b85]"
              />
              <button type="button" onClick={() => setOpen(false)} className="min-h-11 shrink-0 px-1 text-[13px] text-[#9AA6B0] hover:text-fg">
                Close
              </button>
            </div>
            {hits.length ? (
              <ul className="max-h-[52vh] overflow-y-auto p-2">
                {hits.map((h, i) => (
                  <li key={h.href + h.t}>
                    <button
                      type="button"
                      onMouseEnter={() => setAt(i)}
                      onClick={() => go(h.href)}
                      className={`flex w-full items-baseline gap-4 rounded-2xl px-4 py-3 text-left transition-colors ${i === at ? "bg-white/[0.07]" : ""}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="fam-serif block truncate text-xl leading-tight">{h.t}</span>
                        <span className="mt-0.5 block truncate text-[13px] text-[#9AA6B0]">{h.s}</span>
                      </span>
                      <span className={`shrink-0 text-[11px] uppercase tracking-[0.12em] ${TONE[h.kind]}`}>{h.kind}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-5">
                {q ? (
                  <p className="text-[15px] text-[#9AA6B0]">Nothing by that name yet.</p>
                ) : (
                  <>
                    <p className="text-[13px] text-[#7F8B95]">Try</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {["Carter", "Texas Ranger", "Panama", "1812", "Bible", "wounded", "Lavaca"].map((w) => (
                        <li key={w}>
                          <button type="button" onClick={() => setQ(w)} className="min-h-10 rounded-full border border-white/10 px-4 text-sm text-[#C9D1D8] transition-colors hover:border-accent/60 hover:text-fg">
                            {w}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {!!random.length && (
                  <button type="button" onClick={() => go(random[Math.floor(Math.random() * random.length)])} className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline">
                    Surprise me with an ancestor →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
