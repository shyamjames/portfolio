"use client";

import { useEffect, useRef } from "react";
import { out, part, pop } from "./pen";
import { animate, prefersStill } from "./ticker";
import styles from "./projects.module.css";

const LINES = ["Explore", "my projects"];

/** The heading arrives letter by letter as it is scrolled into view. */
export default function Intro({ children }: { children: React.ReactNode }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const heading = headingRef.current!;
    const letters = [...heading.querySelectorAll<HTMLElement>("[data-letter]")];
    const motion = prefersStill();
    let shown = 0;
    const paint = (p: number) => {
      letters.forEach((letter, i) => {
        const t = part(p, (i / letters.length) * 0.62, (i / letters.length) * 0.62 + 0.38);
        letter.style.transform = `translateY(${((1 - out(t)) * 0.7).toFixed(3)}em) scale(${Math.max(0, pop(t)).toFixed(3)})`;
      });
    };
    if (!motion.matches) paint(0);
    const stop = animate(sectionRef.current!, (dt) => {
      if (motion.matches) return paint(1);
      const box = heading.getBoundingClientRect();
      const target = Math.min(1, Math.max(0, (window.innerHeight * 0.98 - box.top) / (window.innerHeight * 0.62)));
      shown += (target - shown) * (1 - Math.exp(-dt * 9));
      paint(shown);
    });
    return () => {
      stop();
      letters.forEach((letter) => letter.style.removeProperty("transform"));
    };
  }, []);

  return (
    <div ref={sectionRef} className={styles.intro}>
      <h2 ref={headingRef} className={styles.explore} aria-label={LINES.join(" ")}>
        {LINES.map((line) => (
          <span key={line} aria-hidden="true">
            {[...line].map((letter, i) =>
              letter === " " ? " " : (
                <span key={i} data-letter="">
                  {letter}
                </span>
              ),
            )}
          </span>
        ))}
      </h2>
      {children}
    </div>
  );
}
