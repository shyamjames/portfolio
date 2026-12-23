"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { photos } from "@/data/gallery";
import Loading from "./Loading";
import { arrived, getRoom } from "./downloads";
import styles from "./gallery.module.css";
import { createMusic, type Music } from "./music";
import { SPOTS } from "./room";
import type { World } from "./world";

const total = photos.length ? Math.min(photos.length, SPOTS.length) : SPOTS.length;
const titleOf = (index: number) => photos[index]?.title ?? "Photo coming soon";
const REACH = 44;
/** On a slow connection the room opens after this long if it is ready, and the last photos arrive while you walk. */
const PATIENCE = 8000;
const SOUND_KEY = "gallery-sound";

/** Reads or saves whether the music is on. Browsers that block storage just forget it. */
function soundSetting(next?: boolean) {
  try {
    if (next !== undefined) localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return next ?? true;
  }
}

export default function Gallery() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<HTMLButtonElement>(null);
  const world = useRef<World | null>(null);
  const music = useRef<Music | null>(null);
  const [sound, setSound] = useState(true);
  const [near, setNear] = useState<number | null>(null);
  const [looking, setLooking] = useState<number | null>(null);
  const [moved, setMoved] = useState(false);
  const [list, setList] = useState(false);
  /** Without 3D there is only the list. */
  const [flat, setFlat] = useState(false);
  const [closing, setClosing] = useState(false);
  const [open, setOpen] = useState(false);
  /** How far the room itself is, and whether to stop waiting for the photos. */
  const loading = useRef({ room: false, hung: false, enough: false });

  useEffect(() => {
    const stop = new AbortController();
    const patience = window.setTimeout(() => (loading.current.enough = true), PATIENCE);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    router.prefetch("/");

    // Whoever muted it last time is not surprised by it now.
    const wanted = soundSetting();
    setSound(wanted);
    music.current = createMusic(wanted, soundRef.current!, stop.signal);
    // The music waits for the room, the photos and then a quiet moment.
    const loadMusic = () => {
      const start = () => !stop.signal.aborted && music.current?.load();
      if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 4000 });
      else setTimeout(start, 1200);
    };

    Promise.all([getRoom(photos.slice(0, SPOTS.length).map(({ src }) => src)), document.fonts.ready])
      .then(([{ startWorld }]) => {
        if (stop.signal.aborted) return;
        world.current = startWorld({
          canvas: canvasRef.current!,
          photos,
          covered: () => (captionRef.current ? canvasRef.current!.clientHeight - captionRef.current.offsetTop : 0),
          still,
          signal: stop.signal,
          near: setNear,
          look: setLooking,
          moved: () => setMoved(true),
          leave: () => {
            setClosing(true);
            setTimeout(() => router.push("/#gallery"), still ? 0 : 420);
          },
          fail: () => {
            setFlat(true);
            setList(true);
            loadMusic();
          },
          loaded: () => {
            loading.current.hung = true;
            loadMusic();
          },
        });
        loading.current.room = true;
      })
      .catch((error) => {
        // No 3D here: the same photos, as a page.
        console.error(error);
        if (stop.signal.aborted) return;
        setFlat(true);
        setList(true);
        loadMusic();
      });
    return () => {
      stop.abort();
      clearTimeout(patience);
      world.current = null;
      music.current = null;
    };
  }, [router]);

  /** The room counts for a tenth, the photos for the rest. */
  function progress() {
    const { room, hung, enough } = loading.current;
    if (hung) return 1;
    if (room && enough) return null;
    const shares = photos.slice(0, SPOTS.length).map(({ src }) => arrived(src));
    const share = shares.length ? shares.reduce((sum, s) => sum + s, 0) / shares.length : 1;
    return (room ? 0.1 : 0) + share * 0.88;
  }

  function enter() {
    setOpen(true);
    world.current?.open();
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    soundSetting(next);
    music.current?.set(next);
  }

  function steer(event: PointerEvent<HTMLDivElement>) {
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    let x = event.clientX - box.left - box.width / 2;
    let y = event.clientY - box.top - box.height / 2;
    const far = Math.hypot(x, y);
    if (far > REACH) {
      x *= REACH / far;
      y *= REACH / far;
    }
    knobRef.current!.style.transform = `translate(${x}px, ${y}px)`;
    world.current?.stick(x / REACH, y / REACH);
  }

  function release() {
    knobRef.current!.style.transform = "";
    world.current?.stick(0, 0);
  }

  return (
    <main className={styles.gallery} data-list={list || undefined} data-closing={closing || undefined}>
      <h1 className={styles.spoken}>Shyam&apos;s photo gallery</h1>
      <canvas ref={canvasRef} className={styles.canvas} aria-label="A sketched gallery room you can walk around in. Choose View as a list for a simple page." role="img" />

      <header className={styles.top}>
        <Link href="/#gallery" aria-label="Back to the site">Back<span className={styles.roomy}>&nbsp;to the site</span></Link>
        <button ref={soundRef} type="button" className={styles.sound} onClick={toggleSound} aria-label={sound ? "Mute the music" : "Play the music"}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.5 9.5v5h3.8l5.2 4.2V5.3L7.3 9.5Z" fill="currentColor" />
            <path d={sound ? "M16 9.2c1.4 1.6 1.4 4 0 5.6M18.8 6.5c2.8 3.1 2.8 7.9 0 11" : "m16.5 9.5 5 5m0-5-5 5"} />
          </svg>
          <span className={styles.roomy}>{sound ? "Mute" : "Unmute"}</span>
        </button>
        {!flat && <button type="button" onClick={() => setList(!list)}>{list ? "Walk around" : "View as a list"}</button>}
      </header>

      {!list && (
        <>
          {looking === null && !moved && (
            <p className={styles.hint}>
              <span className={styles.mouse}>Walk with W A S D or the arrow keys. Drag to look around.</span>
              <span className={styles.touch}>Walk with the joystick. Drag anywhere else to look around.</span>
            </p>
          )}

          <div className={styles.stick} data-away={looking !== null || undefined} onPointerDown={steer} onPointerMove={steer} onPointerUp={release} onPointerCancel={release} aria-hidden="true">
            <span ref={knobRef} />
          </div>

          {looking === null && near !== null && (
            <button type="button" className={styles.closer} onClick={() => world.current?.look(near)}>
              Look closer <kbd aria-hidden="true">E</kbd>
            </button>
          )}

          {looking !== null && (
            <div ref={captionRef} className={styles.caption}>
              <div className={styles.words} aria-live="polite">
                <p>
                  <strong>{titleOf(looking)}</strong> <span>{looking + 1} of {total}</span>
                </p>
                {photos[looking]?.story && <p className={styles.story}>{photos[looking].story}</p>}
              </div>
              <div>
                <button type="button" onClick={() => world.current?.step(-1)}>Previous</button>
                <button type="button" onClick={() => world.current?.step(1)}>Next</button>
                <button type="button" onClick={() => world.current?.look(null)}>Step back</button>
              </div>
            </div>
          )}
        </>
      )}

      {list && (
        <div className={styles.list}>
          {photos.length ? (
            photos.map((photo) => (
              <figure key={photo.src}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.src} width={photo.width} height={photo.height} alt={photo.alt} loading="lazy" />
                <figcaption>
                  <strong>{photo.title}</strong>
                  {photo.story && <p className={styles.story}>{photo.story}</p>}
                </figcaption>
              </figure>
            ))
          ) : (
            <p>The photos are still being framed. Come back soon.</p>
          )}
        </div>
      )}

      {!list && !open && <Loading progress={progress} full={enter} />}
      <div className={styles.ink} data-open={open || list || undefined} data-closing={closing || undefined} aria-hidden="true" />
    </main>
  );
}
