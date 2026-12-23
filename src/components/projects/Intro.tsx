"use client";

import { useEffect, useRef, type FocusEvent } from "react";
import { played } from "./Hold";
import { out, part, pop } from "./pen";
import { animate, follow, prefersStill } from "./ticker";
import styles from "./projects.module.css";

const LINES = ["Explore", "my projects"];

/** Once the page stands still the heading arrives letter by letter, then the command beside it runs. */
export default function Intro({ children }: { children: React.ReactNode }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const heading = headingRef.current!;
    const letters = [...heading.querySelectorAll<HTMLElement>("[data-letter]")];
    const typed = sectionRef.current!.querySelector<HTMLElement>("[data-typed]")!;
    const lines = [...sectionRef.current!.querySelectorAll<HTMLElement>("[data-line]")];
    const motion = prefersStill();
    let shown = 0;
    const paint = (p: number) => {
      letters.forEach((letter, i) => {
        const t = part(p, (i / letters.length) * 0.62, (i / letters.length) * 0.62 + 0.38);
        letter.style.transform = `translateY(${((1 - out(t)) * 0.7).toFixed(3)}em) scale(${Math.max(0, pop(t)).toFixed(3)})`;
      });
      const count = typed.textContent!.length;
      typed.style.clipPath = `inset(0 ${100 - (Math.round(part(p, 0.4, 0.68) * count) / count) * 100}% 0 0)`;
      lines.forEach((line, i) => (line.style.opacity = p > 0.74 + i * 0.05 ? "1" : "0"));
    };
    if (!motion.matches) paint(0);
    const stop = animate(sectionRef.current!, (dt) => {
      if (motion.matches) return paint(1);
      shown = follow(shown, played(heading), dt, 11);
      paint(shown);
    });
    return () => {
      stop();
      letters.forEach((letter) => letter.style.removeProperty("transform"));
      typed.style.removeProperty("clip-path");
      lines.forEach((line) => line.style.removeProperty("opacity"));
    };
  }, []);

  /** With the keyboard you can reach a link before the command has printed it. */
  function print(event: FocusEvent) {
    if (event.target.matches("[data-line] :focus-visible") && played(event.target) < 1) document.getElementById("projects")!.scrollIntoView();
  }

  return (
    <div ref={sectionRef} className={styles.intro} onFocus={print}>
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
      <div>{children}</div>
    </div>
  );
}
