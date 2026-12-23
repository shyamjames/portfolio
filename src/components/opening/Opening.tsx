"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { galleryOpen } from "@/data/gallery";
import { profile } from "@/data/portfolio";
import type { Stage } from "./stage";
import styles from "./opening.module.css";

const INK_LINE = "Arch Linux, by the way.";

export default function Opening() {
  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLSpanElement>(null);
  const tapRef = useRef<HTMLButtonElement>(null);
  const controller = useRef<Stage | null>(null);
  const poured = useRef(false);
  const [side, setSide] = useState<"paper" | "ink">("paper");
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    const abort = new AbortController();
    const canvas = canvasRef.current!;
    const lost = () => setWebgl(false);
    canvas.addEventListener("webglcontextlost", lost);

    import("./stage")
      .then(({ startStage }) =>
        abort.signal.aborted
          ? null
          : startStage({
              stage: stageRef.current!,
              canvas,
              paper: paperRef.current!,
              side: sideRef.current!,
              letter: letterRef.current!,
              tap: tapRef.current!,
              signal: abort.signal,
            }),
      )
      .then((stage) => {
        if (abort.signal.aborted) return stage?.dispose();
        controller.current = stage;
        if (!stage) setWebgl(false);
        else if (poured.current) stage.pour(true);
      })
      .catch((error) => {
        console.error("The ink could not start:", error);
        if (!abort.signal.aborted) setWebgl(false);
      });

    return () => {
      abort.abort();
      canvas.removeEventListener("webglcontextlost", lost);
      controller.current?.dispose();
      controller.current = null;
    };
  }, []);

  function toggle() {
    const next = side === "paper";
    poured.current = next;
    setSide(next ? "ink" : "paper");
    controller.current?.pour(next);
  }

  return (
    <section ref={stageRef} className={styles.stage} data-side={side} data-webgl={webgl ? "on" : "off"}>
      <div ref={paperRef} className={styles.paper}>
        <h1 className={styles.name}>
          <span className={styles.spoken}>{profile.name}</span>
          <span aria-hidden="true" className={styles.first} data-print="">SHYAM</span>
          <span aria-hidden="true" className={styles.last}>
            <span ref={letterRef} className={styles.letter}>
              <span data-print="">J</span>
              <span className={styles.ghost}>T</span>
            </span>
            <span data-print="">AMES</span>
          </span>
        </h1>
        <p className={styles.line} data-print="" data-quiet="">
          {profile.jobs.map((job) => (
            <span key={job.place}>
              <span>{job.title},</span> <span>{job.place}</span>
            </span>
          ))}
        </p>
        <p className={styles.spoken}>Shyam tames {INK_LINE}</p>
      </div>

      {/* What the ink says once it covers everything. The canvas copies it from here. */}
      <div ref={sideRef} className={styles.inside} aria-hidden="true">
        <div className={styles.name}>
          <span className={styles.first} data-print="">SHYAM</span>
          <span className={styles.last}>
            <span className={styles.letter}>
              <span className={styles.ghost}>J</span>
              <span data-print="">T</span>
            </span>
            <span data-print="">AMES</span>
          </span>
        </div>
        <p className={styles.line} data-print="" data-quiet="">{INK_LINE}</p>
      </div>

      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />

      <header className={styles.top}>
        <p data-quiet="">{profile.location}</p>
        <nav aria-label="Main" data-quiet="">
          <a href="#projects" className={styles.jump}>Projects</a>
          {galleryOpen && <Link href="/gallery" className={styles.jump}>Gallery</Link>}
          <a href={`mailto:${profile.email}`}>Email</a>
          <a href={profile.socials.github}>GitHub</a>
          <a href={profile.socials.linkedin}>LinkedIn</a>
        </nav>
      </header>

      <div className={styles.controls} data-quiet="">
        <button ref={tapRef} type="button" onClick={toggle}>
          {side === "paper" ? "Pour it all" : "Drain it"}
        </button>
        <p className={styles.hint}>
          <span className={styles.mouse}>or drag anywhere to pour ink</span>
          <span className={styles.touch}>or swipe sideways</span>
        </p>
      </div>
    </section>
  );
}
