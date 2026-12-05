import type { Metadata } from "next";
import CancelBooking from "@/components/CancelBooking";
import { site } from "@/content/site";

export const metadata: Metadata = {
  alternates: { canonical: "/book/cancel/" },
  title: "Cancel a booking",
  description: "Cancel a call booked with Derek Belfield.",
  // Reached only from a link in an invitation; nothing here for a search engine.
  robots: { index: false, follow: false },
};

export default function CancelPage() {
  return (
    <section className="home-surface flex-1">
      <div className="mx-auto w-full max-w-[760px] px-6 pb-24 pt-32 md:px-8 md:pt-40">
        <p className="text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]">Book a call</p>
        <CancelBooking email={site.email} />
      </div>
    </section>
  );
}
