"use client";

import { useEffect, useRef, type FocusEvent, type ReactNode } from "react";
import type { Draw } from "./pen";
import { raise } from "./scenes/raise";
import { setherd } from "./scenes/setherd";
import { twinsink } from "./scenes/twinsink";
import { animate, prefersStill } from "./ticker";
import styles from "./projects.module.css";

/**
 * Each scene, the moment that explains it best when nothing may move, and how much of the
 * screen is left to uncover when it starts.
 */
const SCENES: Record<string, { draw: Draw; still: number; early: number }> = {
  raise: { draw: raise, still: 1, early: 0.35 },
  setherd: { draw: setherd, still: 0.52, early: 0.75 },
  twinsink: { draw: twinsink, still: 0.75, early: 0.35 },
};

/** Share of the free space a drawing fills. */
const FILL = 0.84;

export default function Scene({ name, children }: { name: "raise" | "setherd" | "twinsink"; children: ReactNode }) {
  const runRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const artRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const run = runRef.current!;
    const panel = panelRef.current!;
    const copy = copyRef.current!;
    const canvas = canvasRef.current!;
    const art = artRef.current!;
    const ctx = canvas.getContext("2d")!;
    const { draw, still, early } = SCENES[name];
    const motion = prefersStill();
    let size = { w: 0, h: 0 };
    let box = { x: 0, y: 0, w: 0, h: 0 };
    let shown = -1;
    // On phones the text and the drawing are taller than the screen together. The text then
    // scrolls away first, and the drawing starts once it is in full view.
    let over = 0;
    let shift = 0;

    const paint = (p: number, time: number) => {
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.save();
      draw(ctx, { ...box, y: box.y - shift }, p, time, size);
      ctx.restore();
    };

    const follow = (by: number) => {
      if (by === shift) return;
      shift = by;
      copy.style.transform = by ? `translateY(${-by}px)` : "";
    };

    const measure = () => {
      const outer = panel.getBoundingClientRect();
      const inner = art.getBoundingClientRect();
      const end = Math.max(art.offsetTop + art.offsetHeight, copy.offsetTop + copy.offsetHeight);
      over = Math.max(0, end + parseFloat(getComputedStyle(panel).paddingBottom) - panel.clientHeight);
      if (motion.matches) follow(0);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      size = { w: outer.width, h: outer.height };
      const fill = inner.width > 600 ? FILL : 0.94;
      box = {
        x: inner.left - outer.left + (inner.width * (1 - fill)) / 2,
        y: inner.top - outer.top + (inner.height * (1 - fill)) / 2,
        w: inner.width * fill,
        h: inner.height * fill,
      };
      canvas.width = Math.round(size.w * ratio);
      canvas.height = Math.round(size.h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint(motion.matches ? still : Math.max(0, shown), 0);
    };

    const resizer = new ResizeObserver(measure);
    resizer.observe(panel);
    resizer.observe(copy);
    document.fonts.ready.then(measure);
    motion.addEventListener("change", measure);
    const stop = animate(run, (dt, time) => {
      if (motion.matches) return;
      const bounds = run.getBoundingClientRect();
      // Starts a little before the panel is in full view, so it never arrives empty.
      const ahead = window.innerHeight * early;
      follow(Math.min(over, Math.max(0, -bounds.top)));
      const target = Math.min(1, Math.max(0, (ahead - bounds.top - over) / Math.max(1, bounds.height - over - window.innerHeight + ahead)));
      // Follow the scroll with a little weight, so wheel steps look smooth.
      shown = shown < 0 ? target : shown + (target - shown) * (1 - Math.exp(-dt * 11));
      paint(shown, time);
    });
    return () => {
      stop();
      resizer.disconnect();
      motion.removeEventListener("change", measure);
      copy.style.removeProperty("transform");
    };
  }, [name]);

  /** With the keyboard you can reach a link while ink still covers it. */
  function uncover(event: FocusEvent) {
    if (!event.target.matches(":focus-visible")) return;
    const { top, bottom } = runRef.current!.getBoundingClientRect();
    if (top > 1) runRef.current!.scrollIntoView({ block: "start" });
    else if (bottom < window.innerHeight - 1) runRef.current!.scrollIntoView({ block: "end" });
  }

  return (
    <article className={styles.track} data-scene={name}>
      {/* The part of the scroll where no other section covers this one. */}
      <div ref={runRef} id={name} className={styles.run} />
      <div ref={panelRef} className={styles.panel}>
        <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        <div ref={copyRef} className={styles.copy} onFocus={uncover}>{children}</div>
        <div ref={artRef} className={styles.art} />
      </div>
    </article>
  );
}
