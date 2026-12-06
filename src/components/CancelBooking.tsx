"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Arrow } from "@/components/Doors";

/**
 * The page behind the cancel link in an invitation (/book/cancel/?token=…). Opening it only looks the booking up;
 * nothing is cancelled until the button is pressed, so a mail scanner that follows links can't cancel a meeting.
 */
type About = { label: string; start: string; end: string };
type View =
  | { state: "loading" }
  | { state: "confirmed" | "cancelled" | "expired"; about: About; justNow?: boolean }
  | { state: "invalid" }
  | { state: "off" };

const WHITE =
  "inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[#F5F6F7] px-6 font-medium text-[#111315] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60";
const OUTLINE = "inline-flex min-h-12 items-center rounded-full border border-white/15 px-6 font-medium text-fg transition-colors hover:border-white/40";
const H1 = "home-display mt-4 text-[2.25rem] font-medium leading-[1.1] outline-none md:text-5xl";
const BODY = "mt-5 max-w-[52ch] text-lg leading-[1.5] text-[#9AA6B0]";

function when(about: About) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const start = new Date(about.start);
  const day = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(start);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(start);
  return { text: `${day} at ${time}`, zone };
}

async function ask(method: "GET" | "POST", token: string): Promise<View> {
  try {
    const res = await fetch(`/api/book/cancel?token=${encodeURIComponent(token)}`, { method, headers: { accept: "application/json" } });
    const data = await res.json().catch(() => null);
    const about = data && typeof data.start === "string" ? { label: String(data.label ?? "Call"), start: data.start, end: String(data.end ?? data.start) } : null;
    if (res.ok && about && (data.status === "confirmed" || data.status === "cancelled")) return { state: data.status, about, justNow: method === "POST" };
    if (res.status === 410 && about) return { state: "expired", about };
    if (res.status === 404 && data?.error === "invalid") return { state: "invalid" };
    return { state: "off" };
  } catch {
    return { state: "off" };
  }
}

export default function CancelBooking({ email }: { email: string }) {
  const [view, setView] = useState<View>({ state: "loading" });
  const [working, setWorking] = useState(false);
  const token = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let current = true;
    token.current = new URLSearchParams(window.location.search).get("token") ?? "";
    (token.current ? ask("GET", token.current) : Promise.resolve<View>({ state: "invalid" })).then((next) => {
      if (current) setView(next);
    });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (view.state !== "loading") heading.current?.focus();
  }, [view.state]);

  async function cancel() {
    setWorking(true);
    setView(await ask("POST", token.current));
    setWorking(false);
  }

  const again = (
    <Link href="/book/" className={OUTLINE}>
      Pick another time
    </Link>
  );
  const write = (
    <a href={`mailto:${email}`} className="text-[#C9D1D8] underline decoration-white/25 underline-offset-4 hover:decoration-white/70">
      {email}
    </a>
  );

  if (view.state === "loading") {
    return (
      <p className={BODY} role="status">
        Looking up your booking…
      </p>
    );
  }
  if (view.state === "invalid") {
    return (
      <>
        <h1 ref={heading} tabIndex={-1} className={H1}>
          That link doesn&rsquo;t match a booking.
        </h1>
        <p className={BODY}>Use the link in the invitation Google sent you, or write to me at {write} and I&rsquo;ll take it off the calendar.</p>
        <div className="mt-8">{again}</div>
      </>
    );
  }
  if (view.state === "off") {
    return (
      <>
        <h1 ref={heading} tabIndex={-1} className={H1}>
          I couldn&rsquo;t reach my calendar.
        </h1>
        <p className={BODY}>Nothing was changed. Try again in a minute, or write to me at {write} and I&rsquo;ll cancel it for you.</p>
      </>
    );
  }

  const { text, zone } = when(view.about);
  const what = view.about.label.toLowerCase();
  if (view.state === "cancelled") {
    return (
      <div role="status">
        <h1 ref={heading} tabIndex={-1} className={H1}>
          {view.justNow ? "Cancelled." : "This one is already cancelled."}
        </h1>
        <p className={BODY}>
          The {what} on {text} is off my calendar{view.justNow ? ", and Google will email you the cancellation" : ""}.
        </p>
        <div className="mt-8">{again}</div>
      </div>
    );
  }
  if (view.state === "expired") {
    return (
      <>
        <h1 ref={heading} tabIndex={-1} className={H1}>
          That meeting has already started.
        </h1>
        <p className={BODY}>
          The {what} was on {text}, so the link no longer cancels it. Write to me at {write} if something came up.
        </p>
        <div className="mt-8">{again}</div>
      </>
    );
  }
  return (
    <>
      <h1 ref={heading} tabIndex={-1} className={H1}>
        Cancel this call?
      </h1>
      <p className={BODY}>
        The {what} on <b className="font-medium text-fg">{text}</b> ({zone}). It comes off my calendar and Google emails you the cancellation.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={cancel} disabled={working} className={WHITE}>
          {working ? "Cancelling…" : "Cancel the call"} <Arrow />
        </button>
        <Link href="/" className={OUTLINE}>
          Keep it
        </Link>
      </div>
    </>
  );
}
