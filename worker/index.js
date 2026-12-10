/**
 * Range support for /media/*, the visitor analytics routes (analytics.mjs), the booking routes (booking.mjs) and
 * sign-in for the admin (signin.mjs).
 *
 * Workers static assets answer a Range request with the whole file and a 200.
 * Safari will not play a <video> unless the server can hand back part of the
 * file with a 206, so the Marine Corps hero was blank there. This Worker sits
 * in front of /media/*, /api/v, /api/book*, /admin/* and /auth/* only (run_worker_first in
 * wrangler.jsonc). Every other path is served by the asset handler directly
 * and never reaches this code.
 */
import { handleAnalytics, isAnalyticsPath, analyticsScheduled } from "./analytics.mjs";
import { handleBooking, isBookingPath, bookingScheduled } from "./booking.mjs";
import { edgeScheduled } from "./edge.mjs";
import { handleSignIn, isSignInPath, signInScheduled } from "./signin.mjs";

export default {
  async fetch(request, env, ctx) {
    // Visitor analytics: the beacon and the owner's dashboard (worker/analytics.mjs).
    const { pathname } = new URL(request.url);
    if (isAnalyticsPath(pathname)) return handleAnalytics(request, env, ctx);
    // Booking: open times, making a booking, cancelling one (worker/booking.mjs).
    if (isBookingPath(pathname)) return handleBooking(request, env, ctx);
    // Sign-in with Mochlos for the admin (worker/signin.mjs); the site's 404 unless ADMIN_SIGN_IN is "mochlos".
    if (isSignInPath(pathname)) return handleSignIn(request, env, ctx);

    const range = request.headers.get("range");
    const readable = request.method === "GET" || request.method === "HEAD";

    if (!range || !readable) {
      // No range asked for: pass the asset through, and say that ranges are available.
      const asset = await env.ASSETS.fetch(request);
      const headers = new Headers(asset.headers);
      headers.set("Accept-Ranges", "bytes");
      return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
    }

    // Fetch the whole asset without the Range header, then cut out the part requested.
    const wanted = new Headers(request.headers);
    wanted.delete("range");
    wanted.delete("if-range");
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: "GET", headers: wanted }));
    if (asset.status !== 200 || !asset.body) return asset;

    const bytes = await asset.arrayBuffer();
    const size = bytes.byteLength;
    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");

    // One range only: "bytes=0-1023", "bytes=500-" or "bytes=-500". Anything else gets the whole file.
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match || (match[1] === "" && match[2] === "")) {
      return new Response(request.method === "HEAD" ? null : bytes, { status: 200, headers });
    }

    let start;
    let end;
    if (match[1] === "") {
      start = Math.max(0, size - Number(match[2]));
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
    }
    if (start >= size || start > end) {
      headers.set("Content-Range", `bytes */${size}`);
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }

    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(request.method === "HEAD" ? null : bytes.slice(start, end + 1), { status: 206, headers });
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(analyticsScheduled(env).catch((e) => console.error("analytics tick", e?.name || "error")));
    ctx.waitUntil(bookingScheduled(env).catch((e) => console.error("booking tick", e?.name || "error")));
    // Cloudflare's own totals for the day: crawlers, link previews, browsers the beacon never heard from (worker/edge.mjs).
    ctx.waitUntil(edgeScheduled(env).catch((e) => console.error("edge tick", e?.name || "error")));
    // Admin sessions that have run out (worker/signin.mjs).
    ctx.waitUntil(signInScheduled(env).catch((e) => console.error("sign-in tick", e?.name || "error")));
  },
};
