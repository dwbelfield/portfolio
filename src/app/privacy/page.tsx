import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What this site records about visits, and what it doesn't.",
  alternates: { canonical: "/privacy/" },
};

const points: [string, string][] = [
  [
    "No cookies, no tracking scripts from anyone else.",
    "The site counts visits itself, on its own server. Nothing is shared with an ad network or an analytics company.",
  ],
  [
    "Counts, not people.",
    "Each page view adds one to that day's count for the page, the site that linked to it, the campaign tag in the link, and the country. A daily visitor count uses a one-way code made from your connection and browser with a key that's thrown away after two days, so a visit can't be followed from one day to the next. Your IP address isn't stored.",
  ],
  [
    "Companies, not individuals.",
    "If a visit comes from a company's own network, the site may record that company's name, the pages viewed and when. It never tries to identify the person. Visits over home internet, mobile, VPN or cloud networks stay unnamed. Session records are deleted after 180 days, individual page views after 30.",
  ],
  [
    "Opting out.",
    "Visits from the EU, EEA, UK and Switzerland are only counted, never tied to a company. The same goes for any browser that sends Global Privacy Control or Do Not Track.",
  ],
];

export default function Privacy() {
  return (
    <section className="home-surface flex-1">
      <div className="mx-auto w-full max-w-[760px] px-6 pb-16 pt-32 md:px-8">
        <h1 className="home-display text-5xl font-medium leading-[1.05]">
          Privacy<span className="text-[#7F8B95]">.</span>
        </h1>
        <div className="mt-12 space-y-8">
          {points.map(([head, body]) => (
            <div key={head}>
              <h2 className="text-lg font-medium">{head}</h2>
              <p className="mt-2 leading-relaxed text-[#9AA6B0]">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-12 text-[14px] text-[#9AA6B0]">
          Questions: <a className="underline underline-offset-4" href="mailto:dwbelfield@gmail.com">dwbelfield@gmail.com</a>
        </p>
      </div>
    </section>
  );
}
