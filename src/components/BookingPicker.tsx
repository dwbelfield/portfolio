"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Arrow } from "@/components/Doors";
import { RULES } from "../../worker/booking-rules.mjs";

/**
 * The picker on /book: a kind of meeting, a day, a time, then who is asking. It talks to the site's own Worker
 * (worker/booking.mjs), which reads Derek's Google calendar for open times and writes the meeting onto it. Google sends
 * the invitation. Times are shown in the visitor's own time zone, and the zone is named.
 *
 * When the Worker says booking is off (no Google access yet, or Google can't be reached), or the page is served
 * without the Worker, the picker gives way to the email link.
 */
type TypeId = keyof typeof RULES.types;
type Load = { state: "loading" } | { state: "off" } | { state: "ready"; slots: string[]; zone: string };
type Problem = { text: string; field?: "name" | "email" | "note"; email?: boolean };
type Done = { label: string; minutes: number; start: string; email: string; cancelUrl: string; meetUrl: string | null };

/** What each kind of meeting is for, in the page's words. The lengths and names come from the rules. */
const BLURB: Record<TypeId, string> = {
  intro: "A first conversation: what's not working, and whether I can help.",
  consult: "A working session on one problem, with something you can use at the end.",
};
const TYPE_IDS = Object.keys(RULES.types) as TypeId[];
// The Worker drops a booking posted within a few seconds of the form's token being issued; a person never is, and this makes sure.
const MIN_FORM_MS = (RULES.minFormSeconds + 1) * 1000;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

function visitorZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || RULES.timezone;
  } catch {
    return RULES.timezone;
  }
}
const format = (iso: string, zone: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options }).format(new Date(iso));
/** The visitor's calendar date for an instant, as YYYY-MM-DD. */
const dateKey = (iso: string, zone: string) => format(iso, zone, { year: "numeric", month: "2-digit", day: "2-digit" }).replace(/(\d+)\/(\d+)\/(\d+)/, "$3-$1-$2");
const clock = (iso: string, zone: string) => format(iso, zone, { hour: "numeric", minute: "2-digit" });
const longDay = (iso: string, zone: string) => format(iso, zone, { weekday: "long", month: "long", day: "numeric" });
/** "Central Time" for the page, "CST" beside a single time. */
function zoneName(iso: string, zone: string, style: "longGeneric" | "short") {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: style }).formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName");
    return part?.value ?? zone;
  } catch {
    return zone;
  }
}

const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";
const LEGEND = "home-display text-xl font-medium leading-snug md:text-2xl";
const CHOICE =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-white/15 px-3 py-2.5 text-center text-[15px] font-medium text-fg transition-colors hover:border-white/40 " +
  "peer-checked:border-[#F5F6F7] peer-checked:bg-[#F5F6F7] peer-checked:text-[#111315] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent";
const FIELD =
  "mt-2 block w-full rounded-xl border border-white/15 bg-[#14181c] px-4 py-3 text-base text-fg placeholder:text-[#6f7b85] transition-colors hover:border-white/30 " +
  "focus:border-white/60 focus:outline-2 focus:outline-offset-2 focus:outline-accent aria-[invalid=true]:border-[#e58a7b]";
const WHITE =
  "inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[#F5F6F7] px-6 font-medium text-[#111315] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60";
const UNDERLINE = "text-[#C9D1D8] underline decoration-white/25 underline-offset-4 hover:decoration-white/70";

export default function BookingPicker({ mailto, email }: { mailto: string; email: string }) {
  const id = useId();
  const [type, setType] = useState<TypeId>(TYPE_IDS[0]);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [fields, setFields] = useState({ name: "", email: "", note: "" });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  // The form token from the Worker, and when this page received it. Kept from the first answer, so it is as old as the visit.
  const token = useRef<{ value: string; at: number } | null>(null);
  const decoy = useRef<HTMLInputElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const timesHeading = useRef<HTMLLegendElement>(null);

  /** Open times for a kind of meeting, or null when booking is off. `renew` replaces the form token. */
  const fetchSlots = useCallback(async (which: TypeId, renew = false): Promise<string[] | null> => {
    try {
      const res = await fetch(`/api/book/slots?type=${which}`, { headers: { accept: "application/json" } });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.slots) || typeof data.token !== "string") return null;
      if (renew || !token.current) token.current = { value: data.token, at: Date.now() };
      return data.slots;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let current = true;
    fetchSlots(type).then((slots) => {
      if (current) setLoad(slots ? { state: "ready", slots, zone: visitorZone() } : { state: "off" });
    });
    return () => {
      current = false;
    };
  }, [type, fetchSlots]);

  useEffect(() => {
    if (done) doneHeading.current?.focus();
  }, [done]);

  const zone = load.state === "ready" ? load.zone : RULES.timezone;
  /** Open times by the visitor's own calendar date, in order. */
  const days = useMemo(() => {
    const byDay = new Map<string, string[]>();
    if (load.state === "ready") for (const slot of load.slots) byDay.set(dateKey(slot, load.zone), [...(byDay.get(dateKey(slot, load.zone)) ?? []), slot]);
    return byDay;
  }, [load]);
  const activeDay = day && days.has(day) ? day : null;
  const times = activeDay ? days.get(activeDay)! : [];
  const activeStart = start && times.includes(start) ? start : null;

  function chooseType(next: TypeId) {
    if (next === type) return;
    setType(next);
    setLoad({ state: "loading" });
    setStart(null);
    setProblem(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeStart || sending) return;
    const name = fields.name.trim(), address = fields.email.trim();
    const wrong = (field: "name" | "email", text: string) => {
      setProblem({ field, text });
      document.getElementById(`${id}-${field}`)?.focus();
    };
    if (!name) return wrong("name", "Add your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return wrong("email", "That email address doesn't look right.");

    setSending(true);
    setProblem(null);
    const query = new URLSearchParams(window.location.search);
    const source = { referrer: document.referrer, utm_source: query.get("utm_source") ?? "", utm_medium: query.get("utm_medium") ?? "" };
    const emailMe = { text: "I couldn't reach my calendar just now. Email me and I'll find a time.", email: true };
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!token.current && !(await fetchSlots(type, true))) return setProblem(emailMe);
        const wait = MIN_FORM_MS - (Date.now() - token.current!.at);
        if (wait > 0) await sleep(wait);
        const res = await fetch("/api/book", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ type, start: activeStart, name, email: address, note: fields.note, timezone: zone, token: token.current!.value, fax: decoy.current?.value ?? "", source }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) {
          return setDone({ label: data.label, minutes: data.minutes, start: data.start, email: address, cancelUrl: data.cancelUrl, meetUrl: data.meetUrl ?? null });
        }
        // The page sat open past the token's life: fetch a new one and send again.
        if (res.status === 409 && data?.error === "stale" && attempt === 0) {
          token.current = null;
          continue;
        }
        if (res.status === 409) {
          const slots = await fetchSlots(type);
          setLoad(slots ? { state: "ready", slots, zone } : { state: "off" });
          setStart(null);
          setProblem({ text: "That time was just taken. Pick another one." });
          timesHeading.current?.focus();
          return;
        }
        if (res.status === 400 && (data?.field === "name" || data?.field === "email" || data?.field === "note")) {
          const text = { name: "Use your name as you'd sign an email, without a link.", email: "That email address doesn't look right.", note: `Keep the note under ${RULES.limits.note} characters.` }[data.field as "name" | "email" | "note"];
          setProblem({ field: data.field, text });
          document.getElementById(`${id}-${data.field}`)?.focus();
          return;
        }
        if (res.status === 429) return setProblem({ text: "That's the limit for booking online today. Email me and I'll find a time.", email: true });
        return setProblem(emailMe);
      }
      setProblem(emailMe);
    } catch {
      setProblem(emailMe);
    } finally {
      setSending(false);
    }
  }

  // ── Booked ──
  if (done) {
    return (
      <div className="home-raised rounded-[28px] px-7 py-10 md:px-10 md:py-12" role="status">
        <p className={LABEL}>Booked</p>
        <h2 ref={doneHeading} tabIndex={-1} className="home-display mt-3 text-[1.75rem] font-medium leading-[1.15] outline-none md:text-4xl">
          {longDay(done.start, zone)} at {clock(done.start, zone)} {zoneName(done.start, zone, "short")}
        </h2>
        <p className="mt-4 max-w-[52ch] text-base leading-[1.55] text-[#9AA6B0]">
          {done.label}, {done.minutes} minutes, on Google Meet. Times are in {zoneName(done.start, zone, "longGeneric")} ({zone}). Google has sent the invitation to{" "}
          <b className="font-medium text-fg">{done.email}</b>; if it isn&rsquo;t there in a few minutes, look in spam.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          {done.meetUrl && (
            <a href={done.meetUrl} target="_blank" rel="noreferrer" className={WHITE}>
              Meet link<span className="sr-only"> (opens in a new tab)</span> <Arrow />
            </a>
          )}
          <a href={done.cancelUrl} className={UNDERLINE}>
            Cancel this booking
          </a>
        </div>
      </div>
    );
  }

  // ── Booking is off: the email link, as before there was a picker ──
  if (load.state === "off") {
    return (
      <div className="home-raised rounded-[28px] px-7 py-10 md:px-10 md:py-12">
        <h2 className="home-display text-[1.75rem] font-medium leading-[1.15]">Online booking is off right now.</h2>
        <p className="mt-4 max-w-[48ch] text-base leading-[1.55] text-[#9AA6B0]">Email me with a couple of times that suit you and I&rsquo;ll send an invitation.</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href={mailto} className={WHITE}>
            Email me <Arrow />
          </a>
          <a href={`mailto:${email}`} className={`${UNDERLINE} text-sm`}>
            {email}
          </a>
        </div>
      </div>
    );
  }

  const firstOfDay = (key: string) => days.get(key)![0];
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-12" aria-busy={load.state === "loading"}>
      <fieldset>
        <legend className={LEGEND}>What kind of call?</legend>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {TYPE_IDS.map((key) => (
            <label key={key} className="relative block">
              <input type="radio" name={`${id}-type`} value={key} checked={type === key} onChange={() => chooseType(key)} className="peer sr-only" />
              <span className={`${CHOICE} h-full flex-col !items-start !justify-start gap-1.5 !px-5 !py-4 !text-left`}>
                <span className="text-[17px]">
                  {RULES.types[key].label} <span className="font-normal opacity-70">· {RULES.types[key].minutes} min</span>
                </span>
                <span className="text-sm font-normal leading-[1.5] opacity-70">{BLURB[key]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={LEGEND}>Which day?</legend>
        {load.state === "loading" ? (
          <p className="mt-5 text-[#9AA6B0]" role="status">
            Checking my calendar…
          </p>
        ) : days.size === 0 ? (
          <p className="mt-5 max-w-[52ch] text-[#9AA6B0]" role="status">
            Nothing is open in the next {RULES.horizonDays} days.{" "}
            <a href={mailto} className={UNDERLINE}>
              Email me
            </a>{" "}
            and I&rsquo;ll find a time.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-[#9AA6B0]">
              Times are in <b className="font-medium text-fg">{zoneName(load.slots[0], zone, "longGeneric")}</b> ({zone}), your device&rsquo;s time zone.
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {[...days.keys()].map((key) => (
                <label key={key} className="relative block">
                  <input
                    type="radio"
                    name={`${id}-day`}
                    value={key}
                    checked={activeDay === key}
                    onChange={() => {
                      setDay(key);
                      setStart(null);
                      setProblem(null);
                    }}
                    className="peer sr-only"
                    aria-label={`${longDay(firstOfDay(key), zone)}, ${days.get(key)!.length} ${days.get(key)!.length === 1 ? "time" : "times"} open`}
                  />
                  <span className={`${CHOICE} flex-col gap-0.5`} aria-hidden="true">
                    <span className="text-[13px] font-normal uppercase tracking-[0.06em] opacity-70">{format(firstOfDay(key), zone, { weekday: "short" })}</span>
                    <span>{format(firstOfDay(key), zone, { month: "short", day: "numeric" })}</span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
      </fieldset>

      {activeDay && (
        <fieldset>
          <legend ref={timesHeading} tabIndex={-1} className={`${LEGEND} outline-none`}>
            What time on {longDay(firstOfDay(activeDay), zone)}?
          </legend>
          <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
            {times.map((slot) => (
              <label key={slot} className="relative block">
                <input
                  type="radio"
                  name={`${id}-time`}
                  value={slot}
                  checked={activeStart === slot}
                  onChange={() => {
                    setStart(slot);
                    setProblem(null);
                  }}
                  className="peer sr-only"
                />
                <span className={CHOICE}>{clock(slot, zone)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {activeStart && (
        <fieldset>
          <legend className={LEGEND}>Who should I expect?</legend>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-name`} className="text-sm font-medium">
                Name
              </label>
              <input
                id={`${id}-name`}
                name="name"
                type="text"
                autoComplete="name"
                required
                maxLength={RULES.limits.name}
                value={fields.name}
                onChange={(e) => setFields({ ...fields, name: e.target.value })}
                aria-invalid={problem?.field === "name"}
                aria-describedby={problem?.field === "name" ? `${id}-problem` : undefined}
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor={`${id}-email`} className="text-sm font-medium">
                Email
              </label>
              <input
                id={`${id}-email`}
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                maxLength={RULES.limits.email}
                value={fields.email}
                onChange={(e) => setFields({ ...fields, email: e.target.value })}
                aria-invalid={problem?.field === "email"}
                aria-describedby={problem?.field === "email" ? `${id}-problem` : `${id}-email-hint`}
                className={FIELD}
              />
              <p id={`${id}-email-hint`} className="mt-2 text-[13px] text-[#7F8B95]">
                Google sends the invitation here.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-note`} className="text-sm font-medium">
                What should we talk about? <span className="font-normal text-[#7F8B95]">Optional</span>
              </label>
              <textarea
                id={`${id}-note`}
                name="note"
                rows={4}
                maxLength={RULES.limits.note}
                value={fields.note}
                onChange={(e) => setFields({ ...fields, note: e.target.value })}
                aria-invalid={problem?.field === "note"}
                aria-describedby={problem?.field === "note" ? `${id}-problem` : undefined}
                placeholder="What is not working, what you have tried, and what good would look like."
                className={`${FIELD} resize-y`}
              />
            </div>
          </div>
          {/* A field no person sees or reaches; a program that fills in every box gives itself away. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>
              Fax number
              <input ref={decoy} type="text" name="fax_number" tabIndex={-1} autoComplete="off" defaultValue="" />
            </label>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <button type="submit" disabled={sending} className={WHITE}>
              {sending ? "Booking…" : `Book ${format(activeStart, zone, { weekday: "short", month: "short", day: "numeric" })}, ${clock(activeStart, zone)}`} <Arrow />
            </button>
            <p className="max-w-[40ch] text-[13px] leading-[1.5] text-[#7F8B95]">
              {RULES.types[type].label}, {RULES.types[type].minutes} minutes, on Google Meet. Your name, email and note go onto my Google calendar.{" "}
              <Link href="/privacy/" className={UNDERLINE}>
                Privacy
              </Link>
            </p>
          </div>
        </fieldset>
      )}

      <div aria-live="polite">
        {problem && (
          <p id={`${id}-problem`} className="rounded-xl border border-[#e58a7b]/40 bg-[#e58a7b]/10 px-4 py-3 text-[15px] leading-[1.5] text-[#f3c9c1]">
            {problem.text}
            {problem.email && (
              <>
                {" "}
                <a href={mailto} className="font-medium text-fg underline underline-offset-4">
                  {email}
                </a>
              </>
            )}
          </p>
        )}
      </div>
    </form>
  );
}
