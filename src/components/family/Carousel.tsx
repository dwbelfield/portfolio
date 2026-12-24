"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A row that drifts sideways by itself and never ends: the items are laid out twice and the
 * position wraps after the first set. It waits while someone hovers, touches or tabs into it,
 * can still be swiped or dragged by hand, and stays still for people who ask for less motion.
 */
export default function Carousel({ children, label, speed = 28, className = "" }: { children: ReactNode; label: string; speed?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = box.current;
    const track = first.current;
    if (!el || !track || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let pos = el.scrollLeft;
    let held = false;
    let seen = false;
    let last = 0;
    let raf = 0;
    let wake: ReturnType<typeof setTimeout> | undefined;

    const tick = (t: number) => {
      const dt = last ? Math.min(t - last, 400) : 0;
      last = t;
      const loop = track.offsetWidth;
      if (held) pos = el.scrollLeft;
      else if (seen && loop > el.clientWidth) pos += (speed * dt) / 1000;
      if (loop && pos >= loop) pos -= loop;
      if (!held) el.scrollLeft = pos;
      else if (loop && el.scrollLeft >= loop) el.scrollLeft = pos;
      raf = requestAnimationFrame(tick);
    };
    const hold = () => {
      clearTimeout(wake);
      held = true;
    };
    const release = (after = 0) => {
      clearTimeout(wake);
      wake = setTimeout(() => {
        pos = el.scrollLeft;
        held = false;
      }, after);
    };
    const enter = () => hold();
    const leave = () => release();
    const touchEnd = () => release(2500);
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("focusin", enter);
    el.addEventListener("focusout", leave);
    el.addEventListener("touchstart", enter, { passive: true });
    el.addEventListener("touchend", touchEnd);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(wake);
      io.disconnect();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("focusin", enter);
      el.removeEventListener("focusout", leave);
      el.removeEventListener("touchstart", enter);
      el.removeEventListener("touchend", touchEnd);
    };
  }, [speed]);

  const track = "flex w-max shrink-0 gap-4 pr-4 md:gap-5 md:pr-5";
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className={`flex overflow-x-auto [-ms-overflow-style:none] [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      <ul ref={first} className={track}>
        {children}
      </ul>
      <ul className={track} aria-hidden="true" inert>
        {children}
      </ul>
    </div>
  );
}
