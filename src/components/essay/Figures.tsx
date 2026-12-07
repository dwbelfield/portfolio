import type { FigureId } from "@/content/blog";
import Schematic, { type SchematicId } from "@/components/Schematic";

/**
 * The graphics an essay can place between its paragraphs, by id
 * (content/blog). Each is a plain card that sets out what the paragraph
 * beside it says: bars and columns to compare sizes, two cards side by side
 * to compare choices, numbered steps, a short flow, a grid of days, a share
 * out of a hundred, areas to scale, and a status board. White and steel, with
 * amber only on the mark that carries the point. The wording comes from the
 * essay; where a figure shows numbers, its note names the source.
 *
 * Motion is in globals.css: a figure with the class `fig` draws its bars,
 * columns and cells in as it scrolls into view (`fig-bar`, `fig-col`,
 * `fig-pop`, `fig-fade`, `fig-wipe`, each delayed by `--d`), and `fig-pulse` marks blink
 * slowly. Without scroll-driven animation, or with reduced motion, every
 * figure is simply drawn finished.
 */

const CARD = "my-8 rounded-2xl bg-[#1b2025] p-6 md:my-10";
const TITLE = "text-lg font-medium text-fg";
const LABEL = "text-[13px] uppercase tracking-[0.08em]";
const NOTE = "mt-5 text-[13px] leading-[1.5] text-[#7F8B95]";

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
/** How late a mark draws in, as a share of the figure's way into view. */
const late = (percent: number): Vars => ({ "--d": `${percent}%` });

/** Words with **the point** brightened, as in the essay's own paragraphs. */
const bright = (text: string, on: string) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") ? (
      <strong key={i} className={`font-medium ${on}`}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );

type Post = {
  /** Two or three letters for the round mark beside the name. */
  mark: string;
  name: string;
  /** Who they are, when the name alone does not say. */
  role?: string;
  handle: string;
  date: string;
  /** The post's words, a paragraph each; **words** are brightened. */
  text: string[];
  /** What the post carries with it: an advisory, or the post it quotes. */
  attached: { kind: string; title: string; text?: string };
  /** How far it had travelled when it was read. */
  reach?: string;
  href?: string;
};

/**
 * Posts from X, set in the page's own type instead of pasted in as screenshots: who said it, what they said,
 * what they attached, and a link to the post itself.
 */
function Posts({ posts, note }: { posts: Post[]; note?: string }) {
  return (
    <figure className="my-8 md:my-10">
      <div className="grid gap-4 md:grid-cols-2">
        {posts.map((p) => (
          <blockquote key={p.handle} cite={p.href} className="flex flex-col rounded-2xl bg-[#1b2025] p-6">
            <footer className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2A3239] text-[12px] font-medium tracking-[0.04em] text-[#C9D1D8] ring-1 ring-white/10">
                {p.mark}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[15px]">
                  <cite className="font-medium not-italic text-fg">{p.name}</cite>
                  {p.role && <span className="ml-2 text-[13px] text-[#7F8B95]">{p.role}</span>}
                </span>
                <span className="mt-1 block truncate text-[13px] text-[#7F8B95]">
                  {p.handle} · {p.date}
                </span>
              </span>
            </footer>
            <div className="mt-5 flex flex-col gap-3 text-[17px] leading-[1.5] text-[#A9B4BD]">
              {p.text.map((t) => (
                <p key={t}>{bright(t, "text-fg")}</p>
              ))}
            </div>
            <div className="mt-auto pt-6">
            <div className="rounded-xl border border-white/[0.08] bg-[#12161a] p-4">
              <p className={`${LABEL} text-[#7F8B95]`}>{p.attached.kind}</p>
              <p className="mt-2 text-[15px] font-medium leading-snug text-fg">{p.attached.title}</p>
              {p.attached.text && <p className="mt-2 text-sm leading-[1.5] text-[#9AA6B0]">{p.attached.text}</p>}
            </div>
            <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-5 text-[13px] text-[#7F8B95]">
              <span>{p.reach}</span>
              {p.href && (
                <a href={p.href} target="_blank" rel="noreferrer" className="text-[#C9D1D8] underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg hover:decoration-white/70">
                  Read it on X<span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </p>
            </div>
          </blockquote>
        ))}
      </div>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** A line from the book the essay is arguing with, set large, with where it comes from underneath. */
function Quote({ text, by, from }: { text: string; by: string; from: string }) {
  return (
    <figure className="my-10 border-l-2 border-accent pl-6 md:my-12 md:pl-8">
      <blockquote className="home-display text-[1.375rem] font-medium leading-[1.3] text-fg md:text-[1.75rem]">“{text}”</blockquote>
      <figcaption className="mt-4 text-[13px] leading-[1.5] text-[#7F8B95]">
        <span className="text-[#C9D1D8]">{by}</span> · {from}
      </figcaption>
    </figure>
  );
}

/** Two or three numbers that carry a paragraph, set large, each with a line saying what it counts. One may be amber. */
function Stats({ title, stats, note }: { title: string; stats: { value: string; text: string; key?: boolean }[]; note?: string }) {
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <dl className={`mt-6 grid gap-x-8 gap-y-6 ${stats.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {stats.map((s, i) => (
          <div key={s.text} className="fig-fade flex flex-col-reverse justify-end gap-2 border-t border-white/[0.1] pt-4" style={late(i * 12)}>
            <dt className="text-sm leading-[1.5] text-[#9AA6B0]">{s.text}</dt>
            <dd className={`home-display text-[2.5rem] font-medium leading-none tabular-nums md:text-[2.75rem] ${s.key ? "text-accent" : "text-fg"}`}>{s.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** Dated entries down a line, each with what became of it. The last may be amber: where things stand now. */
function Ledger({ title, rows, note }: { title: string; rows: { when: string; what: string; then: string; key?: boolean }[]; note?: string }) {
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <ol className="mt-6">
        {rows.map((r, i) => (
          <li key={r.when + r.what} className="fig-fade grid grid-cols-[3.25rem_1.25rem_minmax(0,1fr)] gap-x-2 sm:grid-cols-[4rem_1.5rem_minmax(0,1fr)]" style={late(i * 8)}>
            <span className="pt-0.5 text-sm tabular-nums text-[#7F8B95]">{r.when}</span>
            <span aria-hidden="true" className="relative flex justify-center">
              {i < rows.length - 1 && <span className="absolute bottom-0 top-3 w-px bg-white/[0.12]" />}
              <span className={`relative mt-[7px] block h-2.5 w-2.5 rounded-full ${r.key ? "fig-pulse bg-accent" : "bg-[#5B6772]"}`} />
            </span>
            <span className="pb-5 text-[15px] leading-snug">
              <span className={`block font-medium ${r.key ? "text-accent" : "text-fg"}`}>{r.what}</span>
              <span className="mt-1 block text-sm leading-[1.5] text-[#9AA6B0]">{r.then}</span>
            </span>
          </li>
        ))}
      </ol>
      {note && <p className="mt-1 text-[13px] leading-[1.5] text-[#7F8B95]">{note}</p>}
    </figure>
  );
}

/** Line schematics inside the essay, on the same dark panel as the one in its header: one, or two to compare, each with a line underneath. */
function Scenes({ scenes, note }: { scenes: { art: SchematicId; title: string; text: string }[]; note?: string }) {
  return (
    <figure className="my-8 md:my-10">
      <div className={`grid gap-4 ${scenes.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {scenes.map((s) => (
          <div key={s.art} className="overflow-hidden rounded-2xl bg-[#171b1f]">
            <div className="flex justify-center px-4 pt-4">
              <Schematic id={s.art} className={scenes.length > 1 ? "max-w-[360px]" : "max-w-[440px]"} />
            </div>
            <p className="p-6 pt-1">
              <span className={`${TITLE} block`}>{s.title}</span>
              <span className="mt-2 block text-[15px] leading-[1.55] text-[#9AA6B0]">{s.text}</span>
            </p>
          </div>
        ))}
      </div>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/**
 * A climb drawn as a staircase: each result a step, rising to the right, and the summit above them as a dashed,
 * amber outline because no one has stood on it yet.
 */
function Climb({ title, steps, summit, note }: { title: string; steps: { label: string; by: string }[]; summit: { label: string; text: string }; note?: string }) {
  const rise = 100 / (steps.length + 1);
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <ol className="mt-6 flex flex-col-reverse gap-2.5" aria-label="From the first step up to the summit">
        {steps.map((s, i) => (
          <li key={s.label} className="fig-fade" style={{ marginLeft: `${i * rise * 0.55}%`, ...late(i * 10) }}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-lg bg-[#2A3239] px-4 py-2.5">
              <span className="text-[15px] font-medium text-fg">{s.label}</span>
              <span className="text-[13px] text-[#9AA6B0]">{s.by}</span>
            </span>
          </li>
        ))}
        <li className="fig-fade" style={{ marginLeft: `${steps.length * rise * 0.55}%`, ...late(steps.length * 10) }}>
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-lg border border-dashed border-accent px-4 py-2.5">
            <span className="text-[15px] font-medium text-accent">{summit.label}</span>
            <span className="text-[13px] text-[#9AA6B0]">{summit.text}</span>
          </span>
        </li>
      </ol>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** Bars to compare sizes: steel for the rest, amber for the one that matters. */
function Bars({ title, rows, note }: { title: string; rows: { label: string; value: string; width: number; result?: boolean }[]; note?: string }) {
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <dl className="mt-5 flex flex-col gap-3.5">
        {rows.map((r, i) => (
          <div key={r.label} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] items-center gap-4 text-sm md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_7.5rem]">
            <dt className="text-[#9AA6B0]">{r.label}</dt>
            <span aria-hidden="true" className="block h-6">
              <span className={`fig-bar block h-full min-w-2 rounded-md ${r.result ? "bg-accent" : "bg-[#3A444D]"}`} style={{ width: `${r.width}%`, ...late(i * 12) }} />
            </span>
            <dd className="text-right text-sm tabular-nums text-[#9AA6B0]">{r.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** Two cards side by side: one outlined, one filled, each a short list. */
function Compare({ left, right }: { left: { label: string; items: string[]; foot?: string }; right: { label: string; items: string[]; foot?: string } }) {
  const list = (items: string[], dark: boolean) => (
    <ul className="mt-4 flex flex-col gap-2.5">
      {items.map((t) => (
        <li key={t} className={`text-[17px] font-medium leading-snug ${dark ? "text-[#111315]" : "text-fg"}`}>
          {t}
        </li>
      ))}
    </ul>
  );
  return (
    <figure className="my-8 grid gap-4 sm:grid-cols-2 md:my-10">
      <div className="rounded-2xl border border-white/[0.12] bg-[#0f1215] p-6">
        <p className={`${LABEL} text-[#7F8B95]`}>{left.label}</p>
        {list(left.items, false)}
        {left.foot && <p className="mt-4 text-sm leading-[1.55] text-[#9AA6B0]">{left.foot}</p>}
      </div>
      <div className="rounded-2xl bg-[#E6E9EC] p-6">
        <p className={`${LABEL} text-[#4A555F]`}>{right.label}</p>
        {list(right.items, true)}
        {right.foot && <p className="mt-4 text-sm leading-[1.55] text-[#303A42]">{right.foot}</p>}
      </div>
    </figure>
  );
}

/** Two plans as numbered steps, each ending where it leads. An unknown step is a dashed blank. */
function Steps({ plans }: { plans: { label: string; steps: (string | null)[]; end: string; known: boolean }[] }) {
  return (
    <figure className={`${CARD} grid gap-8 sm:grid-cols-2 sm:gap-10`}>
      {plans.map((p) => (
        <div key={p.label}>
          <p className={`${LABEL} text-[#7F8B95]`}>{p.label}</p>
          <ol className="mt-4 flex flex-col gap-2.5">
            {p.steps.map((s, i) => (
              <li key={i} className={`flex items-center gap-4 rounded-2xl px-4 py-3 text-[15px] ${s ? "bg-[#262d34] text-fg" : "border border-dashed border-white/15 text-[#7F8B95]"}`}>
                <span className="tabular-nums text-[#7F8B95]">{String(i + 1).padStart(2, "0")}</span>
                {s ?? "?"}
              </li>
            ))}
          </ol>
          <p className={`mt-4 border-l-2 pl-4 text-[15px] font-medium leading-snug ${p.known ? "border-accent text-fg" : "border-white/20 text-[#9AA6B0]"}`}>{p.end}</p>
        </div>
      ))}
    </figure>
  );
}

/** A short flow: boxes in a row, the middle one filled. */
function Flow({ title, steps, note }: { title: string; steps: { text: string; sub?: string; key?: boolean }[]; note?: string }) {
  return (
    <figure className={CARD}>
      <figcaption className={TITLE}>{title}</figcaption>
      <ol className="mt-6 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1.2fr_auto_1fr] md:gap-4">
        {steps.map((s, i) => (
          <li key={s.text} className="contents">
            {i > 0 && (
              <span aria-hidden="true" className="flex items-center justify-center text-[#7F8B95] max-md:rotate-90">
                →
              </span>
            )}
            <span className={`flex flex-col justify-center rounded-2xl px-5 py-4 ${s.key ? "bg-[#E6E9EC] text-[#111315]" : "border border-white/10 text-fg"}`}>
              <span className="home-display text-lg font-medium leading-snug">{s.text}</span>
              {s.sub && <span className={`mt-1.5 text-[14px] leading-snug ${s.key ? "text-[#303A42]" : "text-[#9AA6B0]"}`}>{s.sub}</span>}
            </span>
          </li>
        ))}
      </ol>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** Numbered cards for a short list of things of equal weight. */
function Numbered({ title, items }: { title: string; items: string[] }) {
  return (
    <figure className="my-8 md:my-10">
      <figcaption className="home-display text-[1.4rem] font-medium">{title}</figcaption>
      <ol className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {items.map((t, i) => (
          <li key={t} className="flex flex-col gap-3 rounded-2xl bg-[#1b2025] p-5">
            <span className="text-[13px] tabular-nums text-[#7F8B95]">{String(i + 1).padStart(2, "0")}</span>
            <span className="text-[15px] font-medium leading-snug md:text-base">{t}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/**
 * Two amounts as squares whose areas are to scale, each holding the same small amber mark: the thing that
 * stays the same size however large the square grows. `ratio` is how many times larger the second area is.
 */
function Areas({ title, small, large, ratio, mark, note }: { title: string; small: string; large: string; ratio: number; mark: string; note?: string }) {
  const side = Math.sqrt(ratio);
  const square = (k: number, label: string, scale: string) => (
    <div className="flex flex-col gap-3">
      <span
        aria-hidden="true"
        className="relative block rounded-[3px] border border-[#5B6772] bg-[#12161a] bg-[radial-gradient(#3A444D_1px,transparent_1.3px)] [background-size:7px_7px]"
        style={{ width: `calc(var(--u) * ${k})`, height: `calc(var(--u) * ${k})` }}
      >
        <span className="fig-pulse absolute bottom-[5px] left-[5px] block h-[7px] w-[7px] rounded-[1px] bg-accent" />
      </span>
      <span className="text-sm leading-snug text-[#9AA6B0]">
        <span className="block font-medium text-fg">{label}</span>
        {scale}
      </span>
    </div>
  );
  return (
    <figure className={CARD}>
      <figcaption className={TITLE}>{title}</figcaption>
      <div className="mt-6 flex items-end gap-5 [--u:32px] sm:gap-10 sm:[--u:46px]">
        {square(1, small, "Training data")}
        {square(side, large, `More than ${ratio} times the training data`)}
        <p className="mb-1 hidden max-w-[11rem] self-center text-sm leading-[1.5] text-[#9AA6B0] md:block">
          <span className="home-display block text-[2rem] font-medium leading-none text-fg">{mark}</span>
          <span className="mt-2 flex items-center gap-2">
            <span aria-hidden="true" className="block h-[7px] w-[7px] shrink-0 rounded-[1px] bg-accent" />
            poisoned documents, in both
          </span>
        </p>
      </div>
      <p className="mt-5 text-sm text-[#9AA6B0] md:hidden">
        <span aria-hidden="true" className="mr-2 inline-block h-[7px] w-[7px] rounded-[1px] bg-accent" />
        <span className="font-medium text-fg">{mark}</span> poisoned documents, in both
      </p>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/**
 * A long stretch of days as a grid of squares, one square a day, with the first few in amber: a short time
 * set inside a long one, to scale. The two times are also written out above the grid.
 */
function Days({ title, long, short, days, lit, note }: { title: string; long: { value: string; text: string }; short: { value: string; text: string }; days: number; lit: number; note?: string }) {
  const pitch = 8;
  const size = 6;
  const whole = Math.floor(lit);
  const part = lit - whole;
  const stat = (s: { value: string; text: string }, amber: boolean) => (
    <p className="max-w-[17rem] text-sm leading-[1.5] text-[#9AA6B0]">
      <span className="home-display flex items-center gap-2.5 text-[2rem] font-medium leading-none text-fg">
        <span aria-hidden="true" className={`block h-2.5 w-2.5 shrink-0 rounded-[2px] ${amber ? "fig-pulse bg-accent" : "bg-[#4A555F]"}`} />
        {s.value}
      </span>
      <span className="mt-2 block">{s.text}</span>
    </p>
  );
  /** The grid at a given width in squares: full rows, then whatever days are left over on a last short row. */
  const grid = (cols: number, show: string) => {
    const full = Math.floor(days / cols);
    const rest = days % cols;
    const id = `fig-day-${cols}`;
    return (
      <svg viewBox={`-3 -3 ${cols * pitch + 4} ${(full + (rest ? 1 : 0)) * pitch + 4}`} aria-hidden="true" className={`mt-6 h-auto w-full ${show}`} fill="none">
        <defs>
          <pattern id={id} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
            <rect width={size} height={size} rx="1" fill="#3A444D" />
          </pattern>
        </defs>
        <g className="fig-wipe">
          <rect width={cols * pitch} height={full * pitch} fill={`url(#${id})`} />
          {rest > 0 && <rect y={full * pitch} width={rest * pitch} height={pitch} fill={`url(#${id})`} />}
        </g>
        {Array.from({ length: whole }, (_, i) => (
          <rect key={i} x={i * pitch} width={size} height={size} rx="1" className="fill-accent" />
        ))}
        {part > 0 && <rect x={whole * pitch} width={size * part} height={size} rx="1" className="fill-accent" />}
        {/* A ring round the amber days, so they can be found. */}
        <rect className="fig-pulse stroke-accent" x={-2} y={-2} width={Math.ceil(lit) * pitch + 2} height={size + 4} rx="2.5" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  };
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <div className="mt-6 flex flex-wrap gap-x-12 gap-y-5">
        {stat(long, false)}
        {stat(short, true)}
      </div>
      {/* Wide on a wide screen, narrower and taller on a phone, so the squares stay large enough to see. */}
      {grid(73, "hidden sm:block")}
      {grid(37, "block sm:hidden")}
      <p className="mt-3 text-[13px] text-[#9AA6B0]">Each square is one day.</p>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** A share out of a hundred, as a ten by ten grid with that many squares in amber, beside the number itself. */
function Share({ title, percent, text, aside, note }: { title: string; percent: number; text: string; aside?: { value: string; text: string }; note?: string }) {
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <div className="mt-6 flex flex-col gap-7 sm:flex-row sm:items-center sm:gap-10">
        <span aria-hidden="true" className="grid w-[170px] shrink-0 grid-cols-10 gap-[3px]">
          {Array.from({ length: 100 }, (_, i) => (
            <span key={i} className={`aspect-square rounded-[2px] ${i < percent ? "fig-pop bg-accent" : "bg-[#3A444D]"}`} style={i < percent ? late(i) : undefined} />
          ))}
        </span>
        <div className="text-[15px] leading-[1.5] text-[#9AA6B0]">
          <p>
            <span className="home-display block text-[3.25rem] font-medium leading-none text-fg">{percent}%</span>
            <span className="mt-3 block max-w-[24rem]">{text}</span>
          </p>
          {aside && (
            <p className="mt-5 max-w-[24rem] border-t border-white/[0.08] pt-4">
              <span className="font-medium text-fg">{aside.value}</span> {aside.text}
            </p>
          )}
        </div>
      </div>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/**
 * Counts over time as columns: steel, with the last one in amber. `groups` names the stretches along the
 * bottom, `marker` draws a dashed line before one column with a note beside it, and each column shows its own
 * figure when pointed at. The same numbers are in a table for screen readers.
 */
function Columns({
  title,
  unit,
  data,
  groups,
  ceiling,
  ticks,
  marker,
  note,
}: {
  title: string;
  unit: string;
  data: { label: string; value: number }[];
  groups: { label: string; span: number }[];
  ceiling: number;
  ticks: number[];
  marker?: { before: number; date: string; text: string };
  note?: string;
}) {
  const n = data.length;
  const share = (v: number) => `${(v / ceiling) * 100}%`;
  const number = (v: number) => v.toLocaleString("en-US");
  const direct = "pointer-events-none absolute mb-1.5 text-[12px] tabular-nums leading-none text-fg";
  return (
    <figure className={`${CARD} fig`}>
      <figcaption className={TITLE}>{title}</figcaption>
      <div aria-hidden="true" className="mt-10 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div className="relative h-[190px] w-9 md:h-[230px]">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 text-[11px] tabular-nums leading-none text-[#7F8B95]" style={{ bottom: share(t) }}>
              {t === 0 ? "0" : `${t / 1000}k`}
            </span>
          ))}
        </div>
        <div className="relative h-[190px] md:h-[230px]">
          {ticks.map((t) => (
            <span key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-white/20" : "border-white/[0.07]"}`} style={{ bottom: share(t) }} />
          ))}
          {marker && (
            <span className="absolute inset-y-0 border-l border-dashed border-[#8E9AA4]" style={{ left: `calc(${(marker.before / n) * 100}% - 1px)` }}>
              <span className="absolute right-full top-0 mr-1 block w-max max-w-[8.5rem] bg-[#1b2025] px-1.5 pb-1 text-right text-[12px] leading-[1.35] text-[#9AA6B0] sm:max-w-[13rem]">
                <span className="block font-medium text-fg">{marker.date}</span>
                {marker.text}
              </span>
            </span>
          )}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d, i) => {
              const last = i === n - 1;
              return (
                <span key={d.label} className="group relative flex h-full flex-1 items-end">
                  <span
                    className={`fig-col block w-full rounded-t-[3px] ${last ? "bg-accent" : "bg-[#4A555F] group-hover:bg-[#8E9AA4]"}`}
                    style={{ height: share(d.value), ...late(i * 2) }}
                  />
                  {i === 0 && (
                    <span className={`${direct} fig-fade left-0`} style={{ bottom: share(d.value), ...late(10) }}>
                      {number(d.value)}
                    </span>
                  )}
                  {last && (
                    <span className={`${direct} fig-fade right-0`} style={{ bottom: share(d.value), ...late(i * 2) }}>
                      {number(d.value)}
                    </span>
                  )}
                  <span
                    className={`pointer-events-none absolute z-10 mb-1.5 hidden whitespace-nowrap rounded-md bg-[#0f1215] px-2 py-1.5 text-[12px] leading-none text-[#9AA6B0] shadow-lg ring-1 ring-white/10 group-hover:block ${i < n / 2 ? "left-0" : "right-0"}`}
                    style={{ bottom: share(d.value) }}
                  >
                    {d.label} <span className="ml-1 font-medium tabular-nums text-fg">{number(d.value)}</span>
                  </span>
                </span>
              );
            })}
          </div>
        </div>
        <span />
        <div className="mt-2 flex gap-[2px] text-[12px] text-[#7F8B95]">
          {groups.map((g) => (
            <span key={g.label} className="border-t border-white/[0.12] pt-1.5" style={{ flexGrow: g.span, flexBasis: 0 }}>
              {g.label}
            </span>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">{unit}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{number(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/**
 * A status board: systems down the side, stages across the top, and a dot in each cell. A grey dot is a system
 * working; an amber one, with a word for what went wrong, is a system that is not. Read left to right, the
 * amber spreads. It is a picture of a scenario, not a chart of data.
 */
function Board({ title, lede, stages, rows, note }: { title: string; lede: string; stages: { text: string; sub: string }[]; rows: { system: string; wrong: (string | null)[] }[]; note?: string }) {
  return (
    <figure className={CARD}>
      <figcaption>
        <span className={`block ${TITLE}`}>{title}</span>
        <span className="mt-1.5 block text-sm leading-[1.5] text-[#9AA6B0]">{lede}</span>
      </figcaption>
      <table className="mt-6 w-full table-fixed border-collapse text-left text-[13px] sm:text-sm">
        <colgroup>
          <col className="w-[34%] sm:w-[28%]" />
          {stages.map((s) => (
            <col key={s.text} />
          ))}
        </colgroup>
        <thead>
          <tr className="align-top">
            <td />
            {stages.map((s, i) => (
              <th key={s.text} scope="col" className="pb-3 pl-2 font-normal sm:pl-4">
                <span className="block text-[12px] tabular-nums text-[#7F8B95]">{String(i + 1).padStart(2, "0")}</span>
                <span className="home-display mt-1 block text-[14px] font-medium leading-snug text-fg sm:text-base">{s.text}</span>
                <span className="mt-1 hidden text-[13px] leading-snug text-[#9AA6B0] sm:block">{s.sub}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, j) => (
            <tr key={r.system} className="border-t border-white/[0.07]">
              <th scope="row" className="py-2.5 pr-2 font-normal leading-snug text-[#C9D0D6]">
                {r.system}
              </th>
              {r.wrong.map((w, i) => (
                <td key={i} className="py-2.5 pl-2 sm:pl-4">
                  <span className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`block h-2.5 w-2.5 shrink-0 rounded-full ${w ? "fig-pulse bg-accent" : "bg-[#4A555F]"}`}
                      style={w ? ({ "--i": (j * 3 + i * 5) % 7 } as Vars) : undefined}
                    />
                    <span className={w ? "leading-snug text-fg max-sm:sr-only" : "sr-only"}>{w ?? "Working"}</span>
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-white/20">
            <th scope="row" className="pt-3 font-normal text-[#7F8B95]">
              Going wrong
            </th>
            {stages.map((s, i) => (
              <td key={s.text} className="pl-2 pt-3 font-medium tabular-nums text-fg sm:pl-4">
                {rows.filter((r) => r.wrong[i]).length} of {rows.length}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      <p className="mt-5 flex flex-wrap gap-x-6 gap-y-1.5 text-[13px] text-[#9AA6B0]">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="block h-2.5 w-2.5 rounded-full bg-[#4A555F]" />
          Working
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="block h-2.5 w-2.5 rounded-full bg-accent" />
          Going wrong
        </span>
      </p>
      {note && <p className={NOTE}>{note}</p>}
    </figure>
  );
}

/** New CVE records published each month, January 2025 to November 2026 (Epoch AI, from the CVE Program's list). */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CVES = [4249, 3671, 3993, 4028, 3977, 3672, 3725, 3498, 4312, 4235, 3009, 5432, 4275, 4417, 5923, 5650, 6824, 7815, 9757, 12252, 14923, 17001, 17224].map((value, i) => ({
  label: `${MONTHS[i % 12]} ${2025 + Math.floor(i / 12)}`,
  value,
}));

const FIGURES: Record<FigureId, () => React.ReactElement> = {
  door: () => (
    <Compare
      left={{ label: "Kept outside", items: ["Photos", "Screens", "Additives"], foot: "A little discipline and a rule at the door could keep each one there." }}
      right={{ label: "Coming in the back door", items: ["The helpful tutor", "The digital companion", "The patient voice"], foot: "Baked into every app, system, or product." }}
    />
  ),
  playbook: () => (
    <Steps
      plans={[
        {
          label: "My parents’ playbook",
          steps: ["A good school district", "A few years in uniform", "A trade or a degree"],
          end: "A reasonably successful middle-class life.",
          known: true,
        },
        { label: "My sons’ playbook", steps: [null, null, null], end: "I can’t see where any path ends.", known: false },
      ]}
    />
  ),
  cheats: () => (
    <Compare
      left={{ label: "Cheat codes on", items: ["Unlimited power", "Great for twenty minutes", "No achievements"], foot: "You stop playing because it stopped meaning anything." }}
      right={{ label: "Cheat codes off", items: ["The boss you can’t beat yet", "The level you have to grind", "Achievements"], foot: "A game is only worth playing because of its limits." }}
    />
  ),
  growth: () => (
    <Bars
      title="$1,000 at birth, never touched, at age 65"
      rows={[
        { label: "At 5% a year", value: "$23,840", width: 4.9 },
        { label: "At 7% a year", value: "$81,273", width: 16.6 },
        { label: "At 10% a year", value: "$490,371", width: 100, result: true },
      ]}
      note="Plain compounding, not a forecast. At 18, the 10% line stands at $5,560."
    />
  ),
  filter: () => (
    <Flow
      title="The Great Filter"
      steps={[
        { text: "A civilization on its home world" },
        { text: "The Great Filter", sub: "Ours may be finding purpose through discipline.", key: true },
        { text: "Life among the stars" },
      ]}
    />
  ),
  distance: () => (
    <Bars
      title="How far the last frontier is"
      rows={[
        { label: "The Moon", value: "384,400 km", width: 0.7 },
        { label: "Mars, at its closest", value: "54.6 million km", width: 100, result: true },
      ]}
      note="About 142 times as far."
    />
  ),
  verify: () => (
    <Compare
      left={{ label: "July 2026", items: ["A researcher coaxes the model", "Humans check the result", "Several hundred hours"], foot: "People found the answer and people verified it." }}
      right={{ label: "November 2026", items: ["Models credited with the find", "AI writes the proofs", "A machine checks 500+ pages"], foot: "The question left for people: did it check the right thing?" }}
    />
  ),
  principles: () => (
    <Numbered
      title="Five principles for frontier AI law"
      items={["Risk assessments", "Mandatory testing that can block releases", "Embedded evaluators", "A 60–90 day wait before a model builds its successor", "An agency to block models past thresholds"]}
    />
  ),
  poison: () => (
    <Areas
      title="Poisoned documents needed to plant a backdoor"
      small="600M-parameter model"
      large="13B-parameter model"
      ratio={20}
      mark="250"
      note="The squares are drawn to scale; the amber mark is drawn far larger than 250 documents would be, so it can be seen. Anthropic, UK AI Security Institute and Alan Turing Institute, October 2025."
    />
  ),
  coup: () => (
    <Board
      title="How a silent coup would look from the outside"
      lede="Eight everyday systems, all quietly running on the same cheap, poisoned models."
      stages={[
        { text: "Nothing happens", sub: "Cheap models spread." },
        { text: "Small glitches", sub: "Written off as software bugs." },
        { text: "One morning", sub: "Nothing can be trusted." },
      ]}
      rows={[
        { system: "Banking app", wrong: [null, null, "Untrusted"] },
        { system: "School AI tutors", wrong: [null, null, "Untrusted"] },
        { system: "Utility billing", wrong: [null, null, "Untrusted"] },
        { system: "Power grid", wrong: [null, "Odd outages", "Flickers"] },
        { system: "Hospital systems", wrong: [null, "Glitches", "Untrusted"] },
        { system: "Stock exchange", wrong: [null, "Unexplained halt", "Untrusted"] },
        { system: "Card payments", wrong: [null, null, "Declines"] },
        { system: "Newsrooms", wrong: [null, null, "Can’t agree"] },
      ]}
      note="A picture of the scenario in this essay, not a measurement."
    />
  ),
  checking: () => (
    <Bars
      title="AES: checking the answer took longer than finding it"
      rows={[
        { label: "Model conceives the idea", value: "1 week", width: 25 },
        { label: "Two researchers confirm it", value: "Nearly a month", width: 100, result: true },
      ]}
      note="Before that, researchers spent several hundred hours learning enough cryptography to check the claim at all. Anthropic, July 2026."
    />
  ),
  hawk: () => (
    <Days
      title="HAWK: two years of review, then 60 hours"
      long={{ value: "2 years", text: "HAWK survived two rounds of expert human review." }}
      short={{ value: "60 hours", text: "A model improved the best-known attack on it." }}
      days={730}
      lit={2.5}
      note="Calendar time beside working time: the reviewers were not on HAWK every day of those two years. Anthropic, July 2026."
    />
  ),
  openshare: () => (
    <Share
      title="Whose open models the world downloads"
      percent={41}
      text="of model downloads on Hugging Face in the past year went to models built in China, the largest share of any country."
      aside={{ value: "180,000+", text: "models have been derived from Alibaba’s Qwen alone." }}
      note="Hugging Face, State of Open Source: Spring 2026 for downloads, Fall 2026 for Qwen."
    />
  ),
  cves: () => (
    <Columns
      title="New software vulnerabilities published each month"
      unit="New CVE records"
      data={CVES}
      groups={[
        { label: "2025", span: 12 },
        { label: "2026", span: 11 },
      ]}
      ceiling={18000}
      ticks={[0, 5000, 10000, 15000]}
      marker={{ before: 15, date: "7 April 2026", text: "Claude Mythos Preview announced" }}
      note="New CVE records by month of publication, January 2025 to November 2026. Epoch AI, from the CVE Program’s list, read 2 December 2026. Epoch notes that the jump coincided with the announcement; the chart cannot show cause."
    />
  ),
  warnings: () => (
    <Posts
      posts={[
        {
          mark: "NSA",
          name: "NSA Cyber",
          handle: "@NSACyber",
          date: "December 2, 2026",
          text: [
            "**All partners & vendors should implement PQC mitigations now.** Understanding cryptographic dependencies and risk of vulnerabilities in their supply chain will make the coming transition seamless.",
            "Ask questions, verify PQC readiness, update crypto mechanisms, and follow standards.",
          ],
          attached: { kind: "NSA cybersecurity advisory", title: "Immediate Actions to Push Toward Post-Quantum" },
          reach: "1.4M views",
          href: "https://x.com/NSACyber/status/2128214519084163363",
        },
        {
          mark: "MP",
          name: "Matthew Prince",
          role: "Cloudflare’s CEO",
          handle: "@eastdakota",
          date: "December 2, 2026",
          text: [
            "**Do not ignore this. Do not underestimate it.** Yes, we were briefed on something. Yes, it’s a big deal. No, we can’t give you all the details yet.",
            "But it is urgent to move encrypted systems to post-quantum (maybe more appropriately called post-AI) standards.",
          ],
          attached: {
            kind: "Quoting Cloudflare",
            title: "Joint statement on transition to post-quantum cryptography",
            text: "“We strongly support the guidance issued by the U.S. government … to accelerate the migration as soon as possible.”",
          },
          reach: "16M views",
          href: "https://x.com/eastdakota/status/2128329678633287903",
        },
      ]}
      note="Two posts on X, in their authors’ words. View counts as they stood when this essay was published."
    />
  ),
  climb: () => (
    <Climb
      title="The climb toward P≠NP"
      steps={[
        { label: "VP ≠ VNP", by: "OpenAI and Anthropic" },
        { label: "Matrix multiplication: ω = 9/4", by: "OpenAI" },
        { label: "A tight bound for the Fourier transform", by: "OpenAI" },
        { label: "QIP(2) = PSPACE", by: "Yupan Liu, with AI" },
        { label: "The Riemann Hypothesis", by: "Alpöge and Anthropic, in Lean" },
      ]}
      summit={{ label: "P ≠ NP", text: "Not yet" }}
      note="The results Scott Aaronson lists in “HOLY SHIT HOLY SHIT HOLY SHIT HOLY SHIT,” Shtetl-Optimized, November 2026. Most are the labs’ own claims, which Aaronson takes as correct unless shown otherwise. The order is ours, not a timeline."
    />
  ),
  glass: () => (
    <Scenes
      scenes={[
        { art: "panopticon", title: "One-way glass", text: "One guard sees every cell. No cell sees the guard." },
        { art: "panopticon-open", title: "A window", text: "The same building. Now every cell can see who is in the tower." },
      ]}
    />
  ),
  harvest: () => (
    <Flow
      title="Harvest now, decrypt later"
      steps={[
        { text: "Copied today", sub: "Encrypted traffic is collected and stored, unread." },
        { text: "Kept", sub: "Storage is cheap. The copy waits." },
        { text: "Opened later", sub: "When the math arrives, every old copy opens with it.", key: true },
      ]}
      note="“Adversaries are already collecting encrypted information to decrypt once the capabilities become available.” NSA, 2 December 2026. The name is NIST’s, from its transition plan, IR 8547, October 2026."
    />
  ),
  gygesline: () => <Quote text="…wherever any one thinks that he can safely be unjust, there he is unjust." by="Glaucon" from="Plato, Republic, Book II. Translated by Benjamin Jowett." />,
  control: () => (
    <Bars
      title="Americans who feel they have little or no control over the data collected about them"
      rows={[
        { label: "By the government", value: "79%", width: 79, result: true },
        { label: "By companies", value: "73%", width: 73 },
      ]}
      note="Pew Research Center, a survey of 5,101 U.S. adults, May 2023."
    />
  ),
  returns: () => (
    <Bars
      title="Estimated stock returns in 2023"
      rows={[
        { label: "Nancy Pelosi", value: "+65%", width: 100, result: true },
        { label: "Dan Crenshaw", value: "+38%", width: 58.5 },
        { label: "S&P 500", value: "+24%", width: 36.9 },
      ]}
      note="Unusual Whales’ estimates from members’ own disclosures, reported by Fortune, January 2024. For 2024 its estimate for Pelosi was 70.9% against the index’s 24.9%. Most members do worse: in 2025, 100 of 311 congressional portfolios beat the index."
    />
  ),
  stockact: () => (
    <Stats
      title="The STOCK Act: the rule, and the worst case of 2025"
      stats={[
        { value: "45 days", text: "to report a trade." },
        { value: "$200", text: "the usual fine for reporting late. It can be waived." },
        { value: "953 days", text: "the longest delay disclosed in 2025.", key: true },
      ]}
      note="Unusual Whales, Congress Trading Report 2025, which counted more than 1,200 late-disclosed trades by 40 politicians that year."
    />
  ),
  bills: () => (
    <Ledger
      title="Bills to stop members of Congress trading stocks"
      rows={[
        { when: "2020", what: "TRUST in Congress Act", then: "Sent to committee. No vote." },
        { when: "2021", what: "TRUST in Congress Act, again, and the Ban Conflicted Trading Act", then: "Sent to committee. No vote." },
        { when: "2022", what: "Ban Congressional Stock Trading Act", then: "Sent to committee. No vote." },
        { when: "2023", what: "TRUST in Congress Act, a third time, and the ETHICS Act", then: "The ETHICS Act cleared its committee in 2024 and never reached the floor." },
        { when: "2025", what: "HONEST Act", then: "Cleared its committee 8 to 7. Never reached the floor." },
        { when: "2026", what: "Stop Insider Trading Act", then: "Passed the House 232 to 198 in July. Blocked in the Senate in September, 53 to 47, short of the 60 it needed.", key: true },
      ]}
      note="Congress.gov bill records and Senate roll call vote 253. In an Economist/YouGov poll in May 2026, 76% of Americans said members of Congress should not be allowed to trade individual stocks."
    />
  ),
  publicity: () => (
    <Quote
      text="All actions relating to the rights of other men are wrong, if the maxims from which they follow are inconsistent with publicity."
      by="Immanuel Kant"
      from="Perpetual Peace, 1795, Appendix II. Translated by M. Campbell Smith."
    />
  ),
  watchers: () => (
    <Stats
      title="What the watchers collect in the United States"
      stats={[
        { value: "349,823", text: "people targeted under Section 702, the main foreign-surveillance law, in 2025. The year before: 291,824." },
        { value: "24,487", text: "U.S. persons’ identities the NSA unmasked on request in 2025. The year before: 12,873." },
        { value: "20B+", text: "vehicle reads a month by Flock’s cameras, by the company’s own count.", key: true },
      ]}
      note="Section 702 targets are people outside the United States who are not U.S. persons. Office of the Director of National Intelligence, Annual Statistical Transparency Report for 2025, April 2026; Flock Safety, February 2026."
    />
  ),
  amnesty: () => (
    <Bars
      title="South Africa’s amnesty: asked for by thousands, granted to few"
      rows={[
        { label: "Applied", value: "7,112", width: 100 },
        { label: "Refused", value: "5,392", width: 75.8 },
        { label: "Granted", value: "849", width: 11.9, result: true },
      ]}
      note="South African Department of Justice, summary of amnesty decisions as of 1 November 2000, before the committee had finished. The rest were withdrawn or still undecided."
    />
  ),
  forgery: () => (
    <Stats
      title="AI forgery, counted"
      stats={[
        { value: "22,364", text: "complaints to the FBI in 2025 that involved AI, the first year it counted them." },
        { value: "$893M", text: "lost in those complaints." },
        { value: "6,000+", text: "members and affiliates with Content Credentials, the leading proof-of-origin standard, live in their products.", key: true },
      ]}
      note="FBI Internet Crime Complaint Center, 2025 annual report; Coalition for Content Provenance and Authenticity (C2PA), February 2026."
    />
  ),
  portals: () => (
    <Share
      title="How much of Flock’s network the public can already inspect"
      percent={36}
      text="of the Flock cameras mapped by volunteers belong to an agency with a public transparency page."
      aside={{ value: "Half", text: "of those pages show the individual searches police ran." }}
      note="Pew Research Center, November 2026, from 1,517 agencies’ transparency pages and OpenStreetMap."
    />
  ),
  trust: () => (
    <Stats
      title="Americans who trust the government in Washington to do what is right, always or most of the time"
      stats={[
        { value: "77%", text: "in 1964, the highest on record." },
        { value: "17%", text: "in September 2025.", key: true },
      ]}
      note="Pew Research Center, Public Trust in Government: 1958–2025, December 2025."
    />
  ),
  wall: () => (
    <Numbered
      title="The walls we build at home"
      items={["Wash their own dishes", "Put away their toys", "Make their beds", "Dinner before sweets", "Books, puzzles, logic games", "Get knocked down, get back up"]}
    />
  ),
};

export default function EssayFigure({ id }: { id: FigureId }) {
  const Figure = FIGURES[id];
  return <Figure />;
}
