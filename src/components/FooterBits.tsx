"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** The time where Derek is, kept current. Blank until the page is live, so the server and the browser agree. */
export function LocalTime({ place, zone }: { place: string; zone: string }) {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }));
    // The first reading waits a tick, so the state is set from a callback and not in the effect itself.
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [zone]);
  return (
    <span>
      {place}
      {time && (
        <>
          {" "}
          · <time>{time}</time>
        </>
      )}
    </span>
  );
}

/** A round button that takes the reader back to the top of the page. */
export function ToTop() {
  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1b2025] text-fg transition-colors hover:bg-[#262d34]"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    </button>
  );
}

/** Shows its children everywhere except under one path: the page there already ends with its own version. */
export function ExceptOn({ path, children }: { path: string; children: React.ReactNode }) {
  const here = usePathname();
  return here?.startsWith(path) ? null : <>{children}</>;
}
