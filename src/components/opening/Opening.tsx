"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import Link from "next/link";
import { profile, projects } from "@/data/portfolio";
import type { Stage } from "./stage";
import { Travel } from "./travel";
import styles from "./opening.module.css";

/** Under the ink, one for each job and set exactly like it. */
const UNDERNEATH = [
  { title: "Arch Linux,", place: "by the way." },
  { title: "Also Arch Linux,", place: "by the way." },
];
/** Said above the name. */
const HELLO = "Hiii, I am";
const POUR = "Pour it all";
const DRAIN = "Drain it";

const GALLERY = "/gallery";
const LINKS = [
  { label: "Projects", href: "#projects", wide: true },
  { label: "Gallery", href: GALLERY, wide: true },
  { label: "Email", href: `mailto:${profile.email}` },
  { label: "GitHub", href: profile.socials.github },
  { label: "LinkedIn", href: profile.socials.linkedin },
] as { label: string; href: string; wide?: boolean }[];

/** Turns the name of a project into a link to it. */
function linked(words: string) {
  const project = projects.find(({ title, link }) => link && words.includes(title));
  if (!project) return words;
  const [before, after] = words.split(project.title);
  return (
    <>
      {before}
      <a href={project.link}>{project.title}</a>
      {after}
    </>
  );
}

/** A few words beside the name, answered by a terminal. Like the links, it is drawn twice and pressed on top. */
function Intro({ real }: { real?: boolean }) {
  return (
    <div className={styles.intro} data-intro="" data-quiet="" aria-hidden={!real}>
      <p className={styles.whoami}>
        <span data-print="">[shyam@arch ~]$</span> <span data-print="">whoami</span>
      </p>
      {profile.intro.map((words) => (
        <p key={words} data-print="">{real ? linked(words) : words}</p>
      ))}
    </div>
  );
}

/** The name in big letters. `letter` is the one the first drop of ink runs over. */
function Letters({ letter }: { letter?: Ref<HTMLSpanElement> }) {
  return (
    <>
      <span aria-hidden="true" className={styles.hello} data-print="">{HELLO}</span>
      <span aria-hidden="true" className={styles.first} data-print="">SHYAM</span>
      <span aria-hidden="true" className={styles.last}>
        <span ref={letter} className={styles.letter} data-print="">J</span>
        <span data-print="">AMES</span>
      </span>
    </>
  );
}

/** How the top row and the button look. Drawn once on the page and once inside the ink. */
function Looks({ links, button, hint }: { links: typeof LINKS; button: string; hint?: boolean }) {
  return (
    <div aria-hidden="true">
      <div className={styles.top} data-part="top">
        <p data-print="" data-quiet="">{profile.location}</p>
        <div className={styles.links}>
          {links.map(({ label, href, wide }) => (
            <span key={href} className={wide ? styles.jump : undefined} data-print="">{label}</span>
          ))}
        </div>
      </div>
      <div className={styles.controls} data-part="controls">
        <span className={styles.button} data-print="box">{button}</span>
        {hint && (
          <p className={styles.hint} data-quiet="">
            <span className={styles.mouse} data-print="">or drag anywhere to pour ink</span>
            <span className={styles.touch} data-print="">or swipe sideways</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** `gallery` tells whether the gallery is open, so whether to link to it. */
export default function Opening({ gallery }: { gallery: boolean }) {
  const links = gallery ? LINKS : LINKS.filter(({ href }) => href !== GALLERY);
  const homeRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const travelRef = useRef<Travel | null>(null);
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

    const travel = new Travel(homeRef.current!, stageRef.current!);
    travelRef.current = travel;
    let request = 0;
    const follow = (now: number) => {
      travel.step(now);
      request = travel.settled ? 0 : requestAnimationFrame(follow);
    };
    const wake = () => {
      request ||= requestAnimationFrame(follow);
    };
    const measure = () => {
      travel.measure();
      travel.show();
      wake();
    };
    const resizer = new ResizeObserver(measure);
    resizer.observe(stageRef.current!);
    document.fonts.ready.then(() => !abort.signal.aborted && measure());
    window.addEventListener("scroll", wake, { passive: true });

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
              travel,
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
      cancelAnimationFrame(request);
      resizer.disconnect();
      window.removeEventListener("scroll", wake);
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
    <section ref={homeRef} className={styles.home} data-home="" onFocus={(event) => travelRef.current?.reveal(event.target)}>
      <div ref={stageRef} className={styles.stage} data-side={side} data-webgl={webgl ? "on" : "off"}>
        <div ref={paperRef} className={styles.paper}>
          <div className={styles.lid}>
            <h1 className={styles.name} data-part="name">
              <span className={styles.spoken}>Hi, I am {profile.name}</span>
              <Letters letter={letterRef} />
            </h1>
          </div>
          <ol className={`${styles.line} ${styles.jobs}`} data-part="jobs" data-quiet="">
            {profile.jobs.map((job) => (
              <li key={job.place}>
                {/* The ink draws a line through these on its way up. */}
                <i data-dot="" aria-hidden="true" />
                <span>{job.title}</span> <em>{job.place}</em>{" "}
                <small data-quiet="">{job.since} – now</small>
              </li>
            ))}
          </ol>
          <p className={styles.spoken}>I use {UNDERNEATH[0].title} {UNDERNEATH[0].place}</p>
          <Intro />
          <Looks links={links} button={POUR} hint />
        </div>

        {/* What the ink says once it covers everything. The canvas copies it from here. */}
        <div ref={sideRef} className={styles.inside} aria-hidden="true">
          <div className={styles.lid}>
            <div className={styles.name} data-part="name">
              <Letters />
            </div>
          </div>
          {/* Any ink over the jobs shows this instead of them, not only a full pour. */}
          <ol className={`${styles.line} ${styles.jobs}`} data-part="jobs" data-quiet="">
            {UNDERNEATH.map(({ title, place }) => (
              <li key={title}>
                <span data-print="" data-always="">{title}</span> <em data-print="" data-always="">{place}</em>
              </li>
            ))}
          </ol>
          <Intro />
          <Looks links={links} button={DRAIN} />
        </div>

        <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />

        {/* What you can press. It is see-through: the page and the ink each draw their own copy. */}
        <header className={styles.top} data-part="top">
          <p className={styles.spoken}>{profile.location}</p>
          <nav aria-label="Main" data-quiet="">
            {links.map(({ label, href, wide }) =>
              href.startsWith("/") ? (
                <Link key={href} href={href} className={wide ? styles.jump : undefined}>{label}</Link>
              ) : (
                <a key={href} href={href} className={wide ? styles.jump : undefined}>{label}</a>
              ),
            )}
          </nav>
        </header>
        <Intro real />
        <div className={styles.controls} data-part="controls" data-quiet="">
          <button ref={tapRef} type="button" className={styles.button} onClick={toggle}>
            {side === "paper" ? POUR : DRAIN}
          </button>
        </div>
      </div>
    </section>
  );
}
