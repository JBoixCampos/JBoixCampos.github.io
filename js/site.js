/*
 * The pages are complete without this file. It adds the theme button, the
 * project filters, the PDF button and the living figures, and it loads each
 * figure only when it is about to be seen.
 */
import { isDark, root } from './canvas.js';

const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;

/* Runs a change as an animated transition where the browser can. */
function animate(change) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !still) document.startViewTransition(change);
  else change();
}

/* Calls run once, when the element comes near the screen. */
function whenNear(element, run) {
  if (!element) return;
  const watch = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    watch.disconnect();
    run();
  }, { rootMargin: '300px' });
  watch.observe(element);
}

function setUpTheme() {
  $('theme').onclick = () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* private mode */ }
  };
}

function setUpFigures() {
  whenNear($('lattice'), async () => {
    const { startLattice } = await import('./lattice.js');
    startLattice($('lattice'));
  });
  whenNear($('blocks'), async () => {
    const { startBlocks } = await import('./blocks.js');
    const press = $('press');
    const blocks = startBlocks($('blocks'), (size, k) => {
      $('size').textContent = size;
      press.value = Math.round(k * 100);
      press.style.setProperty('--k', k);
    });
    press.oninput = () => blocks.set(press.value / 100);
  });
  // The cell is the heaviest thing here, so it waits until all else is done.
  const wake = async () => {
    const { startCell } = await import('./cell.js');
    startCell($('hero'), $('stage'));
  };
  const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 200));
  if ($('stage')) afterLoad(() => idle(wake));
}

/* Posters only move while they are on screen. */
function setUpPosters() {
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((e) => e.target.classList.toggle('playing', e.isIntersecting));
  });
  document.querySelectorAll('.live .poster').forEach((p) => watch.observe(p));
}

function setUpProjects() {
  const cards = [...document.querySelectorAll('.card')];
  const buttons = [...document.querySelectorAll('.filters button')];
  const show = (group) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.group === group));
    cards.forEach((c) => { c.hidden = group !== '' && c.dataset.group !== group; });
  };
  buttons.forEach((b) => { b.onclick = () => animate(() => show(b.dataset.group)); });
  cards.forEach((card) => {
    card.firstElementChild.onclick = (e) => {
      e.preventDefault();
      animate(() => {
        card.open = !card.open;
        card.scrollIntoView({ block: 'nearest' });
      });
    };
  });
  // A hash names a group (#software) or one project (#vivum).
  const follow = () => {
    const name = decodeURIComponent(location.hash.slice(1));
    const card = cards.find((c) => c.id === name);
    if (card) {
      show('');
      card.open = true;
      card.scrollIntoView();
    } else if (name && buttons.some((b) => b.dataset.group === name)) show(name);
  };
  follow();
  window.addEventListener('hashchange', follow);
  window.addEventListener('beforeprint', () => cards.forEach((c) => { c.open = true; }));
}

function setUpCv() {
  $('print').onclick = () => window.print();
  // Browsers name the PDF after the page title.
  const { title } = document;
  window.addEventListener('beforeprint', () => { document.title = 'Javier Boix Campos CV'; });
  window.addEventListener('afterprint', () => { document.title = title; });
}

function afterLoad(run) {
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
}

function setUpAnalytics() {
  const id = document.querySelector('meta[name="analytics"]')?.content;
  if (!id) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  afterLoad(() => {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(script);
  });
}

setUpTheme();
setUpFigures();
setUpPosters();
if (page === 'projects') setUpProjects();
if (page === 'cv') setUpCv();
setUpAnalytics();
