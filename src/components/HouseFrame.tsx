"use client";

import { useEffect, useRef, useState } from "react";

/** Where the house lives: plain files under /public, copied in from the design's own working folder. */
const SRC = "/side-quests/perfect-house/app/house.html";

/**
 * The walkable house and its plans, costs and systems.
 *
 * The house is a small site of its own (three.js and a baked model, about 30 MB), so it sits in a frame and loads
 * its 3D only when the visitor asks for it. The frame is dressed from this page: it borrows the site's stylesheets
 * and fonts, so it reads as part of the page, and it is as tall as its contents, so only the page scrolls. When the
 * visitor opens the full view, the frame covers the window until they close it.
 */
export default function HouseFrame() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(1600);
  const [dressed, setDressed] = useState(false);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const f = frame.current;
    if (!f) return;
    let watch: ResizeObserver | null = null;

    const viewport = () => f.contentDocument?.documentElement.style.setProperty("--vh", `${window.innerHeight}px`);

    const dress = () => {
      const doc = f.contentDocument;
      if (!doc?.body || f.contentWindow?.location.href === "about:blank") return;
      // The site's own styles and font variables, so headings and body text match the page around the frame. Once per document.
      if (!doc.documentElement.dataset.dressed) {
        doc.documentElement.dataset.dressed = "1";
        for (const sheet of document.querySelectorAll('link[rel="stylesheet"], style')) doc.head.prepend(sheet.cloneNode(true));
      }
      doc.documentElement.className = document.documentElement.className;
      doc.body.classList.add("home-surface");
      // A frame is see-through only when it and its page agree on light or dark.
      doc.documentElement.style.colorScheme = getComputedStyle(document.documentElement).colorScheme;
      viewport();
      // The frame's own observer: one made by this page is not told about changes inside another document.
      const Observer = (f.contentWindow as (Window & typeof globalThis) | null)?.ResizeObserver ?? ResizeObserver;
      watch?.disconnect();
      watch = new Observer(() => {
        if (!doc.getElementById("stage")?.classList.contains("full")) setHeight(Math.ceil(doc.body.getBoundingClientRect().height));
      });
      watch.observe(doc.body);
      setDressed(true);
    };

    const heard = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === f.contentWindow && e.data?.house === "full") setFull(Boolean(e.data.on));
    };

    dress();
    f.addEventListener("load", dress);
    window.addEventListener("message", heard);
    window.addEventListener("resize", viewport);
    return () => {
      watch?.disconnect();
      f.removeEventListener("load", dress);
      window.removeEventListener("message", heard);
      window.removeEventListener("resize", viewport);
    };
  }, []);

  // While the house fills the window, the page behind it stays where it was.
  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, [full]);

  return (
    <div style={{ height }} data-lenis-prevent={full ? "" : undefined}>
      <iframe
        ref={frame}
        src={SRC}
        title="The house: a 3D walkthrough, floor plans, systems and a cost estimate"
        allow="fullscreen"
        className={`block w-full border-0 transition-opacity duration-500 ${dressed ? "opacity-100" : "opacity-0"} ${full ? "fixed inset-0 z-[200] h-dvh" : ""}`}
        style={full ? undefined : { height }}
      />
    </div>
  );
}
