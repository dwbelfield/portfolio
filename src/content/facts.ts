import measured from "./facts.json";

/**
 * The figures that keep moving while the work goes on, in the form the pages
 * print them. `facts.json` holds the raw counts and the day they were taken;
 * `scripts/refresh-facts.mjs` measures them again and rewrites that file, and
 * `scripts/update-resumes.py` puts the same counts into the resumes. Nothing
 * else on the site states these numbers, so one refresh moves them all.
 *
 * Milestones are history and are written out where they are told: 524 pull
 * requests in the first four weeks, 1,087 in the ten weeks to launch. Only
 * figures that mean "to date" come from here.
 */
const m = measured.mythener;
const n = (value: number) => value.toLocaleString("en-US");
const floorTo = (value: number, step: number) => Math.floor(value / step) * step;

export const facts = {
  /** The day the counts were taken, as "December 2026". */
  asOf: new Date(`${measured.asOf}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
  mythener: {
    /** Pull requests merged to date: the number, and as text ("1,116"). */
    prsValue: m.mergedPullRequests,
    prs: n(m.mergedPullRequests),
    commits: n(m.commits),
    /** Automated tests, rounded down to the hundred: say "about" before it. */
    testsValue: floorTo(m.tests, 100),
    tests: n(floorTo(m.tests, 100)),
    testFiles: n(m.testFiles),
    releaseNotes: n(m.releaseNotes),
  },
};
