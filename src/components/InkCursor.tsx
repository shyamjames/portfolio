"use client";

import { useEffect, useRef } from "react";
import { liquid } from "@/components/projects/pen";

const SIZE = 300;
/** The paper colour. Blended by difference it is true black on paper, and inverts whatever it covers. */
const TINT = "#F1EFED";
/** The home screen has its own ink, so the drop waits until this much of it has scrolled away. */
const APPEARS_AT = 60;
/** How far a drop may fall behind the one before it. */
const LEASH = 56;
const DROPS = [
  { r: 13, stiff: 24 },
  { r: 8.5, stiff: 13 },
  { r: 5, stiff: 9 },
];

/** A small drop of ink that trails behind the mouse below the home screen. The normal pointer stays. */
export default function InkCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = canvas.height = Math.round(SIZE * ratio);
    const drops = DROPS.map((d) => ({ ...d, x: 0, y: 0 }));
    const to = { x: 0, y: 0 };
    let seen = false;
    let inside = false;
    const home = document.querySelector("[data-home]");
    const past = () => (home ? home.getBoundingClientRect().bottom < window.innerHeight - APPEARS_AT : window.scrollY > APPEARS_AT);
    let scrolled = past();
    let size = 0;
    let wish = 1;
    let request = 0;
    let last = 0;
    let time = 0;
    let moved = 0;

    const frame = (now: number) => {
      request = 0;
      const dt = Math.min(last ? (now - last) / 1000 : 1 / 60, 1 / 30);
      last = now;
      time += dt;
      const goal = seen && inside && scrolled ? wish : 0;
      size += (goal - size) * (1 - Math.exp(-dt * 12));
      let lead: { x: number; y: number } = to;
      for (const d of drops) {
        const k = 1 - Math.exp(-dt * d.stiff);
        d.x += (lead.x - d.x) * k;
        d.y += (lead.y - d.y) * k;
        const gap = Math.hypot(lead.x - d.x, lead.y - d.y);
        if (d !== drops[0] && gap > LEASH) {
          d.x = lead.x + ((d.x - lead.x) * LEASH) / gap;
          d.y = lead.y + ((d.y - lead.y) * LEASH) / gap;
        }
        lead = d;
      }
      const head = drops[0];
      canvas.style.transform = `translate(${head.x - SIZE / 2}px, ${head.y - SIZE / 2}px)`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.translate(SIZE / 2 - head.x, SIZE / 2 - head.y);
      ctx.fillStyle = TINT;
      // A small drop circles inside the first one to keep its rim moving.
      const rim = { x: head.x + Math.cos(time * 2) * 7 * size, y: head.y + Math.sin(time * 2) * 7 * size, r: 7 * size };
      liquid(ctx, [...drops.map((d) => ({ x: d.x, y: d.y, r: d.r * size })), rim], 3);
      if (now - moved < 1500 || Math.abs(goal - size) > 0.01) request = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      moved = performance.now();
      if (!request) request = requestAnimationFrame(frame);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || still.matches) return;
      to.x = e.clientX;
      to.y = e.clientY;
      if (!seen) {
        seen = true;
        for (const d of drops) Object.assign(d, to);
      }
      inside = true;
      const overLink = (e.target as Element | null)?.closest?.("a, button");
      // Real ink is pouring while the button is held, so the drop makes room for it.
      wish = e.buttons ? 0.45 : overLink ? 1.5 : 1;
      wake();
    };
    const onLeave = () => {
      inside = false;
      wake();
    };
    const onScroll = () => {
      scrolled = past();
      if (seen) wake();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: "fixed", top: 0, left: 0, zIndex: 50, width: SIZE, height: SIZE, pointerEvents: "none", mixBlendMode: "difference", transform: "translate(-999px, -999px)" }}
    />
  );
}
