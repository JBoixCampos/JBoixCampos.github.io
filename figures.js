/*
 * Figures other than the hero cell:
 *   startLattice(canvas)            cells choosing branches on a hexagonal grid
 *   startBlocks(canvas, opts)       megabytes collapsing into a small chain
 *   startRoute(svg, opts)           order the stops, then meet the optimum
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
  window.startLattice = function (canvas) {
    const ctx = canvas.getContext('2d');
    let nodes = [];
    let cells = [];
    let R = 60;
    let signal = null;
    const tone = {};
    function tones() {
      const probe = document.createElement('i');
      canvas.after(probe);
      ['accent', 'channel', 'raise', 'ink'].forEach((k) => {
        probe.style.color = `var(--${k})`;
        tone[k] = getComputedStyle(probe).color;
      });
      probe.remove();
    }
    tones();
    window.addEventListener('themechange', () => {
      if (!canvas.isConnected) return;
      tones();
      draw();
    });

    function build({ w, h }) {
      R = Math.max(46, Math.min(74, w / 9));
      const byKey = new Map();
      nodes = [];
      const at = (x, y) => {
        const key = `${Math.round(x)},${Math.round(y)}`;
        for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const hit = byKey.get(`${Math.round(x) + ox},${Math.round(y) + oy}`);
          if (hit) return hit;
        }
        const node = { x, y, next: [] };
        byKey.set(key, node);
        nodes.push(node);
        return node;
      };
      const dx = Math.sqrt(3) * R;
      for (let r = -1; r * 1.5 * R < h + 2 * R; r++) {
        for (let c = -1; c * dx < w + 2 * dx; c++) {
          const cx = c * dx + (r % 2 ? dx / 2 : 0);
          const cy = r * 1.5 * R;
          const ring = [0, 1, 2, 3, 4, 5].map((i) => {
            const a = (Math.PI / 180) * (60 * i - 90);
            return at(cx + R * Math.cos(a), cy + R * Math.sin(a));
          });
          ring.forEach((n, i) => {
            const m = ring[(i + 1) % 6];
            if (!n.next.includes(m)) n.next.push(m);
            if (!m.next.includes(n)) m.next.push(n);
          });
        }
      }
      const inner = nodes.filter((n) => n.next.length === 3
        && n.x > R * 0.5 && n.x < w - R * 0.5 && n.y > R * 0.5 && n.y < h - R * 0.5);
      const count = Math.max(4, Math.min(9, Math.round((w * h) / 52000)));
      cells = [];
      for (let i = 0; i < count && inner.length; i++) {
        const n = inner[Math.floor(((i * 0.618 + 0.21) % 1) * inner.length)];
        cells.push(decide({ from: n.next[0], at: n, trail: [n.next[0]], t: i * 0.7 }));
      }
    }

    function decide(c) {
      c.mode = 'sense';
      c.k = 0;
      c.wait = 2.4 + Math.random() * 2.2;
      c.options = c.at.next.filter((n) => n !== c.from);
      if (!c.options.length) c.options = [c.from];
      const { w, h } = size;
      const good = c.options.filter((n) => n.next.length === 3
        && n.x > 0 && n.x < w && n.y > 0 && n.y < h);
      const pool = good.length ? good : [c.from];
      c.pick = pool[Math.floor(Math.random() * pool.length)];
      if (signal) {
        // Follow the signal: hops still to go were counted from its node.
        const best = [...c.at.next].sort((a, b) => a.hops - b.hops)[0];
        if (c.at.hops > 0) c.pick = best;
        if (!c.options.includes(c.pick)) c.options.push(c.pick);
        c.wait = 0.7 + Math.random() * 0.5;
      }
      return c;
    }

    function release(x, y) {
      const gap = (n) => (n.x - x) ** 2 + (n.y - y) ** 2;
      const node = nodes.reduce((a, b) => (gap(b) < gap(a) ? b : a));
      nodes.forEach((n) => { n.hops = Infinity; });
      node.hops = 0;
      const queue = [node];
      for (const n of queue) {
        n.next.forEach((m) => {
          if (m.hops === Infinity) { m.hops = n.hops + 1; queue.push(m); }
        });
      }
      signal = { node, age: 0 };
      cells.forEach((c) => { if (c.mode === 'sense') decide(c); });
    }

    function step(dt) {
      if (signal) {
        signal.age += dt;
        if (signal.age > 16) signal = null;
      }
      cells.forEach((c) => {
        c.t += dt;
        if (c.mode === 'sense') {
          c.k += dt / c.wait;
          if (c.k >= 1) { c.mode = 'go'; c.k = 0; }
        } else {
          c.k += dt / (signal ? 1 : 1.9);
          if (c.k >= 1) {
            c.trail.push(c.at);
            if (c.trail.length > 6) c.trail.shift();
            c.from = c.at;
            c.at = c.pick;
            decide(c);
          }
        }
      });
    }

    const toward = (a, b, k) => [mix(a.x, b.x, k), mix(a.y, b.y, k)];

    function line(pts, width, colour, alpha) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function disc(x, y, r, colour) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }

    function draw() {
      const { w, h } = size;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = ctx.lineJoin = 'round';
      const wide = R * 0.36;
      ctx.lineWidth = wide;
      ctx.strokeStyle = tone.channel;
      ctx.beginPath();
      nodes.forEach((n) => n.next.forEach((m) => {
        if (n.x < m.x || (n.x === m.x && n.y < m.y)) {
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(m.x, m.y);
        }
      }));
      ctx.stroke();
      if (signal) {
        const { node, age } = signal;
        const fade = Math.min(1, (16 - age) / 2);
        for (let i = 0; i < 3; i++) {
          const f = (age * 0.4 + i / 3) % 1;
          ctx.globalAlpha = (1 - f) * 0.7 * fade;
          ctx.strokeStyle = tone.ink;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 10 + f * R * 2.2, 0, 7);
          ctx.stroke();
        }
        ctx.globalAlpha = fade;
        disc(node.x, node.y, 9, tone.ink);
        ctx.globalAlpha = 1;
      }

      cells.forEach((c) => {
        const xy = (n) => [n.x, n.y];
        for (let i = 1; i < c.trail.length; i++) {
          line([xy(c.trail[i - 1]), xy(c.trail[i])], 2.5, tone.accent, (i / c.trail.length) * 0.5);
        }
        let x = c.at.x;
        let y = c.at.y;
        if (c.trail.length) line([xy(c.trail[c.trail.length - 1]), [x, y]], 2.5, tone.accent, 0.5);
        const body = tone.accent;
        if (c.mode === 'sense') {
          // Two arms compete: as one grows the other shrinks.
          const tail = toward(c.at, c.from, 0.5 * (1 - ease(Math.min(1, c.k * 2.5))) + 0.14);
          line([tail, [x, y]], wide * 0.6, body, 1);
          c.options.forEach((o, i) => {
            const swing = 0.5 + 0.5 * Math.sin(c.t * 2.6 + i * Math.PI);
            const win = o === c.pick ? 1 : 0;
            const late = Math.max(0, (c.k - 0.7) / 0.3);
            const len = mix(0.2 + 0.42 * swing, win ? 0.72 : 0.12, late);
            const end = toward(c.at, o, len);
            line([[x, y], end], wide * 0.34, body, 1);
            disc(end[0], end[1], wide * (0.2 + 0.22 * len), body);
          });
        } else {
          const k = ease(c.k);
          [x, y] = toward(c.at, c.pick, k);
          const head = toward(c.at, c.pick, Math.min(1, 0.72 + 0.28 * c.k));
          const tail = toward(c.at, c.pick, Math.max(0, k * 1.25 - 0.4));
          line([tail, [x, y]], wide * 0.5, body, 1);
          line([[x, y], head], wide * 0.4, body, 1);
          disc(head[0], head[1], wide * 0.38, body);
        }
        disc(x, y, wide * 0.62, body);
        disc(x, y, wide * 0.3, tone.raise);
      });
    }

    const size = fit(canvas, () => {});
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      release(e.clientX - r.left, e.clientY - r.top);
    });
    const watch = new ResizeObserver(() => {
      if (!canvas.isConnected) return;
      signal = null;
      build(size);
      for (let i = 0; i < 60; i++) step(0.05);
      draw();
    });
    watch.observe(canvas);
    loop(canvas, (dt) => { step(dt); draw(); });
  };

  /* ── Megabytes ─────────────────────────────────────────────────── */
  window.startBlocks = function (canvas, { from, to, onChange }) {
    const ctx = canvas.getContext('2d');
    let k = still.matches ? 1 : 0;
    let goal = k;
    let size = null;

    function draw() {
      const { w, h } = size;
      if (!w) return;
      const css = getComputedStyle(canvas);
      const ink = css.color;
      const hot = css.outlineColor;
      ctx.clearRect(0, 0, w, h);
      // The largest square that lets every block fit.
      let s = Math.sqrt((w * h) / from);
      while (Math.floor(w / s) * Math.floor(h / s) < from) s -= 0.25;
      const cols = Math.floor(w / s);
      const rows = Math.ceil(from / cols);
      const box = s * 0.84;
      const gap = (w - box) / (to - 1);
      const midY = (rows * s) / 2;
      const keep = Array.from({ length: to }, (_, i) => Math.round(((i + 0.5) * from) / to));
      const home = (i) => [(i % cols) * s + s / 2, Math.floor(i / cols) * s + s / 2];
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
        ctx.strokeRect(x - box / 2 + 0.5, y - box / 2 + 0.5, box - 1, box - 1);
        if (p < 1) {
          const b = box * (1 - p);
          const swirl = Math.sin(p * Math.PI) * s * 1.6;
          ctx.globalAlpha = 1;
          ctx.fillStyle = ink;
          ctx.fillRect(mix(x, ex, p) - b / 2 + swirl * Math.cos(i), mix(y, ey, p) - b / 2
            + swirl * Math.sin(i), b, b);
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
        ctx.fillRect(mix(x, ex, p) - box / 2, mix(y, ey, p) - box / 2, box, box);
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

  /* ── The route game ────────────────────────────────────────────── */
  const FLAME = 'M0 15C-20 9-10-6-7-18-2-12 0-10 1-7 4-12 4-16 3-22 14-12 21 10 0 15z';

  /* Shortest open route through all points (Held-Karp, exact). */
  function shortest(pts) {
    const n = pts.length;
    const d = pts.map((a) => pts.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])));
    const full = (1 << n) - 1;
    const cost = Array.from({ length: full + 1 }, () => Array(n).fill(Infinity));
    const prev = Array.from({ length: full + 1 }, () => Array(n).fill(-1));
    for (let i = 0; i < n; i++) cost[1 << i][i] = 0;
    for (let set = 1; set <= full; set++) {
      for (let i = 0; i < n; i++) {
        if (cost[set][i] === Infinity) continue;
        for (let j = 0; j < n; j++) {
          if (set & (1 << j)) continue;
          const to = set | (1 << j);
          const c = cost[set][i] + d[i][j];
          if (c < cost[to][j]) { cost[to][j] = c; prev[to][j] = i; }
        }
      }
    }
    let i = cost[full].indexOf(Math.min(...cost[full]));
    const order = [];
    for (let set = full; i >= 0;) {
      order.push(i);
      const p = prev[set][i];
      set ^= 1 << i;
      i = p;
    }
    return order;
  }

  window.startRoute = function (svg, { stops, onChange }) {
    let pts = [];
    let mine = [];
    let best = [];
    let lastWidth = 0;
    const measure = (o) => o.slice(1).reduce((sum, p, i) =>
      sum + Math.hypot(pts[p][0] - pts[o[i]][0], pts[p][1] - pts[o[i]][1]), 0);
    const trace = (o) => `M${o.map((i) => pts[i].map(Math.round).join(' ')).join('L')}`;

    function render() {
      const done = mine.length === stops;
      svg.innerHTML = `<path class="best" d="${done ? trace(best) : 'M0 0'}" pathLength="100"/>
        <path class="mine" d="${mine.length ? trace(mine) : 'M0 0'}"/>
        ${pts.map(([x, y], i) => {
    const at = mine.indexOf(i);
    return `<g data-i="${i}" role="button" tabindex="0" class="${at < 0 ? '' : 'on'}"
          aria-label="Falla ${i + 1}${at < 0 ? '' : `, stop ${at + 1}`}"
          transform="translate(${Math.round(x)} ${Math.round(y)})"><circle r="25"/>
          ${at < 0 ? `<path d="${FLAME}"/>` : `<text y="7">${at + 1}</text>`}</g>`;
  }).join('')}`;
      const over = done ? measure(mine) / measure(best) - 1 : null;
      onChange({ count: mine.length, stops, over });
    }

    function pick(i) {
      if (mine.length === stops) return;
      const at = mine.indexOf(i);
      if (at === -1) mine.push(i);
      else if (at === mine.length - 1) mine.pop();
      else return;
      render();
      svg.querySelector(`[data-i="${i}"]`).focus({ preventScroll: true });
    }

    function fresh() {
      const { width: w, height: h } = svg.getBoundingClientRect();
      lastWidth = w;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      pts = [];
      let gap = Math.sqrt((w * h) / stops) * 0.85;
      while (pts.length < stops) {
        const p = [34 + Math.random() * (w - 68), 34 + Math.random() * (h - 68)];
        if (pts.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > gap)) pts.push(p);
        else gap *= 0.998;
      }
      best = shortest(pts);
      mine = [];
      render();
    }

    const target = (e) => e.target.closest('[data-i]');
    svg.addEventListener('click', (e) => { if (target(e)) pick(Number(target(e).dataset.i)); });
    svg.addEventListener('keydown', (e) => {
      if (target(e) && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        pick(Number(target(e).dataset.i));
      }
    });
    const watch = new ResizeObserver(() => {
      if (!svg.isConnected) return;
      if (Math.abs(svg.getBoundingClientRect().width - lastWidth) > 1) fresh();
    });
    watch.observe(svg);
    return {
      fresh,
      retry() { mine = []; render(); },
      undo() { if (mine.length < stops) { mine.pop(); render(); } },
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

  /* Projects without a picture get a cluster of cells, always the same one. */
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
