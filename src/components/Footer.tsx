import Link from "next/link";
import ContactActions from "./ContactActions";
import { ExceptOn, LocalTime, ToTop } from "./FooterBits";
import { author, site } from "@/content/site";

const pages = [
  { href: "/work/", label: "Work" },
  { href: "/about/", label: "About" },
  { href: "/blog/", label: "Blog" },
  { href: "/consulting/", label: "Consulting" },
];

const elsewhere = [
  { href: site.linkedin, label: "LinkedIn" },
  { href: "https://github.com/dwbelfield", label: "GitHub" },
  { href: "https://x.com/derekbelfield", label: "X" },
  { href: author.site, label: "Books" },
];

const link = "inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-fg transition-colors hover:text-accent";

/**
 * The foot of every page: one panel that asks for the conversation (book a
 * call, email, or a resume), the
 * site's pages and Derek's profiles in a row, where he is and what time it is
 * there, and the copyright line with the privacy page and the owner's sign-in.
 */
export default function Footer() {
  return (
    <footer className="px-6 pb-10 pt-24 md:px-8 md:pt-32">
      <div className="mx-auto w-full max-w-[1216px]">
        {/* The consulting page ends with its own, more specific, ask. */}
        <ExceptOn path="/consulting">
          <div className="home-raised flex flex-col gap-8 rounded-[28px] px-7 py-10 md:px-12 md:py-14 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="home-display text-4xl font-medium leading-none">Let’s talk.</h2>
              <p className="mt-4 max-w-[38ch] text-base leading-relaxed text-[#9AA6B0]">
                About program management and AI roles, or a business in DFW that needs untangling.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
              <ContactActions up menuClassName="left-0 lg:left-auto lg:right-0" />
            </div>
          </div>
        </ExceptOn>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {pages.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} className={link}>
                    {p.label}
                  </Link>
                </li>
              ))}
              {elsewhere.map((p) => (
                <li key={p.href}>
                  <a href={p.href} target="_blank" rel="noreferrer" className={link}>
                    {p.label}
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3 text-[#7F8B95]">
                      <path d="M7 17L17 7M9 7h8v8" />
                    </svg>
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <ToTop />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-white/[0.08] pt-6 text-[14px] text-[#9AA6B0]">
          <p>
            © {new Date().getFullYear()} {site.name}.{" "}
            <Link href="/privacy/" className="underline decoration-white/20 underline-offset-4 transition-colors hover:text-fg">
              Privacy
            </Link>
            {/* The owner's way in. /admin is the Worker's, not a page of this export, so a plain link: signed in it
                opens the admin, signed out it goes to sign in (worker/signin.mjs). */}
            <a href="/admin" rel="nofollow" className="ml-4 underline decoration-white/20 underline-offset-4 transition-colors hover:text-fg">
              Sign in
            </a>
          </p>
          <p>
            <LocalTime place="Dallas–Fort Worth" zone="America/Chicago" />
          </p>
        </div>
      </div>
    </footer>
  );
}
