"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./projects.module.css";

/**
 * Once everything in here has scrolled into view the page stands still, so an animation can play,
 * and moves on after it. Links to `name` lead to the end of that, where it has played.
 */
export default function Hold({ name, children }: { name: "projects" | "gallery"; children: ReactNode }) {
  const holdRef = useRef<HTMLDivElement>(null);
  const heldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hold = holdRef.current!;
    const held = heldRef.current!;
    // CSS can only pin the bottom edge of something this tall when it knows the height.
    const resizer = new ResizeObserver(() => hold.style.setProperty("--height", `${held.getBoundingClientRect().height}px`));
    resizer.observe(held);
    return () => resizer.disconnect();
  }, []);

  return (
    <div ref={holdRef} className={styles.hold} data-hold={name}>
      <div ref={heldRef} className={styles.held}>{children}</div>
      <div id={name} className={styles.landing} />
    </div>
  );
}

/** The last bit of the way nothing changes any more, so a fast scroll doesn't run past the end. */
const PLAY = 0.75;

/** How much of the animation around `element` has been scrolled through, 0 to 1. */
export function played(element: Element) {
  const hold = element.closest("[data-hold]");
  if (!hold) return 1;
  const all = hold.getBoundingClientRect();
  const held = hold.firstElementChild!.getBoundingClientRect();
  const room = all.height - held.height;
  return room > 1 ? Math.min(1, Math.max(0, (held.top - all.top) / (room * PLAY))) : 1;
}
