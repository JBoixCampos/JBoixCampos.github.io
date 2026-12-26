/* What the figures share: theme, animation loop, sizing and easing. */

export const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/* Whether to stay still: the system asks for it, or a pause button was used. */
export const still = {
  get matches() { return calm.matches || root.dataset.motion === 'off'; },
};
const systemDark = matchMedia('(prefers-color-scheme: dark)');

export const isDark = () => (
  root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);

/* Calls run whenever the page changes between light and dark. */
export function onTheme(run) {
  systemDark.addEventListener('change', run);
  const watch = new MutationObserver(run);
  watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
}

/* Calls run whenever a pause button is used. */
export function onMotion(run) {
  const watch = new MutationObserver(run);
  watch.observe(root, { attributes: true, attributeFilter: ['data-motion'] });
}

/* Runs tick(dt) while the element is on screen and nothing asks for calm. */
export function loop(el, tick) {
  let seen = false;
  let running = false;
  let last = 0;
  function frame(now) {
    if (!seen || still.matches) {
      running = false;
      return;
    }
    tick(Math.min(0.05, (now - last) / 1000));
    last = now;
    requestAnimationFrame(frame);
  }
  const start = () => {
    if (!seen || running || still.matches) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  const watch = new IntersectionObserver((e) => {
    seen = e[e.length - 1].isIntersecting;
    start();
  });
  watch.observe(el);
  onMotion(start);
}

export function fit(canvas, draw) {
  const size = { w: 0, h: 0 };
  const measure = () => {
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

export const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
export const mix = (a, b, k) => a + (b - a) * k;
