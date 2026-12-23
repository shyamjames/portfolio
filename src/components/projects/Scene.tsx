"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { Draw } from "./pen";
import { raise } from "./scenes/raise";
import { setherd } from "./scenes/setherd";
import { twinsink } from "./scenes/twinsink";
import { animate, prefersStill } from "./ticker";
import styles from "./projects.module.css";

/** Each scene, and the moment that explains it best when nothing may move. */
const SCENES: Record<string, { draw: Draw; still: number }> = {
  raise: { draw: raise, still: 1 },
  setherd: { draw: setherd, still: 0.52 },
  twinsink: { draw: twinsink, still: 1 },
};

const EARLY = 0.35;
/** Share of the free space a drawing fills. */
const FILL = 0.84;

export default function Scene({ name, children }: { name: "raise" | "setherd" | "twinsink"; children: ReactNode }) {
  const trackRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const artRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current!;
    const panel = panelRef.current!;
    const canvas = canvasRef.current!;
    const art = artRef.current!;
    const ctx = canvas.getContext("2d")!;
    const { draw, still } = SCENES[name];
    const motion = prefersStill();
    let size = { w: 0, h: 0 };
    let box = { x: 0, y: 0, w: 0, h: 0 };
    let shown = -1;

    const paint = (p: number, time: number) => {
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.save();
      draw(ctx, box, p, time, size);
      ctx.restore();
    };

    const measure = () => {
      const outer = panel.getBoundingClientRect();
      const inner = art.getBoundingClientRect();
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
    document.fonts.ready.then(measure);
    motion.addEventListener("change", measure);
    const stop = animate(track, (dt, time) => {
      if (motion.matches) return;
      const bounds = track.getBoundingClientRect();
      // Starts a little before the panel locks in place, so it never arrives empty.
      const early = window.innerHeight * EARLY;
      const target = Math.min(1, Math.max(0, (early - bounds.top) / Math.max(1, bounds.height - window.innerHeight + early)));
      // Follow the scroll with a little weight, so wheel steps look smooth.
      shown = shown < 0 ? target : shown + (target - shown) * (1 - Math.exp(-dt * 11));
      paint(shown, time);
    });
    return () => {
      stop();
      resizer.disconnect();
      motion.removeEventListener("change", measure);
    };
  }, [name]);

  return (
    <article ref={trackRef} id={name} className={styles.track} data-scene={name}>
      <div ref={panelRef} className={styles.panel}>
        <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        <div className={styles.copy}>{children}</div>
        <div ref={artRef} className={styles.art} />
      </div>
    </article>
  );
}
