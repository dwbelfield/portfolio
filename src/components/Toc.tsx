"use client";

import { useEffect, useState } from "react";

export type TocGroup = { label: string; items: { id: string; text: string; n?: string }[] };

/**
 * The contents of a long page, beside it on a wide screen: grouped links that
 * stay in view as you read, with the part you are in filled in. On a phone
 * there is no room beside the text, so it is left out.
 */
export default function Toc({ groups }: { groups: TocGroup[] }) {
  const ids = groups.flatMap((g) => g.items.map((i) => i.id));
  const [active, setActive] = useState(ids[0]);
  const key = ids.join("|");

  useEffect(() => {
    const targets = key
      .split("|")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);
    if (!targets.length) return;
    // A part is "current" once its heading has passed the top third of the window.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-18% 0px -72% 0px" },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [key]);

  return (
    <nav aria-label="On this page" className="sticky top-28 hidden max-h-[calc(100vh-9rem)] self-start overflow-y-auto border-t border-white/10 pt-5 lg:block">
      {groups.map((g) => (
        <div key={g.label} className="mb-6 last:mb-0">
          <p className="px-3 pb-2 text-[12px] uppercase tracking-[0.08em] text-[#7F8B95]">{g.label}</p>
          <ul>
            {g.items.map((i) => {
              const on = i.id === active;
              return (
                <li key={i.id}>
                  <a
                    href={`#${i.id}`}
                    aria-current={on ? "location" : undefined}
                    className={`flex gap-3 rounded-lg px-3 py-2 text-[14px] leading-snug transition-colors ${on ? "bg-[#1f252a] font-medium text-fg" : "text-[#9AA6B0] hover:text-fg"}`}
                  >
                    {i.n && <span className="tabular-nums text-[#7F8B95]">{i.n}</span>}
                    {i.text}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
