import Link from "next/link";
import { Reveal } from "./primitives";
import { site } from "@/content/site";

export function Arrow({ className = "h-[18px] w-[18px]" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** The outlined button that sits beside the amber one: `outlineBase` leaves the size to the caller. */
export const outlineBase =
  "inline-flex items-center gap-3 rounded-full border border-white/15 font-medium text-fg transition-colors hover:border-white/40";
export const outline = `${outlineBase} min-h-[52px] px-6`;

/** The pill buttons in the closing panels: the caller adds the fill or the outline. */
const pill = "inline-flex min-h-12 items-center rounded-full px-6 font-medium transition-colors";

/**
 * The two panels that close a page, one per audience: someone hiring, and a
 * business owner in Dallas–Fort Worth. With the footer reduced to the
 * copyright line, this is where every page carries its contact links.
 */
export default function Doors({ consulting = true }: { consulting?: boolean }) {
  return (
    <section className="mx-auto w-full max-w-[1280px] px-6 pb-24 md:px-8">
      <div className={`grid gap-4 md:gap-6 ${consulting ? "md:grid-cols-2" : ""}`}>
        <Reveal className="home-raised flex flex-col gap-5 rounded-[28px] px-7 py-10 md:px-12 md:py-14">
          <h2 className="home-display text-4xl font-medium leading-none md:text-5xl">
            Hiring<span className="text-[#7F8B95]">?</span>
          </h2>
          <p className="text-[19px] text-[#9AA6B0]">Looking for program management or AI-related roles.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <a href={`mailto:${site.email}`} className={`${pill} bg-[#F5F6F7] text-[#111315] hover:bg-white`}>
              Email
            </a>
            <a href={site.linkedin} target="_blank" rel="noreferrer" className={`${pill} border border-white/15 text-fg hover:border-white/40`}>
              LinkedIn
            </a>
          </div>
        </Reveal>
        {consulting && (
          <Reveal delay={0.08} className="home-raised flex flex-col gap-5 rounded-[28px] px-7 py-10 md:px-12 md:py-14">
            <h2 className="home-display text-4xl font-medium leading-[1.05] md:text-5xl">
              Own a business in DFW<span className="text-[#7F8B95]">?</span>
            </h2>
            <p className="text-[19px] text-[#9AA6B0]">Bring me the mess.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link href="/consulting/" className={`${pill} gap-2.5 border border-white/15 text-fg hover:border-white/40`}>
                See consulting <Arrow />
              </Link>
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}
