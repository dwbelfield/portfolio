"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * One page view per route, sent to the site's own Worker (worker/analytics.mjs).
 * No cookie, nothing about the visitor stored in the browser. Opening /admin sets "nostat" so the owner's own visits aren't counted.
 */
export default function Beacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (location.hostname === "localhost" || pathname.startsWith("/admin")) return;
    try {
      if (localStorage.getItem("nostat")) return;
    } catch {}
    const body = JSON.stringify({ u: location.pathname + location.search, r: document.referrer });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/v", blob)) {
      fetch("/api/v", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    }
  }, [pathname]);
  return null;
}
