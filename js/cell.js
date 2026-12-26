/*
 * The living cell on the home page.
 *
 * It crawls like an amoeba: lobes swell and shrink in a seesaw, the ones that
 * face food (or the mouse) push hardest, and the body flows after them.
 * A WebGL2 fragment shader draws the result as one soft membrane.
 *
 * Use: startCell(hero, stage). The canvas fills `hero`; the cell lives in
 * `stage`, and replaces the still image there once its first frame is ready.
 * Without WebGL2 the image stays. With reduced motion one frame is drawn.
 */
import { isDark, onTheme, still } from './canvas.js';

const LOBES = 5;
const MITO = 10;
const DROPS = 5;

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;

// Colours are premultiplied throughout, so soft edges never turn grey.
const FRAG = `#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 res; uniform vec2 org; uniform float unit; uniform float t;
uniform vec2 body; uniform vec2 nuc;
uniform vec2 mid[${LOBES}]; uniform vec2 tip[${LOBES}];
uniform float grow[${LOBES}];
uniform vec3 mito[${MITO}];
uniform vec4 drop[${DROPS}]; // x, y, age, strength of its rings
uniform vec3 meal;
uniform vec3 cEdge, cRim, cWet, cBase, cDeep, cLight, cNuc, cGlow, cMito, cShade, cFood;
uniform float shade;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
// Gradient noise, about -.7 to .7. Rounder than value noise.
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 e = vec2(1., 0.);
  return mix(mix(dot(hash2(i) * 2. - 1., f), dot(hash2(i + e) * 2. - 1., f - e), u.x),
             mix(dot(hash2(i + e.yx) * 2. - 1., f - e.yx),
                 dot(hash2(i + e.xx) * 2. - 1., f - e.xx), u.x), u.y);
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * h * k / 6.;
}
float taper(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.);
  return length(pa - ba * h) - mix(ra, rb, h * h * (3. - 2. * h));
}
// One body with no lobes: broad, blunt lobes swell out of it and melt back.
float shape(vec2 p) {
  p += .035 * vec2(noise(p * 3.1 + t * .16), noise(p * 3.1 + 7.3 - t * .14));
  float d = length(p - body) - .185;
  for (int i = 0; i < ${LOBES}; i++) {
    float g = grow[i];
    float a = smin(taper(p, body, mid[i], .165, .125 + .02 * g),
                   taper(p, mid[i], tip[i], .125 + .02 * g, .078 + .04 * g), .08);
    d = smin(d, a, .16);
  }
  return d + noise(p * 7. + t * .3) * .014;
}
// Food seen through the gel, in a pale bubble. k goes from 1 to 0 as it melts.
vec3 inside(vec3 c, vec3 pale, vec3 food, float r, float k, float aa) {
  float bubble = .036 * (.35 + .65 * k);
  c = mix(c, pale, smoothstep(aa, -aa, r - bubble) * .55 * smoothstep(0., .4, k));
  return mix(c, food, smoothstep(aa, -aa, r - .02 * k) * smoothstep(0., .5, k) * .92);
}
vec4 over(vec4 under, vec3 c, float a) { return vec4(c * a, a) + under * (1. - a); }

void main() {
  vec2 p = (vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) - org) / unit;
  float aa = 1.1 / unit;
  vec4 col = vec4(0.);

  // Food: a dot with rings that spread from it.
  for (int i = 0; i < ${DROPS}; i++) {
    if (drop[i].z < 0.) continue;
    float r = length(p - drop[i].xy), age = drop[i].z;
    for (int k = 0; k < 2; k++) {
      float w = fract(age * .4 + float(k) * .5);
      float on = step(float(k) * .5, age * .4);
      col = over(col, cFood, on * drop[i].w * smoothstep(aa * 2., 0., abs(r - .03 - w * .19)) * (1. - w) * (1. - w) * .5);
    }
    col = over(col, cFood, smoothstep(aa, -aa, r - .02 * min(1., age * 5.)));
  }

  float far = length(p - body);
  if (far < 1.2) {
    float d = shape(p);
    // The shadow only needs working out where the cell does not cover it.
    if (d > -aa * 2.) {
      float s = smoothstep(.1, -.09, shape(p - vec2(.022, .06)));
      col = over(col, cShade, s * s * shade);
    }

    if (d < aa * 2.) {
      // Thickness: thin at the rim, full in the middle, with no crease.
      float h = 1. - exp(min(d, 0.) / .036);
      float core = exp(-far * far / .06);
      vec2 e = vec2(.005, 0.);
      vec2 g = vec2(shape(p + e.xy) - d, shape(p + e.yx) - d) / e.x;
      vec3 n = normalize(vec3(g * (1. - h) * 1.5, .55 + h));
      vec3 sun = normalize(vec3(-.5, -.65, .75));

      vec3 c = mix(cEdge, cBase, smoothstep(.1, .8, h));
      c = mix(c, cDeep, core * .5);

      // Actin: fine fibres combed along each lobe.
      for (int i = 0; i < ${LOBES}; i++) {
        vec2 ax = tip[i] - body;
        float len = length(ax); ax /= max(len, 1e-4);
        vec2 q = p - body;
        float u = dot(q, ax);
        float v = dot(q, vec2(-ax.y, ax.x));
        vec2 m = mid[i] - body;
        v -= dot(m, vec2(-ax.y, ax.x)) * sin(3.1416 * clamp(u / max(len, .01), 0., 1.));
        float band = exp(-v * v / .0028) * smoothstep(.07, .2, u) * smoothstep(len + .03, len - .1, u);
        float f = noise(vec2(v * 85. + float(i) * 9., u * 3.2 - t * .06));
        c = mix(c, cLight, smoothstep(.06, .42, f) * band * .16);
        c = mix(c, cDeep, smoothstep(.08, .45, -f) * band * .1);
      }

      // Everything inside travels with the body.
      vec2 in_ = p - body;
      vec2 nq = (p - nuc) * mat2(.92, -.39, .39, .92);
      float nd = length(nq * vec2(1., 1.22)) - .078 + noise(in_ * 9. + 3.) * .006;

      // Folded membranes around the nucleus.
      float er = sin(nd * 330. + noise(in_ * 13.) * 7.);
      float gap = smoothstep(-.12, .2, noise(in_ * 17. + 11.));
      c = mix(c, cLight, smoothstep(.35, 1., er) * smoothstep(.012, .022, nd) * smoothstep(.066, .03, nd) * gap * .34);

      // Vesicles: round, each drifting around its own place.
      vec2 gp = in_ * 21.;
      vec2 id = floor(gp), rnd = hash2(id);
      vec2 at = .5 + .2 * sin(t * (.4 + rnd * .5) + rnd.yx * 6.28);
      float vr = .07 + .12 * rnd.x * rnd.x;
      float vd = length(fract(gp) - at) - vr;
      float von = step(.5, rnd.y) * smoothstep(.45, .8, h) * smoothstep(.0, .02, nd);
      c = mix(c, cLight, smoothstep(.05, -.05, vd) * von * .5);

      for (int i = 0; i < ${MITO}; i++) {
        vec2 w = p - mito[i].xy;
        float ca = cos(mito[i].z), sa = sin(mito[i].z);
        w = vec2(ca * w.x + sa * w.y, -sa * w.x + ca * w.y);
        w.y += (w.x * w.x * 11. - .0025) * sin(t * .7 + float(i) * 2.);
        float m = length(vec2(max(abs(w.x) - .017, 0.), w.y)) - .0092;
        float on = smoothstep(aa, -aa, m) * smoothstep(.0, .012, nd);
        float folds = .5 + .5 * sin(w.x * 720. + sin(w.y * 300.));
        vec3 mc = mix(cMito, cDeep, smoothstep(-.0055, .0005, m) * .5 + folds * .16);
        mc = mix(mc, cLight, smoothstep(.004, -.001, length(w + vec2(.004, .0035)) - .003) * .35);
        c = mix(c, mc, on * .92);
      }

      // Food stays in sight all along: the cell flows over it, then melts it.
      for (int i = 0; i < ${DROPS}; i++) {
        if (drop[i].z >= 0.)
          c = inside(c, cLight, cFood, length(p - drop[i].xy), min(1., drop[i].z * 5.), aa);
      }
      if (meal.z >= 0.) c = inside(c, cLight, cFood, length(p - meal.xy), 1. - meal.z, aa);

      c = mix(c, cDeep, smoothstep(.035, -.01, nd - .004) * .4);
      float na = smoothstep(aa, -aa, nd);
      float dome = sqrt(clamp(-nd / .078, 0., 1.));
      vec3 nn = normalize(vec3(nq * vec2(1., 1.22) / .078 * (1. - dome * .35), .35 + dome));
      vec2 sn = (sun.xy) * mat2(.92, -.39, .39, .92);
      float lit = max(dot(nn, normalize(vec3(sn, sun.z))), 0.);
      vec3 nc = mix(cNuc * .62, cGlow, lit * lit * .75);
      float chrom = noise(nq * 34.) + .5 * noise(nq * 70. + 5.);
      nc = mix(nc, cNuc * .55, smoothstep(.0, .5, chrom) * .5);
      float nuo = length(nq - vec2(.018, .012)) - .017;
      nc = mix(nc, cNuc * .38, smoothstep(.006, -.006, nuo) * .85);
      nc = mix(nc, cGlow, smoothstep(.006, .0, abs(nd + .004)) * .45);
      nc += pow(lit, 26.) * .3;
      c = mix(c, nc, na);

      // Soft light over the whole gel, then a wet highlight and a clear rim.
      float diff = dot(n, sun);
      c *= .9 + .2 * diff;
      float wet = pow(max(dot(n, normalize(sun + vec3(0., 0., 1.))), 0.), 46.);
      c = mix(c, cWet, wet * .3 * smoothstep(0., .3, h) * (1. - h));
      c = mix(c, cRim, smoothstep(.011, .002, abs(d + .005)) * .7);

      float a = smoothstep(aa, -aa, d) * mix(.86, 1., smoothstep(.1, .6, h));
      col = over(col, clamp(c, 0., 1.), a);
    }
  }
  frag = col;
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const PALETTE = {
  light: {
    cBase: '#f0764b', cDeep: '#bb3a18', cLight: '#ffe6da', cNuc: '#27365a',
    cGlow: '#7f95c4', cMito: '#ffc3a6', cShade: '#8a4a30', cFood: '#111827', shade: 0.24,
    cEdge: '#ffe6da', cRim: '#ffe6da', cWet: '#ffffff',
  },
  dark: {
    cBase: '#e07b50', cDeep: '#8c3216', cLight: '#ffd6c3', cNuc: '#223052',
    cGlow: '#8199cb', cMito: '#ffbf9f', cShade: '#000000', cFood: '#e8e7e3', shade: 0.55,
    cEdge: '#6e2c18', cRim: '#c4633e', cWet: '#ffb08c',
  },
};

/* Compiles off the main thread where the browser can. */
async function compile(gl) {
  const later = gl.getExtension('KHR_parallel_shader_compile');
  const prog = gl.createProgram();
  [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(([type, src]) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  });
  gl.linkProgram(prog);
  while (later && !gl.getProgramParameter(prog, later.COMPLETION_STATUS_KHR)) {
    await new Promise((done) => { setTimeout(done, 30); });
    if (gl.isContextLost()) return null;
  }
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) return prog;
  console.warn('Cell shader:', gl.getProgramInfoLog(prog));
  return null;
}

export async function startCell(hero, stage) {
  const canvas = document.createElement('canvas');
  canvas.className = 'cell-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  const prog = gl && await compile(gl);
  if (!prog) return;
  let lost = false;
  // The browser may take the GPU away. The still image comes back then.
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    hero.classList.remove('awake');
    canvas.remove();
  });
  hero.prepend(canvas);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const cache = {};
  const u = (n) => (cache[n] = cache[n] || gl.getUniformLocation(prog, n));

  let unit = 300;           // px for one unit of cell space
  let org = [0, 0];         // centre of the stage, px
  let half = [1, 1];        // half size of the stage, units
  let scale = 1;
  let detail = 1;           // lowered when frames take too long
  let meal = null;          // the food being swallowed
  let time = 0;

  const body = { x: 0, y: 0, vx: 0, vy: 0 };
  const nuc = { x: 0, y: 0 };
  const lobes = Array.from({ length: LOBES }, (_, i) => ({
    a: i, len: 0.3, g: 0, tx: 0, ty: 0, seed: i * 1.7,
  }));
  const drops = [];
  let look = null;          // where the mouse is, if it is on the stage
  const mito = Array.from({ length: MITO }, (_, i) => ({
    lobe: i % LOBES, f: i < LOBES ? 0.42 : 0.95, side: (i + (i < LOBES ? 0 : 1)) % 2 ? 1 : -1,
  }));

  const clamp = (v, m) => Math.max(-m, Math.min(m, v));

  function spread() {
    for (let i = 0; i < LOBES; i++) lobes[i].a = -0.6 + ((i + 0.22 * Math.sin(i * 2.4)) / LOBES) * Math.PI * 2;
  }

  /* Distance from a point to the nearest arm of the cell. */
  function gap(x, y) {
    return Math.min(...lobes.map((m) => {
      const ax = m.tx - body.x;
      const ay = m.ty - body.y;
      const along = ((x - body.x) * ax + (y - body.y) * ay) / (ax * ax + ay * ay || 1);
      const f = Math.max(0, Math.min(1, along));
      return Math.hypot(x - body.x - ax * f, y - body.y - ay * f);
    }));
  }

  /* The first drop starts to melt, from the place where it is. */
  function swallow() {
    const d = drops.shift();
    meal = { dx: body.x - d.x, dy: body.y - d.y, age: 0 };
  }

  function step(dt) {
    time += dt;
    drops.forEach((d) => {
      d.age += dt;
      // Its rings die out as the first lobe reaches it.
      const reached = Math.hypot(d.x - body.x, d.y - body.y) < 0.42;
      d.rings = Math.max(0, Math.min(1, d.rings + (reached ? -dt : dt) / 0.4));
    });
    // Food first, then the mouse. With neither, it strolls around the middle.
    const goal = drops[0] || look || {
      x: Math.cos(time * 0.23 + 2.6) * 0.5 * half[0],
      y: Math.sin(time * 0.31 + 2.6) * 0.4 * half[1],
    };
    const dx = goal.x - body.x;
    const dy = goal.y - body.y;
    const dist = Math.hypot(dx, dy);
    const toGoal = Math.atan2(dy, dx);
    // Only the lobe that faces the goal best steers towards it.
    const lead = lobes.reduce((a, m) => (
      Math.cos(toGoal - m.a) > Math.cos(toGoal - a.a) ? m : a));
    let px = 0;
    let py = 0;
    for (let i = 0; i < LOBES; i++) {
      const m = lobes[i];
      // Lobes repel each other, so they stay spread around the body.
      let turn = 0;
      for (let j = 0; j < LOBES; j++) {
        if (j === i) continue;
        const diff = Math.atan2(Math.sin(m.a - lobes[j].a), Math.cos(m.a - lobes[j].a));
        turn += Math.sign(diff || 1) * Math.exp(-Math.abs(diff) * 1.3);
      }
      const face = Math.cos(toGoal - m.a);
      if (m === lead) turn += Math.sin(toGoal - m.a) * 1.4;
      m.a += (turn * 0.9 + Math.sin(time * 0.7 + m.seed * 3) * 0.12) * dt;
      const seesaw = 0.5 + 0.5 * Math.sin(time * 1.9 + i * Math.PI + m.seed * 0.3);
      const drive = Math.max(0, face) ** 2;
      const want = 0.13 + 0.03 * Math.sin(m.seed * 5) + 0.09 * seesaw + 0.24 * drive;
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
    const speed = 0.32 * (drops[0] ? Math.min(1, dist * 3 + 0.2) : Math.min(0.6, dist));
    const mag = Math.hypot(px, py) || 1;
    const k = Math.min(1, dt * 2.4);
    body.vx += ((px / mag) * speed - body.vx) * k;
    body.vy += ((py / mag) * speed - body.vy) * k;
    body.x = clamp(body.x + body.vx * dt, Math.max(0.02, half[0] - 0.26));
    body.y = clamp(body.y + body.vy * dt, Math.max(0.02, half[1] - 0.26));
    nuc.x += (body.x - body.vx * 0.18 - nuc.x) * Math.min(1, dt * 5);
    nuc.y += (body.y - body.vy * 0.18 - nuc.y) * Math.min(1, dt * 5);
    if (meal) {
      meal.age += dt / 1.8;
      if (meal.age >= 1) meal = null;
    }
    if (drops[0]) {
      if (dist < 0.21) swallow();
      else if (goal.age > 14) drops.shift();
    }
  }

  function feed(x, y) {
    drops.push({
      x: clamp(x, Math.max(0.02, half[0] - 0.12)),
      y: clamp(y, Math.max(0.02, half[1] - 0.12)),
      age: 0,
      rings: 1,
    });
    if (drops.length > DROPS) drops.shift();
  }

  function colours() {
    const set = PALETTE[isDark() ? 'dark' : 'light'];
    Object.entries(set).forEach(([k, v]) => (
      typeof v === 'number' ? gl.uniform1f(u(k), v) : gl.uniform3fv(u(k), rgb(v))));
  }

  function draw() {
    gl.uniform2f(u('res'), canvas.width, canvas.height);
    gl.uniform2f(u('org'), org[0] * scale, org[1] * scale);
    gl.uniform1f(u('unit'), unit * scale);
    gl.uniform1f(u('t'), time);
    const left = meal ? 1 - meal.age ** 2 * 0.6 : 0;
    gl.uniform3f(u('meal'), meal ? body.x - meal.dx * left : 0,
      meal ? body.y - meal.dy * left : 0, meal ? meal.age : -1);
    gl.uniform2f(u('body'), body.x, body.y);
    gl.uniform2f(u('nuc'), nuc.x, nuc.y);
    const tips = [];
    const mids = [];
    lobes.forEach((m, i) => {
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
    gl.uniform1fv(u('grow'), lobes.map((m) => m.g));
    const mt = [];
    mito.forEach((o, i) => {
      const m = lobes[o.lobe];
      const f = o.f + 0.08 * Math.sin(time * 0.5 + i);
      const ex = m.mx - body.x;
      const ey = m.my - body.y;
      const el = Math.hypot(ex, ey) || 1;
      const off = o.side * (o.f < 0.5 ? 0.05 : 0.035);
      const r = (0.09 + f * 0.1) / el;
      mt.push(body.x + ex * r - (ey / el) * off, body.y + ey * r + (ex / el) * off,
        Math.atan2(ey, ex) + 0.3 * Math.sin(i * 2.3));
    });
    gl.uniform3fv(u('mito'), mt);
    const dr = [];
    for (let i = 0; i < DROPS; i++) {
      const d = drops[i];
      dr.push(d ? d.x : 0, d ? d.y : 0, d ? d.age : -1, d ? d.rings : 0);
    }
    gl.uniform4fv(u('drop'), dr);
    paint();
  }

  /* Shades only the boxes that hold the cell or some food. */
  function paint() {
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const box = (x0, y0, x1, y1) => {
      const px = (v, o) => Math.round((v * unit + o) * scale);
      const left = px(x0, org[0]);
      const bottom = canvas.height - px(y1, org[1]);
      gl.scissor(left, bottom, px(x1, org[0]) - left, canvas.height - px(y0, org[1]) - bottom);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const xs = [body.x, ...lobes.map((m) => m.tx)];
    const ys = [body.y, ...lobes.map((m) => m.ty)];
    const room = 0.36;      // the body's own width and its shadow
    box(Math.min(...xs) - room, Math.min(...ys) - room,
      Math.max(...xs) + room, Math.max(...ys) + room);
    drops.forEach((d) => box(d.x - room, d.y - room, d.x + room, d.y + room));
  }

  function resize() {
    const h = hero.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    if (!h.width || !s.width) return;
    // Cap the pixels shaded per frame to keep phones cool.
    scale = detail * Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.2e6 / (h.width * h.height)));
    const wide = Math.round(h.width * scale);
    const high = Math.round(h.height * scale);
    if (canvas.width !== wide) canvas.width = wide;
    if (canvas.height !== high) canvas.height = high;
    gl.viewport(0, 0, canvas.width, canvas.height);
    unit = Math.max(230, Math.min(720, Math.min(s.width * 0.8, s.height * 0.95))); // as in style.css
    org = [s.left - h.left + s.width / 2, s.top - h.top + s.height / 2];
    half = [s.width / 2 / unit, s.height / 2 / unit];
    draw();                 // a new size empties the canvas
  }

  spread();
  colours();
  resize();
  // The first frame is the same on every screen: it is the one in art/cell.webp,
  // so nothing jumps when the canvas takes over from the image.
  const room = half;
  half = [0.53, 0.53];
  feed(-0.42, 0.19);
  // Run ahead so that the first frame already shows a stretched cell.
  for (let i = 0; i < 70; i++) step(1 / 60);
  half = room;
  drops.length = 0;
  meal = null;
  draw();

  hero.classList.add('awake');

  let visible = true;
  let running = false;
  let last = 0;
  const SPAN = 45;          // frames measured before judging the speed
  let frames = 0;
  let spent = 0;
  let slow = 0;             // spans in a row that were too slow
  let before = 0;           // ms per frame before the last cut in detail
  let settled = false;

  /* Cuts the detail when frames take long, but only keeps the cut if it helps:
     a phone that saves battery draws 30 frames a second however easy they are. */
  function adapt(took) {
    spent += Math.min(took, 100);
    frames += 1;
    if (settled || frames < SPAN) return;
    const mean = spent / frames;
    frames = 0;
    spent = 0;
    if (before && mean > before * 0.9) {
      detail /= 0.64;
      settled = true;
      resize();
      return;
    }
    before = 0;
    slow = mean > 24 ? slow + 1 : 0;
    if (slow < 2 || detail < 0.5) return;
    slow = 0;
    before = mean;
    detail *= 0.64;
    resize();
  }

  function frame(now) {
    if (!visible || lost || still.matches) {
      running = false;
      return;
    }
    const took = now - last;
    last = now;
    adapt(took);
    step(Math.min(0.04, took / 1000));
    draw();
    requestAnimationFrame(frame);
  }
  function run() {
    if (running || !visible || lost || still.matches) return;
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
  still.addEventListener('change', run);
  onTheme(() => {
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
    if (still.matches || e.target.closest('a, button')) return;
    const h = hero.getBoundingClientRect();
    if (drops[0] && gap(drops[0].x, drops[0].y) < 0.12) swallow();
    drops.length = 0;
    feed((e.clientX - h.left - org[0]) / unit, (e.clientY - h.top - org[1]) / unit);
  });
}
