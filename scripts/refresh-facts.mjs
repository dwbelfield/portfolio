#!/usr/bin/env node
/**
 * Measures the figures the site and the resumes quote, and rewrites
 * src/content/facts.json when any of them has moved.
 *
 *   node scripts/refresh-facts.mjs          measure and write
 *   node scripts/refresh-facts.mjs --check  measure and report, write nothing
 *
 * It needs the GitHub CLI (`gh`) signed in to an account that can read the
 * Mythener repository, and `git`. It reads; it changes nothing in that
 * repository. How each figure is counted:
 *
 *   mergedPullRequests  GitHub's count of merged pull requests
 *   commits             commits on the default branch
 *   tests, testFiles    files named *.test.* or *.spec.*, and the test( / it( calls in them
 *   releaseNotes        files in release-notes/
 *   backendModules      .mjs files directly in cloud/, tests left out
 *   schemas             .sql files under cloud/
 *   training.courses    entries in the `training` list in src/content/site.ts
 *
 * The date in the file moves only when a figure does, so a quiet week leaves
 * no change to commit.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "dwbelfield/mythener";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "src", "content", "facts.json");
const check = process.argv.includes("--check");

const run = (cmd, args, options = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options }).trim();

/** Every file under `dir`, as paths relative to it, with forward slashes. */
function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === ".git" || name === "node_modules") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, base, out);
    else out.push(path.slice(base.length + 1).replace(/\\/g, "/"));
  }
  return out;
}

function mythener() {
  const mergedPullRequests = Number(run("gh", ["api", `search/issues?q=repo:${REPO}+is:pr+is:merged&per_page=1`, "--jq", ".total_count"]));
  const branch = run("gh", ["api", `repos/${REPO}`, "--jq", ".default_branch"]);
  // One commit per page: the number of the last page is the number of commits.
  const headers = run("gh", ["api", "-i", `repos/${REPO}/commits?sha=${branch}&per_page=1`]);
  const commits = Number(/[?&]page=(\d+)>; rel="last"/.exec(headers)?.[1]);

  const work = mkdtempSync(join(tmpdir(), "facts-"));
  try {
    run("gh", ["repo", "clone", REPO, work, "--", "--depth", "1", "--single-branch", "--branch", branch, "--quiet"]);
    const files = walk(work);
    const testFiles = files.filter((f) => /\.(test|spec)\.(m?js|ts|tsx|jsx)$/.test(f));
    const tests = testFiles.reduce((sum, f) => sum + (readFileSync(join(work, f), "utf8").match(/^\s*(test|it)(\.[a-z]+)?\(/gm) ?? []).length, 0);
    return {
      mergedPullRequests,
      commits,
      tests,
      testFiles: testFiles.length,
      releaseNotes: files.filter((f) => f.startsWith("release-notes/")).length,
      backendModules: files.filter((f) => /^cloud\/[^/]+\.mjs$/.test(f) && !f.includes(".test.")).length,
      schemas: files.filter((f) => /^cloud\/.*\.sql$/.test(f)).length,
    };
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** The courses listed on the site: the entries of `training` in site.ts, each of which has one `issuer`. */
function training() {
  const source = readFileSync(join(root, "src", "content", "site.ts"), "utf8");
  const list = source.slice(source.indexOf("export const training"));
  return { courses: (list.slice(0, list.indexOf("\n];")).match(/^\s*issuer: "/gm) ?? []).length };
}

const before = JSON.parse(readFileSync(target, "utf8"));
const now = { mythener: mythener(), training: training() };

for (const [group, values] of Object.entries(now)) {
  for (const [key, value] of Object.entries(values)) {
    if (!Number.isInteger(value) || value <= 0) throw new Error(`${group}.${key} came back as ${value}: nothing written`);
    // These only ever grow. A drop means the count went wrong, not the work.
    if (value < before[group]?.[key]) throw new Error(`${group}.${key} fell from ${before[group][key]} to ${value}: nothing written`);
  }
}

const changes = [];
for (const [group, values] of Object.entries(now)) {
  for (const [key, value] of Object.entries(values)) {
    if (before[group]?.[key] !== value) changes.push(`${group}.${key}: ${before[group]?.[key] ?? "none"} -> ${value}`);
  }
}

if (!changes.length) {
  console.log(`No change since ${before.asOf}.`);
} else {
  console.log(changes.join("\n"));
  if (!check) {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
    writeFileSync(target, `${JSON.stringify({ asOf: today, ...now }, null, 2)}\n`);
    console.log(`Wrote src/content/facts.json, as of ${today}.`);
  }
}
