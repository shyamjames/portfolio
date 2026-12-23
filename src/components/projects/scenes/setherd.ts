import { INK, PAPER, arrow, lerp, liquid, lively, out, part, pop, rounded, smooth, type Draw } from "../pen";

// Loose services become one group; closing the window stops them all. Drawn on ink.

const SERVICES = [
  { name: "web server", r: 86, from: [-0.34, -0.26], to: [-66, 34] },
  { name: "frontend", r: 72, from: [0.33, -0.33], to: [62, -14] },
  { name: "worker", r: 62, from: [0.12, 0.36], to: [36, 92] },
] as const;

export const setherd: Draw = (ctx, box, p, time, size) => {
  const style = getComputedStyle(ctx.canvas);
  const u = Math.min(box.w / 640, box.h / 600);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;

  const gather = smooth(part(p, 0.2, 0.42));
  const frame = part(p, 0.4, 0.52);
  const click = part(p, 0.665, 0.7);
  const close = part(p, 0.7, 0.8);
  const spill = part(p, 0.71, 0.9);

  // The window.
  if (frame > 0 && close < 1) {
    const w = 440 * u;
    const h = 420 * u;
    const grow = pop(frame) * (1 - smooth(close));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(lerp(0.7, 1, Math.min(1, grow + 0.0001)), Math.max(0.001, grow));
    ctx.globalAlpha = Math.min(1, frame * 3);
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3 * u;
    ctx.stroke(rounded(-w / 2, -h / 2, w, h, 22 * u));
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2 + 52 * u);
    ctx.lineTo(w / 2, -h / 2 + 52 * u);
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.font = `600 ${20 * u}px ${style.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("setherd", -w / 2 + 22 * u, -h / 2 + 28 * u);
    ctx.save();
    ctx.translate(w / 2 - 28 * u, -h / 2 + 26 * u);
    const press = 1 - Math.sin(Math.PI * click) * 0.25;
    ctx.scale(press, press);
    if (click > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, 16 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
    }
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7 * u, -7 * u);
    ctx.lineTo(7 * u, 7 * u);
    ctx.moveTo(7 * u, -7 * u);
    ctx.lineTo(-7 * u, 7 * u);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  // The services.
  const drops = SERVICES.map((s, i) => {
    const restless = (1 - gather) * 16 * u;
    const born = pop(part(p, 0.01 + i * 0.045, 0.12 + i * 0.045));
    const fall = Math.pow(part(spill, i * 0.12, 0.76 + i * 0.12), 2);
    return {
      name: s.name,
      x: cx + lerp(s.from[0] * box.w, s.to[0] * u, gather) + Math.sin(time * 1.9 + i * 2) * restless,
      y: cy + lerp(s.from[1] * box.h, s.to[1] * u, gather) + Math.cos(time * 1.6 + i * 3) * restless + fall * (size.h - cy + 190 * u),
      r: s.r * u * born * (1 - 0.55 * fall),
      fall,
      seed: i * 2.4,
    };
  });
  ctx.fillStyle = PAPER;
  liquid(
    ctx,
    drops.flatMap((d) => {
      const body = lively(d.x, d.y, d.r, time, d.seed);
      // Falling drops leave a thinning tail behind.
      if (d.fall > 0) for (let i = 1; i <= 3; i++) body.push({ x: d.x, y: d.y - d.r * i * (0.7 + d.fall), r: d.r * (0.62 - i * 0.14) * (1 - d.fall) });
      return body;
    }),
    Math.max(2.5, 5 * u),
  );
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const d of drops) {
    ctx.globalAlpha = Math.max(0, 1 - d.fall * 12);
    ctx.font = `650 ${d.r * 0.27}px ${style.fontFamily}`;
    ctx.fillText(d.name, d.x, d.y + d.r * 0.03);
  }
  ctx.globalAlpha = 1;

  // Someone closes the window.
  const reach = out(part(p, 0.52, 0.655));
  const leave = part(p, 0.76, 0.86);
  if (reach > 0 && leave < 1) {
    const tx = cx + 192 * u;
    const ty = cy - 184 * u;
    ctx.globalAlpha = 1 - leave;
    arrow(ctx, lerp(box.x + box.w * 0.98, tx, reach), lerp(size.h + 40, ty, reach), 1.35 * u * (1 - 0.12 * Math.sin(Math.PI * click)), INK, PAPER);
    ctx.globalAlpha = 1;
  }

  const done = part(p, 0.86, 0.95);
  if (done > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pop(done), pop(done));
    ctx.fillStyle = PAPER;
    ctx.textAlign = "center";
    ctx.font = `400 ${82 * u}px ${style.getPropertyValue("--font-display")}`;
    ctx.fillText("Nothing left", 0, -46 * u);
    ctx.fillText("running", 0, 46 * u);
    ctx.restore();
  }
};
