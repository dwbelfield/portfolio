/**
 * The admin side of the site: a shell (nav, styles, shared helpers) and one file per page. Everything here is served
 * only after the owner check in analytics.mjs.
 *
 * To add a page: write worker/admin/pages/<name>.html (its markup, then a <script> that calls start(render) or does
 * its own work), import it below and add a line to PAGES. It appears in the nav in that order. A page that needs new
 * numbers gets them from an endpoint under /admin/api/ (see analytics.mjs).
 *
 *   shell.html     the frame every page sits in
 *   styles.html    the look, shared (the site's own: see the note at its top)
 *   scripts.html   shared helpers: the period switch, the drawings, the people-and-company card, the detail sheet
 */
import shell from "./shell.html";
import styles from "./styles.html";
import scripts from "./scripts.html";
import overview from "./pages/overview.html";
import visitors from "./pages/visitors.html";
import reading from "./pages/reading.html";
import sources from "./pages/sources.html";
import links from "./pages/links.html";
import bookings from "./pages/bookings.html";
import crawlers from "./pages/crawlers.html";

export const PAGES = [
  { path: "/admin", label: "Overview", body: overview },
  { path: "/admin/visitors", label: "Visitors", body: visitors },
  { path: "/admin/reading", label: "Reading", body: reading },
  { path: "/admin/sources", label: "Sources", body: sources },
  { path: "/admin/crawlers", label: "Crawlers", body: crawlers },
  { path: "/admin/links", label: "Links", body: links },
  { path: "/admin/bookings", label: "Bookings", body: bookings },
];

/**
 * The HTML of the admin page at `pathname`, or null if there is none.
 * `look` is the site's stylesheet links and font classes ({ classes, links }), or null to fall back to system fonts.
 */
export function adminPage(pathname, look) {
  const path = pathname.replace(/\/+$/, "") || "/admin";
  const page = PAGES.find((p) => p.path === path);
  if (!page) return null;
  const nav = PAGES.map((p) => `<a href="${p.path}"${p === page ? ' aria-current="page"' : ""}>${p.label}</a>`).join("");
  const parts = { title: page.label, "site-css": look?.links ?? "", styles, nav, scripts, page: page.body };
  // A function as the replacement, so a "$" in a page's script is never read as a pattern.
  return shell
    .replace('<html lang="en">', () => `<html lang="en"${look?.classes ? ` class="${look.classes}"` : ""}>`)
    .replace(/<!--([\w-]+)-->/g, (whole, name) => parts[name] ?? whole);
}
