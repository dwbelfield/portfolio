/**
 * The admin side of the site: a shell (nav, styles, shared helpers) and one file per screen. Everything here is served
 * only after the owner check in analytics.mjs.
 *
 * The site is there to get Derek noticed and hired, and to hold his writing and work. So the admin answers three
 * questions, one screen each, and nothing else gets a place in the nav:
 *
 *   Leads      who is interested, and what should I do about it?   calls booked, downloads, contact clicks, named visitors
 *   Content    what is being read, and what brings readers?        pages, sources, what was shared or asked about
 *   Outreach   did the people I sent a link to open it?            personal links, the watch list
 *
 * Health (crawlers, uncounted browsers, missing pages, whether the integrations are up) is a footer link: worth a look
 * when something seems off, not every day.
 *
 * To add a screen: write worker/admin/pages/<name>.html (its markup, then a <script> that calls start(render, source)),
 * import it below and add a line to PAGES. Its numbers come from one endpoint under /admin/api/ (analytics.mjs) that
 * reads them in one batch (report.mjs).
 *
 *   shell.html     the frame every page sits in
 *   styles.html    the look, shared (the site's own: see the note at its top)
 *   scripts.html   shared helpers: the period switch, the drawings, the people-and-company card, the detail sheet
 */
import shell from "./shell.html";
import styles from "./styles.html";
import scripts from "./scripts.html";
import leads from "./pages/leads.html";
import content from "./pages/content.html";
import outreach from "./pages/outreach.html";
import health from "./pages/health.html";

export const PAGES = [
  { path: "/admin", label: "Leads", body: leads },
  { path: "/admin/content", label: "Content", body: content },
  { path: "/admin/outreach", label: "Outreach", body: outreach },
  { path: "/admin/health", label: "Health", body: health, footer: true },
];

// Where the pages of the earlier, seven-page admin went.
export const MOVED = {
  "/admin/visitors": "/admin",
  "/admin/bookings": "/admin",
  "/admin/reading": "/admin/content",
  "/admin/sources": "/admin/content",
  "/admin/links": "/admin/outreach",
  "/admin/crawlers": "/admin/health",
};

/**
 * The HTML of the admin page at `pathname`, or null if there is none.
 * `look` is the site's stylesheet links and font classes ({ classes, links }), or null to fall back to system fonts.
 * `signOut` adds the way out to the footer: only when the admin is opened by the site's own sign-in (signin.mjs).
 */
export function adminPage(pathname, look, { signOut = false } = {}) {
  const path = pathname.replace(/\/+$/, "") || "/admin";
  const page = PAGES.find((p) => p.path === path);
  if (!page) return null;
  const link = (p) => `<a href="${p.path}"${p === page ? ' aria-current="page"' : ""}>${p.label}</a>`;
  const parts = {
    title: page.label, "site-css": look?.links ?? "", styles, scripts, page: page.body,
    nav: PAGES.filter((p) => !p.footer).map(link).join(""),
    footer: PAGES.filter((p) => p.footer).map(link).join("") + (signOut ? '<form method="post" action="/auth/logout"><button>Sign out</button></form>' : ""),
  };
  // A function as the replacement, so a "$" in a page's script is never read as a pattern.
  return shell
    .replace('<html lang="en">', () => `<html lang="en"${look?.classes ? ` class="${look.classes}"` : ""}>`)
    .replace(/<!--([\w-]+)-->/g, (whole, name) => parts[name] ?? whole);
}
