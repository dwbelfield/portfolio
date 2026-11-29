"use client";

import { useEffect, useState } from "react";
import type { Architecture as ArchitectureData, StepKind } from "@/content/positions";
import { useReducedMotion } from "@/lib/motion";

/** What does each kind of step, and how its node is drawn. Amber marks where an AI is trusted to judge. */
const kinds: Record<StepKind, { label: string; node: string }> = {
  code: { label: "Code", node: "border-[#5B6772] bg-[#1b2025]" },
  retrieval: { label: "Search", node: "border-[#5B6772] bg-[#1b2025]" },
  record: { label: "Shared record", node: "border-[#5B6772] bg-[#1b2025]" },
  model: { label: "Decision model", node: "border-accent bg-[#1b2025]" },
  llm: { label: "Language model", node: "border-accent bg-[#1b2025]" },
  agent: { label: "AI agent", node: "border-accent bg-[#1b2025]" },
  human: { label: "A person", node: "border-fg bg-fg" },
};

/** Seconds each step is shown while the diagram plays through unattended. */
const DWELL = 4500;

/**
 * A system as a diagram you can step through: the stages in order down a
 * rail, each marked by what does the work (code, a model, a person), with the
 * chosen stage explained beside it; then the guardrails, one at a time. It
 * plays through by itself until someone picks a stage. Without script the
 * first stage and first guardrail show, and every name is still on the page.
 */
export default function Architecture({ data }: { data: ArchitectureData }) {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [rule, setRule] = useState(0);
  const [playing, setPlaying] = useState(true);

  // Walk the stages until the reader takes over.
  useEffect(() => {
    if (!playing || reduced) return;
    const id = setInterval(() => setStep((s) => (s + 1) % data.steps.length), DWELL);
    return () => clearInterval(id);
  }, [playing, reduced, data.steps.length]);

  // "The Delphi Engine: language models raise…" reads as a short heading and a lead line.
  const cut = data.title.indexOf(": ");
  const title = cut < 0 ? data.title : data.title.slice(0, cut);
  const lead = cut < 0 ? "" : data.title.slice(cut + 2);
  const current = data.steps[step];
  const pick = (i: number) => {
    setPlaying(false);
    setStep(i);
  };

  const detail = (
    <>
      <p className="flex items-center gap-2 text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]">
        Stage {String(step + 1).padStart(2, "0")} of {String(data.steps.length).padStart(2, "0")} · {kinds[current.kind].label}
      </p>
      <p className="home-display mt-3 text-xl font-medium leading-snug md:text-2xl">{current.name}</p>
      <p className="mt-3 text-sm leading-[1.6] text-[#9AA6B0] md:text-[15px]">{current.body}</p>
    </>
  );

  return (
    <div>
      <p className="text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]">The system</p>
      <h2 className="home-display mt-3 text-[1.75rem] font-medium leading-[1.15] md:text-4xl">{title}</h2>
      {lead && <p className="mt-4 text-lg font-medium leading-snug text-fg">{lead.charAt(0).toUpperCase() + lead.slice(1)}.</p>}
      <p className="mt-3 text-base leading-[1.55] text-[#9AA6B0]">{data.intro}</p>

      {/* The stages: pick one on the left, read it on the right. */}
      <div className="mt-8 rounded-2xl bg-[#1b2025] p-5 md:p-7">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-lg font-medium">{data.pipelineLabel ?? "The pipeline"}</h3>
          <ul className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-[12px] text-[#9AA6B0]" aria-label="Key">
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[#5B6772]" /> Code
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-accent" /> AI
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-fg" /> A person
            </li>
          </ul>
        </div>

        <div className="mt-6 grid gap-x-8 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <ol className="relative">
            {/* The rail, and how far along it the chosen stage is. */}
            <span aria-hidden="true" className="absolute bottom-5 left-[13px] top-5 w-px bg-white/10" />
            <span
              aria-hidden="true"
              className="absolute left-[13px] top-5 w-px bg-fg transition-[height] duration-500"
              style={{ height: `calc((100% - 2.5rem) * ${data.steps.length > 1 ? step / (data.steps.length - 1) : 0})` }}
            />
            {data.steps.map((s, i) => {
              const on = i === step;
              return (
                <li key={s.name}>
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    aria-current={on ? "step" : undefined}
                    className={`relative flex min-h-10 w-full items-center gap-3 rounded-lg py-1.5 pr-2 text-left text-sm transition-colors ${on ? "font-medium text-fg" : "text-[#9AA6B0] hover:text-fg"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`relative z-10 flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full border-2 text-[11px] tabular-nums transition-transform duration-300 ${kinds[s.kind].node} ${
                        s.kind === "human" ? "text-[#111315]" : "text-[#9AA6B0]"
                      } ${on ? "scale-110 ring-4 ring-white/10" : ""}`}
                    >
                      {i + 1}
                    </span>
                    {s.name}
                    <span className="sr-only">: {kinds[s.kind].label}</span>
                  </button>
                  {/* On a phone the explanation opens under the stage itself. */}
                  {on && <div className="mb-3 ml-[39px] rounded-xl bg-[#14181b] p-4 md:hidden">{detail}</div>}
                </li>
              );
            })}
          </ol>

          <div className="hidden md:block">
            <div className="sticky top-28 rounded-xl bg-[#14181b] p-6" aria-live="polite">
              {detail}
            </div>
          </div>
        </div>
      </div>

      {/* The guardrails: one open at a time. */}
      <div className="mt-4 rounded-2xl bg-[#1b2025] p-5 md:p-7">
        <h3 className="text-lg font-medium">Guardrails</h3>
        <div role="tablist" aria-label="Guardrails" className="mt-5 flex flex-wrap gap-2">
          {data.guardrails.map((g, i) => {
            const on = i === rule;
            return (
              <button
                key={g.name}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setRule(i)}
                className={`min-h-10 rounded-full border px-4 text-left text-[13px] font-medium transition-colors ${
                  on ? "border-fg bg-fg text-[#111315]" : "border-white/15 text-[#C9D1D8] hover:border-white/40"
                }`}
              >
                {g.name}
              </button>
            );
          })}
        </div>
        <p role="tabpanel" className="mt-5 max-w-[60ch] text-[15px] leading-[1.6] text-[#9AA6B0]">
          {data.guardrails[rule].body}
        </p>
        {data.note && <p className="mt-5 text-[13px] text-[#7F8B95]">{data.note}</p>}
      </div>
    </div>
  );
}
