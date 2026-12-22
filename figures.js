/*
 * Figures other than the hero cell:
 *   startLattice(canvas)            cells choosing branches on a hexagonal grid
 *   startBlocks(canvas, opts)       megabytes collapsing into a small chain
 *   posterArt(name, seed)           SVG picture for a project
 * They pause off screen and stay still with prefers-reduced-motion.
 */
(function () {
  'use strict';

  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* Runs tick(dt) while the element is on screen. */
  function loop(el, tick) {
    let on = false;
    let running = false;
    let last = 0;
    function frame(now) {
      if (!on || !el.isConnected) {
        running = false;
        return;
      }
      tick(Math.min(0.05, (now - last) / 1000));
      last = now;
      requestAnimationFrame(frame);
    }
    const watch = new IntersectionObserver((e) => {
      on = e[e.length - 1].isIntersecting && !still.matches;
      if (on && !running) {
        running = true;
        last = performance.now();
        requestAnimationFrame(frame);
      }
    });
    watch.observe(el);
  }

  function fit(canvas, draw) {
    const size = { w: 0, h: 0 };
    const measure = () => {
      if (!canvas.isConnected) return;
      const r = canvas.getBoundingClientRect();
      const k = Math.min(devicePixelRatio || 1, 2);
      size.w = r.width;
      size.h = r.height;
      canvas.width = Math.round(r.width * k);
      canvas.height = Math.round(r.height * k);
      canvas.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
      draw(size);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(canvas);
    return size;
  }

  const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
  const mix = (a, b, k) => a + (b - a) * k;

  /* ── Cells on a hexagonal micropattern ─────────────────────────── */
  /*
   * A cell sits on a node with one arm per channel. While it is sensing, the
   * arms swing in a seesaw; then one wins, reaches the next node, and the body
   * follows. Every length eases towards a target, so a new signal only changes
   * where the cells lean. Nothing they are doing is ever cut short.
   */
  window.startLattice = function (canvas) {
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
      const box = canvas.getBoundingClientRect();
      release(e.clientX - box.left, e.clientY - box.top);
      if (still.matches) {
        for (let i = 0; i < 300; i++) step(1 / 60);
        draw();
      }
    });
    window.addEventListener('themechange', () => {
      if (!canvas.isConnected) return;
      tones();
      draw();
    });
    loop(canvas, (dt) => { step(dt); draw(); });
    return { cells: () => cells.map((c) => ({ ...where(c), arms: [...c.arms], node: c.at })) };
  };

  /* ── Megabytes ─────────────────────────────────────────────────── */
  window.startBlocks = function (canvas, { from, to, onChange }) {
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
      let s = Math.sqrt((w * h) / from) * 1.2;
      while (Math.floor(w / s - 0.5) * Math.floor(h / (s * SLIM) - 0.2) < from) s -= 0.1;
      const cols = Math.floor(w / s - 0.5);
      s = w / (cols + 0.5);
      const rows = Math.ceil(from / cols);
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
        if (still.matches) draw();
      }
    }, { threshold: 0.7 });
    seen.observe(canvas);
    window.addEventListener('themechange', () => { if (canvas.isConnected) draw(); });
    return {
      set(value) {
        seen.disconnect();
        k = goal = value;
        draw();
      },
    };
  };

  /* ── Posters ───────────────────────────────────────────────────── */
  const V = 'var(--art-ink)';
  const P = 'var(--art-soft)';
  const O = 'var(--art-hot)';
  const L = 'var(--art-grey)';
  const W = '#ffffff';
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const rect = (x, y, w, h, r, fill, more = '') =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
  const dot = (x, y, r, fill, more = '') =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;

  function hand(x, extra) {
    const n = extra ? 5 : 4;
    const tops = extra ? [92, 74, 66, 72, 90] : [88, 70, 68, 84];
    const step = 66 / n;
    return `<g transform="translate(${x} 0)">
      ${rect(0, 34, 126, 172, 10, W)}${rect(9, 43, 108, 138, 4, extra ? O : V)}
      ${many(n, (i) => rect(34 + i * step, tops[i], step - 2.5, 76, 6, P,
    extra && i === 4 ? 'class="a-wiggle"' : ''))}
      <path d="M34 122h${66 - 2.5}v30q0 29-31 29t-32-29z" fill="${P}"/>
      <path d="M40 150L20 124" stroke="${P}" stroke-width="14" stroke-linecap="round"/>
      ${rect(9, 189, 62, 7, 3.5, L)}</g>`;
  }

  const ART = {
    poll: () => `${rect(38, 24, 244, 150, 10, W)}
      ${rect(58, 42, 120, 10, 5, V)}
      ${[62, 96, 40, 74].map((h, i) => rect(62 + i * 52, 158 - h, 38, h, 4, i === 1 ? O : L,
    `class="a-bar" style="--i:${i}"`)).join('')}
      ${[34, 126, 218].map((x, i) => `<g class="a-bob" style="--i:${i}">
        ${rect(x, 142, 66, 112, 12, O)}${rect(x + 6, 150, 54, 96, 7, V)}
        ${many(4, (j) => rect(x + 12, 160 + j * 18, 42, 12, 4, j === (i ? 1 : 2) ? P : W))}
      </g>`).join('')}`,
    hands: () => hand(26, false) + hand(168, true),
    article: () => `${rect(66, 22, 188, 230, 8, W)}
      ${rect(86, 42, 128, 12, 6, V)}${rect(86, 62, 84, 8, 4, L)}
      ${rect(86, 84, 148, 78, 6, V)}
      <path d="M94 142C118 142 120 100 144 104S176 148 226 96" fill="none" stroke="${P}"
        stroke-width="5" stroke-linecap="round"/>
      <circle r="8" fill="${O}" class="a-curve"/>
      ${many(5, (i) => dot(100 + i * 30, 190, 10, i < 4 ? O : L,
    `class="a-pop" style="--i:${i}"`))}
      ${rect(86, 214, 148, 7, 3.5, L)}${rect(86, 228, 110, 7, 3.5, L)}`,
    stamp: () => `<g transform="rotate(-5 160 120)">${rect(52, 26, 216, 220, 4, W)}
      ${rect(70, 42, 180, 18, 3, V)}${rect(70, 68, 180, 3, 0, V)}
      ${rect(70, 82, 180, 13, 3, V)}${rect(70, 101, 132, 13, 3, V)}
      ${rect(70, 126, 84, 66, 3, L)}<path d="M70 192l28-34 20 20 14-14 22 28z" fill="${V}"/>
      ${many(6, (i) => rect(164, 126 + i * 12, i === 5 ? 50 : 86, 6, 3, L))}
      ${many(3, (i) => rect(70, 204 + i * 12, i === 2 ? 120 : 180, 6, 3, L))}</g>
      <g class="a-stamp"><g transform="rotate(-14 168 150)">
      ${rect(84, 116, 168, 66, 8, W, `stroke="${O}" stroke-width="8"`)}
      <text x="168" y="166" text-anchor="middle" font-size="46" font-weight="900"
        fill="${O}" letter-spacing="3">FAKE</text></g></g>`,
    path: () => `${dot(250, 66, 30, O)}
      <path d="M0 150Q70 88 150 132T320 104V260H0z" fill="${L}"/>
      <path d="M0 186Q90 140 180 176T320 158V260H0z" fill="${V}"/>
      <path d="M34 262C60 214 150 236 150 204S84 180 128 158 196 150 206 126"
        fill="none" stroke="${W}" stroke-width="13" stroke-linecap="round"/>
      <circle r="9" fill="${O}" class="a-walk"/>
      <path d="M160 86l46-28 46 28z" fill="${V}"/>${rect(164, 112, 84, 10, 0, V)}
      ${many(4, (i) => rect(170 + i * 21, 88, 9, 25, 0, V))}`,
    map: () => `${rect(0, 0, 320, 260, 0, W, 'opacity=".35"')}
      <path d="M-10 196Q90 150 160 186T330 150" stroke="${P}" stroke-width="30" fill="none"/>
      <path d="M60 -10V270M176 -10L196 270M268 -10V270M-10 70H330M-10 132H330M-10 238H330"
        stroke="${W}" stroke-width="10" fill="none"/>
      ${[[92, 92, V], [222, 62, O], [140, 172, O], [250, 196, V]].map(([x, y, c], i) =>
    `<g class="a-drop" style="--i:${i}"><g transform="translate(${x} ${y})">
        <path d="M0 34C-34 2-26-32 0-32S34 2 0 34z" fill="${c}"/>
        <path d="M-13-5L0-17 13-5V9H-13z" fill="${W}"/></g></g>`).join('')}`,
    circle: () => `${dot(160, 130, 92, 'none', `stroke="${W}" stroke-width="12"`)}
      <circle cx="160" cy="130" r="92" fill="none" stroke="${V}" stroke-width="12"
        stroke-linecap="round" pathLength="100" class="a-ring" transform="rotate(-90 160 130)"/>
      ${many(7, (i) => {
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
    const c = [W, P, L][i % 3];
    return `<g class="a-pop" style="--i:${i}">
      <g transform="translate(${160 + 92 * Math.cos(a)} ${130 + 92 * Math.sin(a)})">
      ${dot(0, 0, 25, V)}${dot(0, 0, 21, c)}${dot(0, -5, 7, V)}
      <path d="M-12 14Q0-4 12 14z" fill="${V}"/></g></g>`;
  })}
      ${rect(134, 104, 52, 52, 8, W)}
      ${[[140, 110], [166, 110], [140, 136]].map(([x, y]) => rect(x, y, 14, 14, 2, V)).join('')}
      ${rect(168, 138, 5, 5, 0, V)}${rect(175, 145, 5, 5, 0, V)}${rect(161, 145, 5, 5, 0, V)}`,
    gauge: () => `<path d="M50 190A110 110 0 0 1 270 190" fill="none" stroke="${P}"
        stroke-width="34"/>
      <path d="M50 190A110 110 0 0 1 270 190" fill="none" stroke="${O}" stroke-width="34"
        pathLength="100" stroke-dasharray="32 100"/>
      <path d="M50 190A110 110 0 0 1 270 190" fill="none" stroke="${W}" stroke-width="34"
        pathLength="100" stroke-dasharray="0 72 28 100"/>
      <g class="a-needle"><path d="M152 190L160 98 168 190z" fill="${V}"/></g>
      ${dot(160, 190, 17, V)}
      <text x="50" y="228" text-anchor="middle" font-size="20" font-weight="700" fill="${V}">0</text>
      <text x="270" y="228" text-anchor="middle" font-size="20" font-weight="700"
        fill="${V}">100</text>`,
    hub: () => `${dot(160, 130, 88, W)}
      <g fill="none" stroke="${L}" stroke-width="4"><circle cx="160" cy="130" r="88"/>
      <ellipse cx="160" cy="130" rx="38" ry="88"/><path d="M160 42V218M72 130H248M84 86H236M84 174H236"/></g>
      <g stroke="${V}" stroke-width="5" stroke-linecap="round">${[[92, 84], [226, 72], [252, 150], [198, 206], [86, 184]]
    .map(([x, y]) => `<path d="M148 122L${x} ${y}"/>`).join('')}</g>
      ${[[92, 84], [226, 72], [252, 150], [198, 206], [86, 184]].map(([x, y], i) =>
    dot(x, y, 14, i % 2 ? V : P, `stroke="${V}" stroke-width="4" class="a-pop" style="--i:${i}"`)).join('')}
      ${dot(148, 122, 23, O, `stroke="${W}" stroke-width="6"`)}`,
    // Quiet on purpose: no motion and no accent colour.
    scale: () => `${rect(0, 0, 320, 260, 0, V)}
      ${many(11, (r) => many(17, (c) => rect(16 + c * 17.2, 20 + r * 18.6, 12.5, 5.5, 0, L,
    `opacity="${(0.34 + 0.05 * r).toFixed(2)}"`)))}
      <path d="M16 230H304" stroke="${W}" stroke-width="1.5"/>
      ${dot(160, 238.4, 1.7, W)}<path d="M160 240.4v5" stroke="${W}" stroke-width="2.4" stroke-linecap="round"/>`,
    site: () => `${rect(34, 32, 252, 196, 12, W)}<path d="M34 62V44q0-12 12-12h228q12 0 12 12v18z" fill="${V}"/>
      ${[52, 68, 84].map((x, i) => dot(x, 47, 5, [O, P, L][i])).join('')}
      ${rect(52, 78, 104, 14, 7, V)}${rect(52, 100, 84, 7, 3.5, L)}${rect(52, 113, 66, 7, 3.5, L)}
      ${rect(52, 130, 50, 18, 9, O, 'class="a-bob"')}
      ${dot(224, 114, 34, P)}<path d="M190 114H258M224 80V148" stroke="${W}" stroke-width="4"/>
      <ellipse cx="224" cy="114" rx="15" ry="34" fill="none" stroke="${W}" stroke-width="4"/>
      ${[52, 130, 208].map((x, i) => rect(x, 166, 60, 44, 7, [L, V, P][i], `class="a-pop" style="--i:${i}"`)).join('')}`,
    stage: () => `${rect(40, 24, 240, 122, 8, V)}
      ${[92, 62, 118, 44].map((w, i) => rect(60, 44 + i * 21, w, 12, 6, i === 2 ? O : L,
    `class="a-grow" style="--i:${i}"`)).join('')}
      ${dot(226, 92, 17, P)}<path d="M194 172v-26q0-30 32-30t32 30v26z" fill="${O}"/>
      <path d="M200 146h52l-7 46h-38z" fill="${W}"/>${rect(0, 190, 320, 70, 0, L)}
      ${many(6, (i) => `<g class="a-bob" style="--i:${i}">${dot(30 + i * 52, 214, 17, V)}
        <path d="M${2 + i * 52} 272q0-36 28-36t28 36z" fill="${V}"/></g>`)}`,
    laptop: () => `${rect(58, 40, 204, 142, 12, V)}${rect(70, 52, 180, 118, 5, W)}
      <path d="M34 186h252l-14 22q-3 4-9 4H57q-6 0-9-4z" fill="${L}"/>
      <g stroke="${L}" stroke-width="3">${[78, 111, 144].map((y) => [94, 128].map((z) =>
    `<path d="M100 ${y}L160 ${z}"/>`).join('')).join('')}<path d="M160 94L220 111M160 128L220 111"/></g>
      ${[78, 111, 144].map((y, i) => dot(100, y, 10, P, `class="a-pop" style="--i:${i}"`)).join('')}
      ${[94, 128].map((y, i) => dot(160, y, 10, V, `class="a-pop" style="--i:${i + 3}"`)).join('')}
      ${dot(220, 111, 13, O, 'class="a-pop" style="--i:5"')}`,
    meal: () => `${dot(160, 126, 82, W)}${dot(160, 126, 60, 'none', `stroke="${L}" stroke-width="3"`)}
      <path d="M160 126V74a52 52 0 0 1 50 38z" fill="${O}"/>
      <path d="M156 132L110 154a52 52 0 0 1 40-79z" fill="${P}"/>
      <path d="M163 133l48-14a52 52 0 0 1-94 42z" fill="${V}"/>
      <g fill="none" stroke="${V}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M52 62V34H80M240 34H268V62M268 190V218H240M80 218H52V190"/></g>
      ${rect(66, 122, 188, 5, 2.5, O, 'class="a-scan"')}`,
    chat: () => `<path d="M40 38h150q16 0 16 16v44q0 16-16 16H78l-26 22v-22H40q-14 0-14-16V54q0-16 14-16z" fill="${W}"/>
      ${rect(46, 58, 118, 10, 5, L)}${rect(46, 80, 80, 10, 5, L)}
      <path d="M280 104H124q-16 0-16 16v88q0 16 16 16h118l26 22v-22h12q14 0 14-16v-88q0-16-14-16z" fill="${V}"/>
      ${[38, 66, 26, 82, 54, 44].map((h, i) => rect(128 + i * 25, 210 - h, 16, h, 3, i === 3 ? O : P,
    `class="a-bar" style="--i:${i}"`)).join('')}`,
    route: () => {
      const pts = [[36, 214], [82, 150], [58, 84], [128, 52], [168, 112], [146, 190],
        [218, 218], [276, 164], [240, 92]];
      return `<path d="M${pts.map((p) => p.join(' ')).join('L')}" fill="none" stroke="${W}"
        stroke-width="7" stroke-linejoin="round" stroke-linecap="round" pathLength="100"
        class="a-route"/>
        ${pts.slice(0, -1).map(([x, y], i) => dot(x, y, 12, V, `class="a-pop" style="--i:${i}"`)
    + dot(x, y, 5, P)).join('')}
        <g class="a-flame"><path d="M240 100C190 86 218 50 226 22 238 36 240 40 244 48 250 34 250 26
          248 12 276 36 292 84 240 100z" fill="${V}"/>
        <path d="M241 96C216 86 230 66 238 54 254 70 264 86 241 96z" fill="${P}"/></g>`;
    },
  };

  /*
   * New projects need no picture: without "art" in projects.json they get
   * this cluster of cells, drawn from the name, so each one keeps its own.
   */
  function cluster(seed) {
    let s = 7;
    for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 99991;
    const rnd = () => (s = (s * 7919 + 101) % 99991) / 99991;
    return many(9, (i) => {
      const x = 44 + (i % 3) * 112 + rnd() * 24;
      const y = 40 + Math.floor(i / 3) * 84 + rnd() * 20;
      const r = 34 + rnd() * 22;
      const fill = [P, L, W, V][Math.floor(rnd() * 4)];
      return `<g class="a-bob" style="--i:${i}">${dot(x, y, r, fill)}
        ${dot(x + rnd() * 12 - 6, y + rnd() * 12 - 6, r * 0.34, fill === V ? O : V)}</g>`;
    });
  }

  window.posterArt = function (name, seed) {
    if (name === 'none') return '';
    const inner = ART[name] ? ART[name]() : cluster(seed);
    return `<svg class="art" viewBox="0 0 320 260" preserveAspectRatio="xMidYMid slice"
      aria-hidden="true">${inner}</svg>`;
  };
})();
