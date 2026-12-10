import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What this site records about visits and bookings, and what it doesn't.",
  alternates: { canonical: "/privacy/" },
};

const points: [string, string][] = [
  [
    "No cookies on any public page, no tracking scripts from anyone else.",
    "The site counts visits itself, on its own server. Nothing is shared with an ad network or an analytics company. The one place a cookie is set is the sign-in to the site's private admin, which only I use: starting a sign-in there sets a cookie that lasts ten minutes, and finishing one sets a cookie that keeps me signed in for up to 30 days. Neither is used to count or follow anyone.",
  ],
  [
    "Counts, not people.",
    "Each page view adds one to that day's count for the page, the site that linked to it, the campaign tag in the link, and the country. The same goes for the kind of device and browser, how long a page was on screen, whether it was read to the end, and clicks on links that leave the site. A daily visitor count uses a one-way code made from your connection and browser with a key that's thrown away after two days, so these counts can't follow a visit from one day to the next. Your IP address isn't stored.",
  ],
  [
    "What the host sees.",
    "The site is served by Cloudflare, which, like any host, handles every request for a page. I read its daily totals to see what my own counting can't: how often search engines, AI crawlers and link previews fetched a page, and how many pages went to browsers that never reported in. These are counts by page and by the name the software gives itself. They hold no address and nothing about one visitor, and they are never matched to a visit.",
  ],
  [
    "Return visits.",
    "Unless a visit is opted out (see the last point), its session record also carries a second one-way code, made from your connection and the kind of device, browser and language you use. It lets a return visit show up as the same visitor instead of a new one. It can't be turned back into an address, and it is deleted with the session record after 180 days. On its own it says nothing about who you are; it gets a name only if you give one by booking a call (see below).",
  ],
  [
    "Companies, not individuals.",
    "If a visit comes from a company's own network, the site may record that company's name, the town, the pages viewed and when. To find the name it asks two public directories who an address belongs to: the internet registry that hands out address blocks, and the domain name system. It never tries to work out who the person is from their connection: a visit gets a person's name only through a link I sent them or a call they booked, as the next two points say. Visits over a phone, a VPN or a cloud network stay unnamed, and so does home internet. Session records are deleted after 180 days, individual page views after 30.",
  ],
  [
    "Links I send you myself.",
    "When I send someone a link to this site, it may carry a short tag that's unique to them. If that link is opened, I can see that it was, and which pages were read. The tag is removed from the address once the page loads. A link you found anywhere else carries no tag.",
  ],
  [
    "Booking a call.",
    "If you book a call, the site stores what you typed (your name, your email address and your note) with the time you picked, and puts the meeting on my Google calendar, which sends you the invitation. The site's copy is deleted 180 days after the meeting; cancelling takes the meeting off my calendar. Booking a call also tells me whose visit it was: unless your visit is opted out (see the last point), the name you gave is shown to me alongside the session record of that visit, and of other visits from the same connection and browser, so I can see what you read before we talk. That link is deleted with the booking. The anonymous counts are never matched to a booking. To stop one connection or address booking over and over, a one-way code of each is kept for two days.",
  ],
  [
    "Opting out.",
    "Visits from the EU, EEA, UK and Switzerland are only counted, never tied to a company, a town, a personal link, a booking or an earlier visit. The same goes for any browser that sends Global Privacy Control or Do Not Track.",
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
