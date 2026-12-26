/* One hexagon for each megabyte, collapsing into a small chain. */

import { ease, fit, loop, mix, onTheme, still } from './canvas.js';

export function startBlocks(canvas, onChange) {
  const from = Number(canvas.dataset.from);
  const to = Number(canvas.dataset.to);
  const ctx = canvas.getContext('2d');
  let k = still.matches ? 1 : 0;
  let goal = k;
  let size = null;

  /* A pointy hexagon, `wide` across its flat sides. */
  function hex(x, y, wide) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 90);
      ctx.lineTo(x + (wide / Math.sqrt(3)) * Math.cos(a), y + (wide / Math.sqrt(3)) * Math.sin(a));
    }
    ctx.closePath();
  }

  function draw() {
    const { w, h } = size;
    if (!w) return;
    const css = getComputedStyle(canvas);
    const ink = css.color;
    const hot = css.outlineColor;
    ctx.clearRect(0, 0, w, h);
    // The largest hexagon that lets every one fit, odd rows shifted by half.
    const SLIM = Math.sqrt(3) / 2;
    let cols = 1;
    let rows;
    let s;
    do {
      cols += 1;
      s = w / (cols + 0.5);
      rows = Math.ceil(from / cols);
    } while ((rows - 1) * s * SLIM + s * 1.16 > h);
    const box = s * 0.9;
    const gap = (w - box) / (to - 1);
    const midY = (rows * s * SLIM) / 2;
    const keep = Array.from({ length: to }, (_, i) => Math.round(((i + 0.5) * from) / to));
    const home = (i) => [(i % cols) * s + s / 2
      + (Math.floor(i / cols) % 2 ? s / 2 : 0), Math.floor(i / cols) * s * SLIM + s * 0.58];
    const end = (j) => [box / 2 + j * gap, midY + (j % 2 ? s * 0.9 : -s * 0.9)];

    for (let i = 0; i < from; i++) {
      if (keep.includes(i)) continue;
      const [x, y] = home(i);
      const j = Math.floor((i * to) / from);
      const [ex, ey] = end(j);
      const late = ((i * 0.618) % 1) * 0.45;
      const p = ease(Math.max(0, Math.min(1, (k - late) / 0.55)));
      // What was there stays as a faint outline.
      ctx.globalAlpha = 0.2 * p;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      hex(x, y, box - 1);
      ctx.stroke();
      if (p < 1) {
        const b = box * (1 - p);
        const swirl = Math.sin(p * Math.PI) * s * 1.6;
        ctx.globalAlpha = 1;
        ctx.fillStyle = ink;
        hex(mix(x, ex, p) + swirl * Math.cos(i), mix(y, ey, p) + swirl * Math.sin(i), b);
        ctx.fill();
      }
    }
    ctx.globalAlpha = Math.max(0, (k - 0.75) * 4);
    ctx.strokeStyle = hot;
    ctx.lineWidth = Math.max(3, s * 0.16);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    keep.forEach((_, j) => { const [x, y] = end(j); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = hot;
    keep.forEach((i, j) => {
      const p = ease(Math.max(0, Math.min(1, k * 1.4)));
      const [x, y] = home(i);
      const [ex, ey] = end(j);
      hex(mix(x, ex, p), mix(y, ey, p), box);
      ctx.fill();
    });
    onChange(Math.round(mix(from, to, ease(k))), k);
  }

  size = fit(canvas, (s) => { size = s; draw(); });
  loop(canvas, (dt) => {
    if (k === goal) return;
    k = goal > k ? Math.min(goal, k + dt / 2.6) : Math.max(goal, k - dt / 1.6);
    draw();
  });
  // Play once, when most of the figure is on screen.
  const seen = new IntersectionObserver((e) => {
    if (e[e.length - 1].isIntersecting) {
      goal = 1;
      seen.disconnect();
      if (still.matches) {
        k = 1;
        draw();
      }
    }
  }, { threshold: 0.7 });
  seen.observe(canvas);
  onTheme(draw);
  return {
    set(value) {
      seen.disconnect();
      k = goal = value;
      draw();
    },
  };
}
