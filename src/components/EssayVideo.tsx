"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/lib/motion";

/**
 * An essay's header film: a short loop, muted, inline and without controls, filling the header panel. Its background
 * is the panel's own colour, so the edges disappear. With reduced motion it shows the still and never plays.
 */
export default function EssayVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (reduced) v.pause();
    else v.play().catch(() => {});
  }, [reduced]);

  if (reduced) {
    // eslint-disable-next-line @next/next/no-img-element -- static export, images are served as they are
    return <img src={poster} alt={label} className="h-full w-full object-cover" />;
  }
  return (
    <video ref={ref} src={src} poster={poster} autoPlay muted loop playsInline preload="metadata" aria-label={label} className="h-full w-full object-cover" />
  );
}
