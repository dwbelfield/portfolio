// Small helpers shared by analytics.mjs (recording) and report.mjs (reading).
export const WORKSPACE = "derekbelfield";
export const day = (d = new Date()) => d.toISOString().slice(0, 10);
export const clip = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");
export function cleanPath(value) {
  try {
    const url = new URL(clip(value, 2000), "https://x");
    return url.pathname.slice(0, 300) || "/";
  } catch {
    return null;
  }
}
