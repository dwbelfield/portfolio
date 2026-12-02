import type { FigureId } from "@/content/blog";

/**
 * The graphics an essay can place between its paragraphs, by id
 * (content/blog). Each is a plain card that sets out what the paragraph
 * beside it says: bars to compare sizes, two cards side by side to compare
 * choices, numbered steps, a short flow. White and steel, with amber only on
 * the bar that carries the point. The wording comes from the essay.
 */

const CARD = "my-8 rounded-2xl bg-[#1b2025] p-6 md:my-10";
const TITLE = "text-lg font-medium text-fg";
const LABEL = "text-[13px] uppercase tracking-[0.08em]";

/** Bars to compare sizes: steel for the rest, amber for the one that matters. */
function Bars({ title, rows, note }: { title: string; rows: { label: string; value: string; width: number; result?: boolean }[]; note?: string }) {
  return (
    <figure className={CARD}>
      <figcaption className={TITLE}>{title}</figcaption>
      <dl className="mt-5 flex flex-col gap-3.5">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] items-center gap-4 text-sm md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_7.5rem]">
            <dt className="text-[#9AA6B0]">{r.label}</dt>
            <span aria-hidden="true" className="block h-6 overflow-hidden rounded-md">
              <span className={`block h-full min-w-2 rounded-md ${r.result ? "bg-accent" : "bg-[#3A444D]"}`} style={{ width: `${r.width}%` }} />
            </span>
            <dd className="text-right text-sm tabular-nums text-[#9AA6B0]">{r.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-5 text-[13px] leading-[1.5] text-[#7F8B95]">{note}</p>}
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
function Flow({ title, steps }: { title: string; steps: { text: string; sub?: string; key?: boolean }[] }) {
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
    <Bars
      title="Poisoned documents needed to plant a backdoor"
      rows={[
        { label: "600M-parameter model", value: "250", width: 100 },
        { label: "13B-parameter model", value: "250", width: 100, result: true },
      ]}
      note="The larger model trained on more than 20 times as much data and needed the same 250. Anthropic, UK AI Security Institute and Alan Turing Institute, October 2025."
    />
  ),
  coup: () => (
    <Flow
      title="A silent coup"
      steps={[
        { text: "Nothing happens", sub: "Cheap models everywhere" },
        { text: "Small glitches", sub: "Where many eyes could still catch it.", key: true },
        { text: "One morning", sub: "Nothing can be trusted" },
      ]}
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
