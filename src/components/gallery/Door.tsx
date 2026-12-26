"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { watchPixels } from "@/components/pixels";
import { INK, PAPER, liquid, lively, out, part, pop, rounded, type Drop } from "@/components/projects/pen";
import { played } from "@/components/projects/Hold";
import { animate, follow, prefersStill } from "@/components/projects/ticker";
import { getRoom } from "./downloads";
import { drawPlayer } from "./player";
import styles from "./door.module.css";

/** The hole comes into view as a drop of ink, and opens once the page stands still. */
const FIRST = 0.2;

/** The hole in the page that leads to the gallery. `photos` are the files of its first room. */
export default function Door({ photos }: { photos: string[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const router = useRouter();
  const [dive, setDive] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const motion = prefersStill();
    let w = 0;
    let h = 0;
    let shown = FIRST;

    const paint = (p: number, time: number) => {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w * 0.4, h * 0.43);
      const open = pop(part(p, 0.1, 0.6));
      const hole: Drop[] = lively(cx, cy, r * 0.95 * open, time * 0.8, 1);
      // Smaller drops around the rim, as if the ink had just landed.
      [[-1.05, 0.72, 0.13], [1.12, -0.55, 0.1], [0.98, 0.78, 0.07], [-1.12, -0.5, 0.06]].forEach(([x, y, size]) => hole.push({ x: cx + x * r, y: cy + y * r, r: r * size * open }));
      ctx.fillStyle = INK;
      liquid(ctx, hole, 5);

      // Frames waiting on the other side.
      const s = r / 200;
      const glimpse = part(p, 0.45, 0.8);
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 3 * s;
      ctx.globalAlpha = glimpse;
      for (const [x, y, fw, fh] of [[-104, -44, 74, 54], [104, -66, 54, 72], [112, 48, 64, 48]]) {
        const sway = Math.sin(time * 0.9 + x) * 4 * s;
        ctx.stroke(rounded(cx + (x - fw / 2) * s, cy + (y - fh / 2) * s + sway, fw * s, fh * s, 3 * s));
      }
      ctx.globalAlpha = 1;

      // Someone leans out to wave.
      const climb = out(part(p, 0.5, 0.95));
      if (climb <= 0) return;
      ctx.save();
      const inside = new Path2D();
      inside.rect(0, 0, w, cy);
      inside.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
      ctx.clip(inside);
      ctx.translate(cx - 10 * s, cy + r * (1.95 - 0.95 * climb));
      ctx.scale(s * 1.12, s * 1.12);
      drawPlayer(ctx, { view: "front", step: 0, stride: 0, time, wave: part(p, 0.8, 1), blink: time % 3.4 > 3.25 });
      ctx.restore();
    };

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      w = box.width;
      h = box.height;
      if (!w || !h) return;
      const { across, down } = pixels.count(w, h);
      canvas.width = across;
      canvas.height = down;
      ctx.setTransform(across / w, 0, 0, down / h, 0, 0);
      paint(motion.matches ? 1 : shown, 0);
    };
    const pixels = watchPixels(canvas, measure);
    const stop = animate(canvas, (dt, time) => {
      if (motion.matches) return;
      shown = follow(shown, FIRST + (1 - FIRST) * played(canvas), dt, 8);
      paint(shown, time);
    });
    return () => {
      pixels.stop();
      stop();
    };
  }, []);

  /** Someone is about to come in, so the photos can set off already. */
  function hurry() {
    getRoom(photos).catch(() => {});
  }

  function enter(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || prefersStill().matches) return;
    event.preventDefault();
    const box = canvasRef.current!.getBoundingClientRect();
    setDive({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    // The ink covers the page first, then the gallery opens out of it.
    setTimeout(() => router.push("/gallery"), 480);
  }

  return (
    <section className={styles.door}>
      <div className={styles.copy}>
        <h2>Step into my gallery</h2>
        <p>I take photos too. Walk around and find them.</p>
        <Link href="/gallery" className={styles.enter} onClick={enter} onPointerEnter={hurry} onPointerDown={hurry} onFocus={hurry}>
          Enter the gallery
        </Link>
      </div>
      <canvas ref={canvasRef} className={styles.hole} aria-hidden="true" />
      {dive && <div className={styles.dive} style={{ left: dive.x, top: dive.y }} />}
    </section>
  );
}
