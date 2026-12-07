"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Tells the site's own Worker (worker/analytics.mjs) what was read, without a cookie and without storing anything
 * about the visitor in the browser:
 *   - one page view per route, with the page that linked here;
 *   - how long the page was in view and whether it was scrolled to the end;
 *   - a click on an email link, a download, or a link to another site (which kind, never the address).
 * A link made for one person carries `?ref=<code>`; it is sent with the page view and then taken out of the address bar.
 * Opening /admin sets "nostat" so the owner's own visits aren't counted.
 *
 * The first view of a loaded document is marked (`d`), as opposed to one reached by a link inside the site, which asks
 * the server for no page. That lets the Worker set its count of page loads against the host's (worker/edge.mjs). For
 * the same sum a "nostat" browser says one thing on a load: that it was the owner's.
 */
let fresh = true; // true until this document's first view has been sent

function quiet(pathname: string) {
  if (location.hostname === "localhost" || pathname.startsWith("/admin")) return true;
  try {
    return Boolean(localStorage.getItem("nostat"));
  } catch {
    return false;
  }
}

function send(data: Record<string, unknown>) {
  const body = JSON.stringify(data);
  const blob = new Blob([body], { type: "application/json" });
  if (!navigator.sendBeacon?.("/api/v", blob)) {
    fetch("/api/v", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  }
}

const LIMIT = 30 * 60 * 1000; // a tab left open counts for half an hour at most

/** Sends the page view, then reports the time the page was in view. Returns what stops the watching. */
function watch() {
  const path = location.pathname;
  send({ u: path + location.search, r: document.referrer, nf: document.querySelector("[data-notfound]") ? 1 : undefined, d: fresh ? 1 : undefined });
  fresh = false;

  const params = new URLSearchParams(location.search);
  if (params.has("ref")) {
    params.delete("ref");
    const rest = params.toString();
    window.history.replaceState(null, "", path + (rest ? `?${rest}` : "") + location.hash);
  }

  let since = document.visibilityState === "visible" ? performance.now() : 0;
  let inView = 0;
  let reported = 0;
  let first = true;
  let deepest = 0;
  let readSent = false;

  const measure = () => {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (room > 200) deepest = Math.max(deepest, window.scrollY / room);
  };
  const report = () => {
    if (since) {
      const now = performance.now();
      inView = Math.min(LIMIT, inView + now - since);
      since = now;
    }
    const seconds = Math.round((inView - reported) / 1000);
    const read = !readSent && deepest >= 0.9;
    if (seconds < 1 && !read) return;
    reported += seconds * 1000;
    send({ e: "t", u: path, s: seconds, f: first ? 1 : undefined, c: read ? 1 : undefined });
    first = false;
    if (read) readSent = true;
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      report();
      since = 0;
    } else {
      since = performance.now();
    }
  };

  window.addEventListener("scroll", measure, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", report);
  return () => {
    report();
    window.removeEventListener("scroll", measure);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", report);
  };
}

export default function Beacon() {
  const pathname = usePathname();

  // The page view, then the time spent on it.
  useEffect(() => {
    if (quiet(pathname)) {
      // The owner's browser: nothing about the visit, only that a page was loaded.
      if (fresh && location.hostname !== "localhost" && !pathname.startsWith("/admin") && !document.querySelector("[data-notfound]")) send({ e: "o", u: pathname });
      fresh = false;
      return;
    }
    // A page the browser loaded ahead of time (prerender) isn't a view until it is shown.
    if ((document as Document & { prerendering?: boolean }).prerendering) {
      let stop = () => {};
      const shown = () => {
        stop = watch();
      };
      document.addEventListener("prerenderingchange", shown, { once: true });
      return () => {
        document.removeEventListener("prerenderingchange", shown);
        stop();
      };
    }
    return watch();
  }, [pathname]);

  // Clicks that leave the site or start a conversation.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || quiet(location.pathname)) return;
      const href = anchor.getAttribute("href") ?? "";
      let target = "";
      if (href.startsWith("mailto:")) target = "email";
      else if (href.startsWith("tel:")) target = "phone";
      else {
        try {
          const url = new URL(anchor.href);
          if (url.protocol !== "https:" && url.protocol !== "http:") return;
          if (url.host !== location.host) target = url.hostname.replace(/^www\./, "");
          else if (/\.(pdf|docx?|xlsx?|pptx?|zip|csv)$/i.test(url.pathname)) target = `file ${url.pathname.split("/").pop()}`;
        } catch {
          return;
        }
      }
      if (target) send({ e: "c", u: location.pathname, t: target });
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, []);

  return null;
}
