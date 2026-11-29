"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Home" },
  { href: "/work/", label: "Work" },
  { href: "/about/", label: "About" },
  { href: "/blog/", label: "Blog" },
  { href: "/consulting/", label: "Consulting" },
];

/** A floating pill: Home, then the four sections. The page you are on is filled in. */
export default function Nav() {
  const path = usePathname();
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3 md:pt-4">
      <nav className="pointer-events-auto flex h-14 max-w-full items-center rounded-full border border-white/10 bg-[rgba(32,39,45,0.82)] px-1.5 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
        <ul className="flex items-center">
          {links.map((l) => {
            // Home is only itself; a section is also any page under it.
            const active = l.href === "/" ? path === "/" : path?.startsWith(l.href.replace(/\/$/, ""));
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center rounded-full px-2.5 text-[14px] font-medium transition-colors sm:px-4 sm:text-[15px] ${active ? "bg-white/10 text-fg" : "text-[#C9D1D8] hover:text-fg"}`}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
