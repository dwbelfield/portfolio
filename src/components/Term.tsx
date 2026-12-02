"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/**
 * A word of jargon in an essay: a dotted underline that opens a short
 * definition on hover, keyboard focus or tap, and closes on Escape, a second
 * tap, or a tap anywhere else. The card keeps inside the window on a phone.
 */
export default function Term({ text, definition }: { text: string; definition: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const wrap = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  // A tap opens and pins the card; hover and focus open it only while they last.
  const pinned = useRef(false);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) {
        pinned.current = false;
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  // Nudge the card sideways if it would run off either edge of the window.
  useLayoutEffect(() => {
    if (!open || !card.current) return;
    const r = card.current.getBoundingClientRect();
    const margin = 12;
    const left = r.left - shift;
    const right = r.right - shift;
    if (left < margin) setShift(margin - left);
    else if (right > document.documentElement.clientWidth - margin) setShift(document.documentElement.clientWidth - margin - right);
    else setShift(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measured once per opening
  }, [open]);

  return (
    <span
      ref={wrap}
      className="relative inline"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && !pinned.current && setOpen(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => {
          pinned.current = !open || !pinned.current;
          setOpen(pinned.current);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => !pinned.current && setOpen(false)}
        className="term inline cursor-help text-left text-inherit"
      >
        {text}
      </button>
      {open && (
        <span
          ref={card}
          id={id}
          role="tooltip"
          style={{ translate: `calc(-50% + ${shift}px) 0` }}
          className="term-card absolute left-1/2 top-full z-40 mt-2 block w-[min(19rem,calc(100vw-24px))] rounded-xl border border-white/10 bg-[#20272d] p-4 text-left shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)]"
        >
          <span className="block text-[13px] font-medium uppercase tracking-[0.06em] text-fg">{text}</span>
          <span className="mt-1.5 block text-[14px] leading-[1.5] text-[#C9D1D8]">{definition}</span>
        </span>
      )}
    </span>
  );
}
