/*
 * The living cell on the home page.
 *
 * A small simulation moves a body and its arms: arms lengthen and shorten in
 * a seesaw, the ones that point at food (or at the mouse) pull hardest, and
 * the body follows.
 * A WebGL2 fragment shader draws the result as one soft membrane.
 *
 * startCell(hero, stage) returns { setArms }. The canvas fills `hero`; the
 * cell stays inside `stage`. Without WebGL2 the hero shows a plain drawing
 * made in CSS. With reduced motion one still frame is drawn.
 */
(function () {
  'use strict';

  const MAX_ARMS = 6;
  const MITO = 12;
  const DROPS = 5;

  const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;

  const FRAG = `#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 res; uniform vec2 org; uniform float unit; uniform float t;
uniform int arms;
uniform vec2 body; uniform vec2 nuc;
uniform vec2 mid[${MAX_ARMS}]; uniform vec2 tip[${MAX_ARMS}];
uniform float grow[${MAX_ARMS}];
uniform vec3 mito[${MITO}];
uniform vec3 drop[${DROPS}];
uniform vec3 cBase, cDeep, cLight, cNuc, cMito, cShade, cFood;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
float taper(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.);
  return length(pa - ba * h) - mix(ra, rb, h);
}
float shape(vec2 p) {
  float d = length(p - body) - .155;
  for (int i = 0; i < ${MAX_ARMS}; i++) {
    if (i >= arms) break;
    float g = grow[i];
    float a = taper(p, body, mid[i], .095, .044);
    a = min(a, taper(p, mid[i], tip[i], .044, .022));
    // A leading arm ends in a flat, ruffled fan.
    vec2 dir = normalize(tip[i] - mid[i] + 1e-5);
    vec2 q = p - tip[i];
    q = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
    float r = .028 + .05 * g;
    float fan = (length(q * vec2(1.5, .82)) - r) * .8;
    fan += .007 * g * sin(atan(q.y, q.x) * 9. + t * 2.);
    a = smin(a, fan, .05);
    d = smin(d, a, .11);
  }
  return d + (noise(p * 9. + t * .35) - .5) * .014;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 p = (px - org) / unit;
  vec4 col = vec4(0.);

  // Food: a solid dot with rings that spread from it.
  for (int i = 0; i < ${DROPS}; i++) {
    if (drop[i].z < 0.) continue;
    float r = length(p - drop[i].xy), age = drop[i].z;
    float dotA = smoothstep(.004, -.004, r - .024 * min(1., age * 5.));
    float ring = 0.;
    for (int k = 0; k < 2; k++) {
      float w = fract(age * .45 + float(k) * .5);
      ring += smoothstep(.007, 0., abs(r - .03 - w * .2)) * (1. - w) * .55;
    }
    float al = max(dotA, ring);
    col = mix(col, vec4(cFood, 1.), al);
  }

  float far = length(p - body);
  if (far < 1.25) {
    float sh = shape(p - vec2(.03, .055));
    float s = smoothstep(.07, -.07, sh) * .26;
    col = vec4(mix(cShade, col.rgb, col.a * (1. - s)), max(col.a, s));

    float d = shape(p);
    float aa = 1.4 / unit;
    float inside = smoothstep(aa, -aa, d);
    if (d < .02) {
      float h = clamp(-d / .13, 0., 1.);
      h = sqrt(1. - (1. - h) * (1. - h));
      vec2 e = vec2(.006, 0.);
      vec2 g = vec2(shape(p + e.xy) - d, shape(p + e.yx) - d) / e.x;
      float light = dot(g, normalize(vec2(-.6, -.8))) * (1. - h);

      vec3 c = mix(cLight, cBase, smoothstep(0., .55, h));
      c = mix(c, cDeep, smoothstep(.45, 1., h) * .55);

      // Actin: fine fibres that run out along the arms.
      vec2 rel = p - body;
      float ang = atan(rel.y, rel.x);
      float fib = noise(vec2(ang * 26., far * 5. - t * .16));
      fib = smoothstep(.56, .8, fib) * smoothstep(.12, .24, far);
      c = mix(c, cLight, fib * .5);
      // Vesicles drifting in the cytoplasm.
      float ves = noise(p * 46. - vec2(t * .22, t * .13));
      c = mix(c, cLight, smoothstep(.79, .87, ves) * .55 * h);

      for (int i = 0; i < ${MITO}; i++) {
        vec2 u = vec2(cos(mito[i].z), sin(mito[i].z)) * .021;
        vec2 bend = vec2(-u.y, u.x) * .35 * sin(t + float(i));
        float m = min(taper(p, mito[i].xy - u, mito[i].xy + bend, .0095, .0105),
                      taper(p, mito[i].xy + bend, mito[i].xy + u, .0105, .0095));
        c = mix(c, cMito, smoothstep(.002, -.002, m));
        c = mix(c, cBase, smoothstep(.0015, -.0015, abs(m + .0055) - .0008) * .6);
      }

      vec2 n = (p - nuc) * mat2(.92, -.39, .39, .92);
      float nd = length(n * vec2(1., 1.28)) - .083
        + (noise(p * 14. + t * .1) - .5) * .008;
      float na = smoothstep(.003, -.003, nd);
      vec3 nc = mix(cNuc, cDeep, smoothstep(-.02, .003, nd) * .4);
      nc = mix(nc, vec3(.05, .07, .13), smoothstep(.52, .75, noise(n * 34. + 7.)) * .4);
      nc = mix(nc, vec3(1.), .8 * smoothstep(.05, -.02, length(n + vec2(.03, .033)) - .012) * .38);
      nc = mix(nc, cDeep, smoothstep(.003, -.003, length(n - vec2(.018, .012)) - .019) * .9);
      c = mix(c, nc, na);

      c += light * .3 * (1. - na * .6);
      c = mix(c, cLight, smoothstep(.013, .003, abs(d + .008)) * .75);
      col = mix(col, vec4(c, 1.), inside);
    }
  }
  frag = vec4(col.rgb * col.a, col.a);
}`;

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  const PALETTE = {
    light: {
      cBase: '#ee7a52', cDeep: '#b93a17', cLight: '#ffe3d6',
      cNuc: '#2c3a58', cMito: '#fff4ee', cShade: '#6b5a4c', cFood: '#111827',
    },
    dark: {
      cBase: '#dd7f56', cDeep: '#7c2f16', cLight: '#ffd9c8',
      cNuc: '#26324d', cMito: '#ffeee6', cShade: '#000000', cFood: '#e8e7e3',
    },
  };

  function compile(gl) {
    const prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(([type, src]) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('Cell shader:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  window.startCell = function (hero, stage) {
    const canvas = document.createElement('canvas');
    canvas.className = 'cell-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
    const prog = gl && compile(gl);
    if (!prog) {
      stage.classList.add('no-webgl');
      return { setArms() {} };
    }
    hero.prepend(canvas);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const cache = {};
    const u = (n) => (cache[n] = cache[n] || gl.getUniformLocation(prog, n));

    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let unit = 300;           // px for one unit of cell space
    let org = [0, 0];         // centre of the stage, px
    let half = [1, 1];        // half size of the stage, units
    let scale = 1;
    let n = 4;
    let time = 0;
    let idle = 1.2;           // seconds until the next self-made drop

    const body = { x: 0, y: 0, vx: 0, vy: 0 };
    const nuc = { x: 0, y: 0 };
    const arms = Array.from({ length: MAX_ARMS }, (_, i) => ({
      a: i, len: 0.3, g: 0, tx: 0, ty: 0, seed: i * 1.7,
    }));
    const drops = [];
    let look = null;          // where the mouse is, if it is on the stage
    const mito = Array.from({ length: MITO }, (_, i) => ({
      arm: i % MAX_ARMS, f: 0.25 + ((i * 0.37) % 0.6), side: i % 2 ? 1 : -1,
    }));

    const clamp = (v, m) => Math.max(-m, Math.min(m, v));

    function spread() {
      for (let i = 0; i < n; i++) arms[i].a = -0.5 + (i / n) * Math.PI * 2;
    }

    function step(dt) {
      time += dt;
      drops.forEach((d) => { d.age += dt; });
      const goal = drops[0] || look;
      if (!goal) {
        idle -= dt;
        if (idle <= 0) {
          feed((Math.random() * 1.5 - 0.75) * half[0], (Math.random() * 1.5 - 0.75) * half[1]);
          idle = 1.5;
        }
      }
      const dx = goal ? goal.x - body.x : 0;
      const dy = goal ? goal.y - body.y : 0;
      const dist = Math.hypot(dx, dy);
      const toGoal = Math.atan2(dy, dx);
      let px = 0;
      let py = 0;
      for (let i = 0; i < n; i++) {
        const m = arms[i];
        // Arms repel each other, so they stay spread around the body.
        let turn = 0;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const diff = Math.atan2(Math.sin(m.a - arms[j].a), Math.cos(m.a - arms[j].a));
          turn += Math.sign(diff || 1) * Math.exp(-Math.abs(diff) * n * 0.32);
        }
        const face = goal ? Math.cos(toGoal - m.a) : 0;
        if (face > 0.6) turn += Math.sin(toGoal - m.a) * 1.4;
        m.a += (turn * 0.9 + Math.sin(time * 0.7 + m.seed * 3) * 0.12) * dt;
        const seesaw = 0.5 + 0.5 * Math.sin(time * 1.9 + i * Math.PI + m.seed * 0.3);
        const drive = Math.max(0, face) ** 2;
        const want = 0.3 + 0.17 * seesaw + 0.33 * drive;
        m.len += (want - m.len) * Math.min(1, dt * 2.2);
        m.g += (Math.min(1, drive * 0.85 + seesaw * 0.35) - m.g) * Math.min(1, dt * 2.5);
        const wx = clamp(body.x + Math.cos(m.a) * m.len, half[0]);
        const wy = clamp(body.y + Math.sin(m.a) * m.len, half[1]);
        // Tips grip the ground: the trailing ones let go late.
        const grip = 1.6 + 4 * drive;
        m.tx += (wx - m.tx) * Math.min(1, dt * grip);
        m.ty += (wy - m.ty) * Math.min(1, dt * grip);
        const pull = drive * (0.55 + 0.45 * seesaw);
        px += Math.cos(m.a) * pull;
        py += Math.sin(m.a) * pull;
      }
      const speed = goal ? (0.62 - 0.075 * n) * (drops[0] ? Math.min(1, dist * 3 + 0.2) : Math.min(0.6, dist)) : 0;
      const mag = Math.hypot(px, py) || 1;
      const k = Math.min(1, dt * 2.4);
      body.vx += ((px / mag) * speed - body.vx) * k;
      body.vy += ((py / mag) * speed - body.vy) * k;
      body.x = clamp(body.x + body.vx * dt, Math.max(0.02, half[0] - 0.2));
      body.y = clamp(body.y + body.vy * dt, Math.max(0.02, half[1] - 0.2));
      nuc.x += (body.x - body.vx * 0.18 - nuc.x) * Math.min(1, dt * 5);
      nuc.y += (body.y - body.vy * 0.18 - nuc.y) * Math.min(1, dt * 5);
      if (drops[0] && (dist < 0.17 || goal.age > 14)) drops.shift();
    }

    function feed(x, y) {
      drops.push({
        x: clamp(x, Math.max(0.02, half[0] - 0.12)),
        y: clamp(y, Math.max(0.02, half[1] - 0.12)),
        age: 0,
      });
      if (drops.length > DROPS) drops.shift();
    }

    function colours() {
      const set = PALETTE[window.isDark() ? 'dark' : 'light'];
      Object.keys(set).forEach((k) => gl.uniform3fv(u(k), rgb(set[k])));
    }

    function draw() {
      gl.uniform2f(u('res'), canvas.width, canvas.height);
      gl.uniform2f(u('org'), org[0] * scale, org[1] * scale);
      gl.uniform1f(u('unit'), unit * scale);
      gl.uniform1f(u('t'), time);
      gl.uniform1i(u('arms'), n);
      gl.uniform2f(u('body'), body.x, body.y);
      gl.uniform2f(u('nuc'), nuc.x, nuc.y);
      const tips = [];
      const mids = [];
      arms.forEach((m, i) => {
        const ex = m.tx - body.x;
        const ey = m.ty - body.y;
        const bend = 0.16 * Math.sin(time * 0.8 + m.seed * 2.1 + i);
        m.mx = body.x + ex * 0.52 - ey * bend;
        m.my = body.y + ey * 0.52 + ex * bend;
        tips.push(m.tx, m.ty);
        mids.push(m.mx, m.my);
      });
      gl.uniform2fv(u('tip'), tips);
      gl.uniform2fv(u('mid'), mids);
      gl.uniform1fv(u('grow'), arms.map((m) => m.g));
      const mt = [];
      mito.forEach((o, i) => {
        const m = arms[o.arm % n];
        const f = o.f + 0.08 * Math.sin(time * 0.5 + i);
        const ex = m.mx - body.x;
        const ey = m.my - body.y;
        const el = Math.hypot(ex, ey) || 1;
        const off = o.side * 0.034 * (1.1 - f);
        const r = 0.09 / el + f * (1 - 0.09 / el);
        mt.push(body.x + ex * r - (ey / el) * off, body.y + ey * r + (ex / el) * off,
          Math.atan2(ey, ex) + 0.4 * Math.sin(i * 2.3));
      });
      gl.uniform3fv(u('mito'), mt);
      const dr = [];
      for (let i = 0; i < DROPS; i++) {
        const d = drops[i];
        dr.push(d ? d.x : 0, d ? d.y : 0, d ? d.age : -1);
      }
      gl.uniform3fv(u('drop'), dr);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function resize() {
      const h = hero.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      if (!h.width || !s.width) return;
      // Cap the pixels shaded per frame to keep phones cool.
      scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.3e6 / (h.width * h.height)));
      canvas.width = Math.round(h.width * scale);
      canvas.height = Math.round(h.height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      unit = Math.max(210, Math.min(560, Math.min(s.width, s.height) * 0.86));
      org = [s.left - h.left + s.width / 2, s.top - h.top + s.height / 2];
      half = [s.width / 2 / unit - 0.06, s.height / 2 / unit - 0.06];
      if (still.matches) draw();
    }

    spread();
    colours();
    resize();
    feed(half[0] * 0.62, -half[1] * 0.45);
    // Run ahead so that the first frame already shows a stretched cell.
    for (let i = 0; i < 70; i++) step(1 / 60);
    draw();

    let visible = true;
    let running = false;
    let last = 0;
    function frame(now) {
      if (!canvas.isConnected || !visible || still.matches) {
        running = false;
        return;
      }
      step(Math.min(0.04, (now - last) / 1000));
      last = now;
      draw();
      requestAnimationFrame(frame);
    }
    function run() {
      if (running || still.matches) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
    const sizeWatch = new ResizeObserver(resize);
    sizeWatch.observe(hero);
    const viewWatch = new IntersectionObserver((e) => {
      visible = e[e.length - 1].isIntersecting;
      if (visible) run();
    });
    viewWatch.observe(hero);
    window.addEventListener('themechange', () => {
      if (!canvas.isConnected) return;
      colours();
      draw();
    });
    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const h = hero.getBoundingClientRect();
      const x = (e.clientX - h.left - org[0]) / unit;
      const y = (e.clientY - h.top - org[1]) / unit;
      look = Math.abs(x) < half[0] && Math.abs(y) < half[1] ? { x, y } : null;
    });
    hero.addEventListener('pointerleave', () => { look = null; });
    hero.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      const h = hero.getBoundingClientRect();
      drops.length = 0;
      feed((e.clientX - h.left - org[0]) / unit, (e.clientY - h.top - org[1]) / unit);
      if (still.matches) draw();
    });

    return {
      setArms(count) {
        for (let i = n; i < count; i++) {
          Object.assign(arms[i], { len: 0.05, g: 0, tx: body.x, ty: body.y });
        }
        n = count;
        spread();
        if (still.matches) {
          for (let i = 0; i < 90; i++) step(1 / 60);
          draw();
        }
      },
    };
  };
})();
