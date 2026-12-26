// Canvases that match the screen pixel for pixel.
//
// On a display scaled by 1.1, a canvas can cover 1921 pixels where width times scale says 1920, and
// only the browser knows. Drawing one pixel too few makes it stretch the picture, and everything
// in it turns soft, most of all far from the top left corner.

export interface Pixels {
  across: number;
  down: number;
}

/** Calls `changed` whenever the canvas covers a different number of pixels, and once at the start. */
export function watchPixels(canvas: HTMLCanvasElement, changed: () => void) {
  let own: ResizeObserverSize | undefined;
  const observer = new ResizeObserver((entries) => {
    own = entries[entries.length - 1].devicePixelContentBoxSize?.[0];
    changed();
  });
  try {
    observer.observe(canvas, { box: "device-pixel-content-box" });
  } catch {
    // Safari can't tell, but its displays are never scaled by odd numbers.
    observer.observe(canvas);
  }
  return {
    /** How many pixels to draw for a canvas of this CSS size, with at most `finest` of them per CSS pixel. More than three can't be seen. */
    count(width: number, height: number, finest = 3): Pixels {
      const density = window.devicePixelRatio || 1;
      const ratio = Math.min(density, finest);
      const known = own && ratio === density && Math.abs(own.inlineSize - width * density) < 2 && Math.abs(own.blockSize - height * density) < 2;
      return known ? { across: own!.inlineSize, down: own!.blockSize } : { across: Math.round(width * ratio), down: Math.round(height * ratio) };
    },
    stop: () => observer.disconnect(),
  };
}
