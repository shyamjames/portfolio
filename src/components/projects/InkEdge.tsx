"use client";

import { useEffect, useRef } from "react";
import { animate, prefersStill } from "./ticker";
import styles from "./projects.module.css";

/** Place and half width as a share of the page, length as a share of the space for drips. */
const DRIPS = [
  { at: 0.06, half: 0.016, long: 0.46 },
  { at: 0.155, half: 0.011, long: 0.84 },
  { at: 0.285, half: 0.021, long: 0.36 },
  { at: 0.42, half: 0.013, long: 1 },
  { at: 0.545, half: 0.018, long: 0.42 },
  { at: 0.69, half: 0.012, long: 0.74 },
  { at: 0.8, half: 0.02, long: 0.3 },
  { at: 0.925, half: 0.014, long: 0.6 },
];

function wave(w: number, h: number, amount: number, time: number) {
  let d = `M0 ${h}`;
  for (let i = 0; i <= 160; i++) {
    const x = i / 160;
    const y = 0.5 + 0.28 * Math.sin(x * 7.3 + time * 0.7) + 0.16 * Math.sin(x * 15.1 - time * 1.1 + 2) + 0.06 * Math.sin(x * 31 + time);
    d += `L${(x * w).toFixed(1)} ${(h * (1 - 0.95 * y * amount)).toFixed(1)}`;
  }
  return `${d}L${w} ${h}Z`;
}

function drips(w: number, h: number, amount: number, time: number) {
  const base = h * 0.05;
  let d = `M0 0L0 ${base}`;
  DRIPS.forEach((drip, i) => {
    const x = drip.at * w;
    const r = Math.max(6, drip.half * w);
    const long = Math.max(0.01, drip.long * amount * (h * 0.9 - r) * (1 + 0.04 * Math.sin(time * 0.9 + i * 2.3)));
    const before = i ? DRIPS[i - 1] : { at: -0.04, half: 0 };
    const after = DRIPS[i + 1] ?? { at: 1.04, half: 0 };
    // The shoulders on both sides run into the neighbours.
    const near = Math.max(4, ((drip.at - before.at) * w - r - before.half * w) * 0.42);
    const far = Math.max(4, ((after.at - drip.at) * w - r - after.half * w) * 0.42);
    const tip = Math.min(r, long);
    const side = base + (long - tip) * 0.62;
    const end = base + long - tip;
    const f = (n: number) => n.toFixed(1);
    d += `L${f(x - r - near)} ${f(base)}`;
    d += `C${f(x - r)} ${f(base)} ${f(x - r)} ${f(base)} ${f(x - r)} ${f(side)}L${f(x - r)} ${f(end)}`;
    d += `C${f(x - r * 1.2)} ${f(end + tip * 1.45)} ${f(x + r * 1.2)} ${f(end + tip * 1.45)} ${f(x + r)} ${f(end)}L${f(x + r)} ${f(side)}`;
    d += `C${f(x + r)} ${f(base)} ${f(x + r)} ${f(base)} ${f(x + r + far)} ${f(base)}`;
  });
  return `${d}L${w} ${base}L${w} 0Z`;
}

/** Where ink meets paper: a wave rising over the section above, or drips running into the one below. */
export default function InkEdge({ kind }: { kind: "rise" | "drip" }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const svg = svgRef.current!;
    const path = pathRef.current!;
    const motion = prefersStill();
    const paint = (box: DOMRect, amount: number, time: number) => {
      if (box.width && box.height) path.setAttribute("d", (kind === "rise" ? wave : drips)(box.width, box.height, amount, time));
    };

    const resizer = new ResizeObserver(() => paint(svg.getBoundingClientRect(), motion.matches ? 0.7 : 0, 0));
    resizer.observe(svg);
    const stop = animate(svg, (_dt, time) => {
      if (motion.matches) return;
      const box = svg.getBoundingClientRect();
      const line = kind === "rise" ? box.bottom : box.top;
      paint(box, Math.min(1, Math.max(0, (1 - line / window.innerHeight) * 1.6)), time);
    });
    return () => {
      resizer.disconnect();
      stop();
    };
  }, [kind]);

  return (
    <svg ref={svgRef} className={styles.edge} data-kind={kind} aria-hidden="true">
      <path ref={pathRef} fill="currentColor" />
    </svg>
  );
}
