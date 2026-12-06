"use client";

import { useEffect, useId, useRef, useState } from "react";
import { resumes } from "@/content/site";

/**
 * The resume button. It opens a short list, one resume per kind of role, and
 * each entry downloads its file. `up` opens the list above the button, for the
 * footer at the foot of a page; `menuClassName` says which edge of the button
 * the list lines up with.
 */
export default function ResumeMenu({ className = "", up = false, menuClassName = "left-0" }: { className?: string; up?: boolean; menuClassName?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  // While it is open: a press anywhere else closes it, and so does Escape, which hands focus back to the button.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)} className={className}>
        Download resume
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 text-[#9AA6B0] transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <ul
        id={id}
        hidden={!open}
        aria-label="Resumes, by role"
        className={`absolute z-40 w-[min(400px,calc(100vw-80px))] rounded-[20px] border border-white/10 bg-[#1B2126] p-2 shadow-[0_26px_50px_-20px_rgba(0,0,0,0.9)] ${
          up ? "bottom-full mb-2" : "top-full mt-2"
        } ${menuClassName}`}
      >
        {resumes.map((r) => (
          <li key={r.href}>
            <a href={r.href} download onClick={() => setOpen(false)} className="group flex items-center justify-between gap-4 rounded-[14px] px-4 py-3 transition-colors hover:bg-white/[0.06]">
              <span className="flex flex-col gap-0.5">
                <span className="text-[15px] font-medium text-fg">{r.label}</span>
                <span className="text-[13px] leading-snug text-[#9AA6B0]">{r.focus}</span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-[18px] w-[18px] shrink-0 text-[#7F8B95] transition-colors group-hover:text-fg"
              >
                <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
              </svg>
              <span className="sr-only"> (PDF download)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
