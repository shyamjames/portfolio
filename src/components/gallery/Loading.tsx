"use client";

import { useEffect, useRef } from "react";
import styles from "./gallery.module.css";

const R = 84;
/** Seconds the full glass stays, so 100% can be read. */
const HOLD = 0.25;

/** The surface of the liquid at this level, as the area below it. */
function liquid(level: number, time: number, still: boolean) {
  const y = 100 + R - 2 * (R + 6) * level;
  const swell = still ? 0 : 5 * (1 - level * 0.5);
  let d = "M0 200";
  for (let x = 0; x <= 200; x += 8) d += `L${x} ${(y + Math.sin(x * 0.045 + time * 3.1) * swell + Math.sin(x * 0.021 - time * 2.2) * swell * 0.7).toFixed(1)}`;
  return `${d}L200 200Z`;
}

/**
 * A round glass that fills up while the gallery loads. `progress` tells how much is there, 0 to 1,
 * and null means: stop waiting. Calls `full` once, when the room may open.
 */
export default function Loading({ progress, full }: { progress: () => number | null; full: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const underRef = useRef<SVGTextElement>(null);
  const overRef = useRef<SVGTextElement>(null);
  const calls = useRef({ progress, full });

  useEffect(() => {
    calls.current = { progress, full };
  });

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let shown = 0;
    let last = 0;
    let held = 0;
    let request = requestAnimationFrame(function frame(now) {
      // The list can take its place just before this stops.
      if (!boxRef.current) return;
      const dt = Math.min(last ? (now - last) / 1000 : 0, 1 / 20);
      last = now;
      const target = calls.current.progress();
      // Never faster than the eye can follow, even when everything is there already.
      if (target !== null) shown = Math.min(target, shown + Math.max(0.12, (target - shown) * 5) * dt);
      const d = liquid(shown, now / 1000, still);
      waveRef.current!.setAttribute("d", d);
      clipRef.current!.setAttribute("d", d);
      const percent = Math.floor(shown * 100 + 0.001);
      underRef.current!.textContent = overRef.current!.textContent = `${percent}%`;
      boxRef.current!.setAttribute("aria-valuenow", `${percent}`);
      if (shown >= 1) held += dt;
      if (target === null || held >= HOLD) calls.current.full();
      else request = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(request);
  }, []);

  return (
    <div ref={boxRef} className={styles.loading} role="progressbar" aria-label="Loading the gallery" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <clipPath id="loading-glass">
            <circle cx="100" cy="100" r={R} />
          </clipPath>
          <clipPath id="loading-level">
            <path ref={clipRef} d="M0 200Z" />
          </clipPath>
        </defs>
        <text ref={underRef} x="100" y="117" fill="var(--paper)">0%</text>
        <g clipPath="url(#loading-glass)">
          <path ref={waveRef} d="M0 200Z" fill="var(--paper)" />
        </g>
        <text ref={overRef} x="100" y="117" fill="var(--ink)" clipPath="url(#loading-level)">0%</text>
        <circle cx="100" cy="100" r={R + 6} fill="none" stroke="var(--paper)" strokeWidth="5" />
      </svg>
    </div>
  );
}
