/*
 * The pages are complete without this file. It adds the theme button, the
 * project filters, the cookie question and the living figures,
 * and it loads each figure only when it is about to be seen.
 */
import { isDark, root } from './canvas.js';
import { setUpConsent } from './consent.js';

const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 600px)');

let moving = null;          // the last transition and its card

/* Moves the cards to their new places, the active one above the others. */
function rearrange(change, active) {
  if (!document.startViewTransition || calm.matches || phone.matches) {
    change();
    active?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (moving?.active) moving.active.style.viewTransitionName = '';
  const mine = { active };
  moving = mine;
  root.classList.add('moving');
  if (active) {
    active.style.viewTransitionName = 'active';
    root.style.setProperty('--active', getComputedStyle(active).backgroundColor);
  }
  const { finished, ready } = document.startViewTransition(change);
  ready.catch(() => {});    // skipped, because another one started
  finished.finally(() => {
    if (moving !== mine) return;    // another one has taken over
    moving = null;
    root.classList.remove('moving');
    if (!active) return;
    active.style.viewTransitionName = '';
    active.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

/* Unfolds or folds the text of a card in place. A tap halfway turns it back. */
function unfold(card) {
  const body = card.lastElementChild;
  const opening = !card.open || card.classList.contains('closing');
  const from = card.open ? body.offsetHeight : 0;
  body.getAnimations().forEach((a) => a.cancel());
  card.open = true;
  card.classList.toggle('closing', !opening);
  const to = opening ? body.offsetHeight : 0;
  const frame = (height) => ({
    height: `${height}px`, overflow: 'clip', ...(height ? {} : { paddingBlock: '0' }),
  });
  const fold = body.animate([frame(from), frame(to)], { duration: Math.min(500, 260 + Math.abs(to - from) / 6), easing: 'cubic-bezier(.2, .8, .3, 1)' });
  fold.onfinish = () => {
    if (!opening) card.open = false;
    card.classList.remove('closing');
  };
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

/* The header is clear at the top of the page and blurs what passes under it. */
function setUpHeader() {
  const update = () => root.style.setProperty('--veil', Math.max(0, Math.min(1, scrollY / 90)));
  window.addEventListener('scroll', update, { passive: true });
  update();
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
      press.setAttribute('aria-valuetext', `${size} MB`);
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

/* The lines of the footer lean towards the mouse. */
function setUpFooter() {
  const foot = document.querySelector('.foot');
  const lean = (x, y) => {
    foot.style.setProperty('--x', x);
    foot.style.setProperty('--y', y);
  };
  foot.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm.matches) return;
    const box = foot.getBoundingClientRect();
    lean((e.clientX - box.left) / box.width - 0.8, (e.clientY - box.top) / box.height - 0.2);
  });
  foot.addEventListener('pointerleave', () => lean(0, 0));
}

function setUpProjects() {
  const cards = [...document.querySelectorAll('.card')];
  const buttons = [...document.querySelectorAll('.filters button')];
  const show = (group) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.group === group));
    cards.forEach((c) => { c.hidden = group !== '' && c.dataset.group !== group; });
  };
  buttons.forEach((b) => {
    b.onclick = () => {
      const { group } = b.dataset;
      rearrange(() => show(group));
      // In the address, so that coming back finds the same filter.
      history.replaceState(null, '', group ? `#${group}` : location.pathname);
    };
  });
  const places = new Map();   // where the page was when each card opened
  cards.forEach((card) => {
    card.firstElementChild.onclick = (e) => {
      e.preventDefault();
      if (phone.matches && !calm.matches) {
        unfold(card);
        return;
      }
      const opening = !card.open;
      if (opening) places.set(card, scrollY);
      rearrange(() => {
        card.open = opening;
        if (!opening && places.has(card)) scrollTo(0, places.get(card));
      }, card);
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
  // On paper every card is open. Afterwards they go back to how they were.
  let folded = [];
  window.addEventListener('beforeprint', () => {
    folded = cards.filter((c) => !c.open);
    folded.forEach((c) => { c.open = true; });
  });
  window.addEventListener('afterprint', () => folded.forEach((c) => { c.open = false; }));
}

function afterLoad(run) {
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
}

setUpTheme();
setUpHeader();
setUpFigures();
setUpPosters();
setUpFooter();
if (page === 'projects') setUpProjects();
setUpConsent();
