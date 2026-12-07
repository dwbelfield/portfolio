import type { Metadata } from "next";
import BookingPicker from "@/components/BookingPicker";
import { site } from "@/content/site";
import { RULES } from "../../../worker/booking-rules.mjs";
import { openGraph } from "@/lib/social";

const description = "Book a call with Derek Belfield: a short intro call or a longer consult on AI enablement, straight onto his calendar.";

export const metadata: Metadata = {
  alternates: { canonical: "/book/" },
  title: "Book a call",
  description,
  openGraph: openGraph({ title: `Book a call · ${site.name}`, description, path: "/book/" }),
};

const subject = encodeURIComponent("Finding a time to talk");
const body = encodeURIComponent("Hi Derek,\n\nI'd like to set up a call. A few times that suit me:\n\n\nWhat I'd like to talk about:\n\n");
const mailto = `mailto:${site.email}?subject=${subject}&body=${body}`;

/* The same measure and two-column body as the consulting page: the heading on the left, the substance on the right. */
const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";
const PART = "grid gap-x-16 gap-y-10 border-t border-white/[0.08] pt-16 md:pt-20 lg:grid-cols-[320px_minmax(0,736px)] lg:justify-between";

const hour = (clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a.m." : "p.m."}`;
};

export default function BookPage() {
  const kinds = Object.values(RULES.types);
  const facts = [
    ["Where", "Google Meet"],
    ["When", `Weekdays, ${hour(RULES.open)} to ${hour(RULES.close)} Central`],
    ["Notice", `At least ${RULES.noticeHours} hours ahead`],
  ];

  return (
    <div className="home-surface">
      <div className={`${WRAP} pb-24 md:pb-32`}>
        <header className="pt-32 md:pt-40">
          <p className={LABEL}>Book a call</p>
          <h1 className="home-display mt-4 text-[2.5rem] font-medium leading-[1.08] md:text-[3.5rem]">Pick a time.</h1>
          <p className="mt-6 max-w-[640px] text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">
            {kinds.map((k) => `${k.minutes} minutes for ${/^[aeiou]/i.test(k.label) ? "an" : "a"} ${k.label.toLowerCase()}`).join(", or ")}. It goes{" "}
            <b className="font-medium text-fg">straight onto my calendar</b>, and Google sends you the invitation.
          </p>
        </header>

        <section className={`mt-16 md:mt-20 ${PART}`}>
          <div className="lg:sticky lg:top-28 lg:self-start">
            <dl>
              {facts.map(([label, value]) => (
                <div key={label} className="border-b border-white/[0.08] py-3 first:pt-0 last:border-b-0 last:pb-0">
                  <dt className={LABEL}>{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            {/* Always here, picker or no picker. */}
            <p className="mt-8 text-sm leading-[1.6] text-[#9AA6B0]">
              Rather write first?{" "}
              <a href={mailto} className="text-[#C9D1D8] underline decoration-white/25 underline-offset-4 hover:decoration-white/70">
                Email me
              </a>
              .
            </p>
          </div>
          <div>
            <BookingPicker mailto={mailto} email={site.email} />
            <noscript>
              <p className="mt-6 text-base leading-[1.55] text-[#9AA6B0]">
                The picker needs JavaScript. Without it, email me at <a href={`mailto:${site.email}`}>{site.email}</a> and I&rsquo;ll send an invitation.
              </p>
            </noscript>
          </div>
        </section>
      </div>
    </div>
  );
}
