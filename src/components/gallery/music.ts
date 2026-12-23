// A quiet track for the room. It is the last thing to load, and only starts once the browser lets
// it: some wait for the first tap or key. The browser streams it, so walking around stays smooth.

/** "lofi hip hop" by omfgdude, CC0: https://opengameart.org/content/lofi-hip-hop */
const TRACK = "/lofihiphop.ogg";
/** For Safari versions that can't play the first one. */
const TRACK_SAFARI = "/lofihiphop.m4a";
const VOLUME = 0.5;

export interface Music {
  /** Everything else has loaded, so the track may. */
  load(): void;
  set(on: boolean): void;
}

/** Fades out and stops when the signal aborts. Clicks inside `button` only reach it through `set`. */
export function createMusic(on: boolean, button: HTMLElement, signal: AbortSignal): Music {
  const audio = new Audio();
  audio.preload = "none";
  audio.loop = true;
  let ready = false;
  let timer = 0;

  const fade = (to: number, seconds: number, then?: () => void) => {
    clearInterval(timer);
    const from = audio.volume;
    const start = performance.now();
    timer = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / 1000 / seconds);
      audio.volume = from + (to - from) * t;
      if (t < 1) return;
      clearInterval(timer);
      then?.();
    }, 40);
  };

  const play = () => {
    if (!on || !ready || document.hidden || signal.aborted) return;
    if (!audio.src) audio.src = audio.canPlayType('audio/ogg; codecs="vorbis"') ? TRACK : TRACK_SAFARI;
    if (audio.paused) audio.volume = 0;
    // Refused until the visitor has touched the page. The next tap or key tries again.
    audio.play().then(() => (on && !signal.aborted ? fade(VOLUME, 2.5) : audio.pause()), () => {});
  };

  const retry = (event: Event) => {
    if (audio.paused && !(event.target instanceof Node && button.contains(event.target))) play();
  };
  window.addEventListener("pointerup", retry, { signal });
  window.addEventListener("keydown", retry, { signal });
  document.addEventListener("visibilitychange", () => (document.hidden ? audio.pause() : play()), { signal });
  signal.addEventListener("abort", () =>
    fade(0, 0.4, () => {
      audio.pause();
      audio.removeAttribute("src");
    }),
  );

  return {
    load() {
      ready = true;
      play();
    },
    set(next) {
      on = next;
      if (on) {
        // Asking for it is reason enough to load it now.
        ready = true;
        play();
      } else fade(0, 0.35, () => audio.pause());
    },
  };
}
