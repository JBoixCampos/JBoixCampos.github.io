/* Cells choosing branches on a hexagonal micropattern. */

import { ease, fit, loop, mix, onTheme, still } from './canvas.js';

/*
 * A cell sits on a node with one arm per channel. While it is sensing, the
 * arms swing in a seesaw; then one wins, reaches the next node, and the body
 * follows. Every length eases towards a target, so a new signal only changes
 * where the cells lean. Nothing they are doing is ever cut short.
 */
export function startLattice(canvas) {
  const ctx = canvas.getContext('2d');
  const tone = {};
  let nodes = [];
  let cells = [];
  let pulses = [];          // the last one leads while it is alive
  let hurry = 0;            // 0 wandering, 1 following a signal
  let R = 60;
  let built = '';

  const chase = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
  const lead = () => {
    const p = pulses[pulses.length - 1];
    return p && !p.ending ? p : null;
  };

  function tones() {
    const probe = document.createElement('i');
    canvas.after(probe);
    ['accent', 'channel', 'raise', 'ink'].forEach((k) => {
      probe.style.color = `var(--${k})`;
      tone[k] = getComputedStyle(probe).color;
    });
    probe.remove();
  }

  function build({ w, h }) {
    R = Math.max(50, Math.min(74, w / 7));
    const byKey = new Map();
    nodes = [];
    pulses = [];
    const at = (x, y) => {
      for (const ox of [0, -1, 1]) {
        for (const oy of [0, -1, 1]) {
          const hit = byKey.get(`${Math.round(x) + ox},${Math.round(y) + oy}`);
          if (hit) return hit;
        }
      }
      const node = { x, y, next: [], hops: 0 };
      byKey.set(`${Math.round(x)},${Math.round(y)}`, node);
      nodes.push(node);
      return node;
    };
    const dx = Math.sqrt(3) * R;
    for (let r = -1; r * 1.5 * R < h + 2 * R; r++) {
      for (let c = -1; c * dx < w + 2 * dx; c++) {
        const ring = [0, 1, 2, 3, 4, 5].map((i) => {
          const a = (Math.PI / 180) * (60 * i - 90);
          return at(c * dx + (r % 2 ? dx / 2 : 0) + R * Math.cos(a), r * 1.5 * R + R * Math.sin(a));
        });
        ring.forEach((n, i) => {
          const m = ring[(i + 1) % 6];
          if (!n.next.includes(m)) n.next.push(m);
          if (!m.next.includes(n)) m.next.push(n);
        });
      }
    }
    const pad = R * 0.4;
    nodes.forEach((n) => {
      n.open = n.next.length === 3 && n.x > pad && n.x < w - pad && n.y > pad && n.y < h - pad;
    });
    const inner = nodes.filter((n) => n.open);
    const count = Math.min(inner.length, Math.max(4, Math.min(8, Math.round((w * h) / 48000))));
    cells = [];
    for (let i = 0; cells.length < count && i < 200; i++) {
      const n = inner[Math.floor(((i * 0.618 + 0.21) % 1) * inner.length)];
      if (cells.some((c) => Math.hypot(c.at.x - n.x, c.at.y - n.y) < R * 1.5)) continue;
      cells.push({
        at: n, from: null, pick: null, arms: n.next.map(() => 0), k: (i * 0.37) % 0.8,
        clock: i * 1.3, u: 0, moving: false, nx: n.x, ny: n.y, trail: [],
      });
    }
  }

  /* Nobody enters a node that another cell holds or is heading for. */
  const free = (n, me) => n.open && cells.every((c) => c === me || (c.at !== n && c.pick !== n));

  /* The arm a cell would commit to right now, or -1 to stay and wait. */
  function choose(c) {
    const next = c.at.next;
    const open = next.map((_, i) => i).filter((i) => free(next[i], c));
    if (lead()) {
      const good = open.filter((i) => next[i].hops < c.at.hops);
      return good.length ? good.reduce((a, b) => (c.arms[b] > c.arms[a] ? b : a)) : -1;
    }
    const ahead = open.filter((i) => next[i] !== c.from);
    const pool = ahead.length ? ahead : open;
    return pool.length ? pool.reduce((a, b) => (c.arms[b] > c.arms[a] ? b : a)) : -1;
  }

  function stepCell(c, dt) {
    c.clock += dt;
    if (c.moving) {
      c.u = Math.min(1, c.u + dt / mix(1.7, 1.05, hurry));
      const i = c.at.next.indexOf(c.pick);
      c.arms[i] = chase(c.arms[i], 1, 6, dt);
      if (c.u === 1) {
        // Hand over to the next node; the tail is still behind, as an arm.
        const tail = 1 - tailAt(1);
        c.trail.push({ x: c.at.x, y: c.at.y, age: 0 });
        c.from = c.at;
        c.at = c.pick;
        c.pick = null;
        c.arms = c.at.next.map((n) => (n === c.from ? tail : 0));
        c.moving = false;
        c.u = 0;
        c.k = 0;
      }
      return;
    }
    if (c.pick) {
      let ready = true;
      c.arms.forEach((len, i) => {
        const win = c.at.next[i] === c.pick;
        c.arms[i] = chase(len, win ? 1 : 0, win ? 4.5 : 5, dt);
        if (win ? c.arms[i] < 0.86 : c.arms[i] > 0.03) ready = false;
      });
      c.moving = ready;
      return;
    }
    const led = lead();
    const home = led && c.at.hops === 0;
    let turn = 0;
    c.arms.forEach((len, i) => {
      const n = c.at.next[i];
      const back = n === c.from;
      const swing = 0.5 + 0.5 * Math.sin(c.clock * 2.3 + (back ? 0 : turn++) * Math.PI);
      let want = back ? 0.12 : 0.2 + 0.36 * swing;
      if (led) want = n.hops < c.at.hops ? 0.42 + 0.22 * swing : 0.14 + 0.08 * swing;
      if (home) want = 0.16 + 0.05 * swing;
      c.arms[i] = chase(len, n.open ? want : 0.08, 3.2, dt);
    });
    c.k = Math.min(1, c.k + dt / mix(3.4, 0.75, hurry));
    if (c.k === 1) {
      const i = choose(c);
      if (i >= 0) c.pick = c.at.next[i];
    }
  }

  const tailAt = (u) => ease(Math.max(0, Math.min(1, (u - 0.28) / 1.15)));

  function step(dt) {
    hurry = chase(hurry, lead() ? 1 : 0, 3, dt);
    const led = lead();
    pulses.forEach((p) => {
      p.age += dt;
      p.show = chase(p.show, p.ending ? 0 : 1, p.ending ? 2.5 : 9, dt);
    });
    // The signal lingers a little after the first cell reaches it.
    if (led) {
      if (cells.some((c) => c.at === led.node && !c.moving)) led.met += dt;
      if (led.met > 3 || led.age > 20) led.ending = true;
    }
    pulses = pulses.filter((p) => !p.ending || p.show > 0.01);
    cells.forEach((c) => {
      stepCell(c, dt);
      c.trail.forEach((t) => { t.age += dt; });
      c.trail = c.trail.filter((t) => t.age < 9);
      const { x, y } = where(c);
      // The nucleus trails the body a little, but never leaves it.
      const dx = chase(c.nx, x, 9, dt) - x;
      const dy = chase(c.ny, y, 9, dt) - y;
      const hold = 1 / (1 + Math.hypot(dx, dy) / (R * 0.09));
      c.nx = x + dx * hold;
      c.ny = y + dy * hold;
    });
  }

  function release(x, y) {
    const gap = (n) => (n.x - x) ** 2 + (n.y - y) ** 2;
    const node = nodes.filter((n) => n.open).reduce((a, b) => (gap(b) < gap(a) ? b : a));
    nodes.forEach((n) => { n.hops = Infinity; });
    node.hops = 0;
    const queue = [node];
    for (const n of queue) {
      n.next.forEach((m) => {
        if (m.hops === Infinity && m.open) { m.hops = n.hops + 1; queue.push(m); }
      });
    }
    pulses.forEach((p) => { p.ending = true; });
    pulses.push({ node, age: 0, show: 0, met: 0, ending: false });
  }

  const along = (a, b, k) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) });
  const where = (c) => (c.moving ? along(c.at, c.pick, ease(c.u)) : c.at);

  function disc(p, r, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /* An arm: broad where it leaves the body, thin at the neck, round tip. */
  function limb(a, b, r) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) return;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const neck = r * 0.36;
    const tip = r * (0.4 + 0.22 * Math.min(1, len / R));
    const m = along(a, b, 0.5);
    const at = (p, side) => [p.x - uy * side, p.y + ux * side];
    ctx.beginPath();
    ctx.moveTo(...at(a, r * 0.95));
    ctx.quadraticCurveTo(...at(along(a, b, 0.28), neck), ...at(m, neck));
    ctx.lineTo(...at(b, neck));
    ctx.lineTo(...at(b, -neck));
    ctx.lineTo(...at(m, -neck));
    ctx.quadraticCurveTo(...at(along(a, b, 0.28), -neck), ...at(a, -r * 0.95));
    ctx.fill();
    disc(b, tip, tone.accent);
  }

  function draw() {
    const { w, h } = size;
    const r = R * 0.2;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = R * 0.34;
    ctx.strokeStyle = tone.channel;
    ctx.beginPath();
    nodes.forEach((n) => n.next.forEach((m) => {
      if (n.x < m.x || (n.x === m.x && n.y < m.y)) {
        ctx.moveTo(n.x, n.y);
        ctx.lineTo(m.x, m.y);
      }
    }));
    ctx.stroke();

    pulses.forEach(({ node, age, show }) => {
      ctx.strokeStyle = tone.ink;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const f = age * 0.38 - i / 3;
        if (f < 0) continue;
        ctx.globalAlpha = (1 - (f % 1)) ** 2 * 0.55 * show;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 8 + (f % 1) * R * 1.9, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      disc(node, 8 * show, tone.ink);
    });

    ctx.strokeStyle = tone.accent;
    ctx.lineWidth = 2.5;
    cells.forEach((c) => {
      const path = [...c.trail, { ...c.at, age: 0 }, where(c)];
      for (let i = 1; i < path.length; i++) {
        ctx.globalAlpha = 0.45 * Math.max(0, 1 - path[i - 1].age / 9);
        ctx.beginPath();
        ctx.moveTo(path[i - 1].x, path[i - 1].y);
        ctx.lineTo(path[i].x, path[i].y);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    cells.forEach((c) => {
      const p = where(c);
      ctx.fillStyle = tone.accent;
      c.arms.forEach((len, i) => {
        const n = c.at.next[i];
        if (!c.moving) limb(p, along(c.at, n, len), r);
        else if (n === c.pick) {
          limb(p, along(c.at, n, Math.max(len, ease(c.u))), r);
          limb(p, along(c.at, n, tailAt(c.u)), r);
        }
      });
      disc(p, r * (1.12 + 0.04 * Math.sin(c.clock * 1.7)), tone.accent);
      disc({ x: c.nx, y: c.ny }, r * 0.5, tone.raise);
    });
  }

  tones();
  const size = fit(canvas, (s) => {
    const key = `${Math.round(s.w)}x${Math.round(s.h)}`;
    if (key !== built && s.w) {
      built = key;
      build(s);
      for (let i = 0; i < 240; i++) step(1 / 60);
    }
    draw();
  });
  canvas.addEventListener('click', (e) => {
    if (still.matches || paused) return;
    const box = canvas.getBoundingClientRect();
    release(e.clientX - box.left, e.clientY - box.top);
  });
  onTheme(() => {
    tones();
    draw();
  });
  let paused = false;
  const button = canvas.parentElement.querySelector('.motion');
  button.hidden = still.matches;
  button.onclick = () => {
    paused = !paused;
    button.setAttribute('aria-pressed', paused);
  };
  loop(canvas, (dt) => {
    if (paused) return;
    step(dt);
    draw();
  });
}
