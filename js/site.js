/*
 * The pages are complete without this file. It adds the theme button, the
 * project filters, the pause buttons, the cookie question and the living figures,
 * and it loads each figure only when it is about to be seen.
 */
import { isDark, root, still } from './canvas.js';
import { setUpConsent } from './consent.js';

const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 600px)');

/* Moves the cards to their new places, the active one above the others. */
function rearrange(change, active) {
  if (!document.startViewTransition || calm.matches || phone.matches) {
    change();
    active?.scrollIntoView({ block: 'nearest' });
    return;
  }
  root.classList.add('moving');
  if (active) {
    active.style.viewTransitionName = 'active';
    root.style.setProperty('--active', getComputedStyle(active).backgroundColor);
  }
  const { finished } = document.startViewTransition(change);
  finished.finally(() => {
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

/* The buttons that pause everything. The choice lasts for the visit. */
function setUpMotion() {
  const buttons = document.querySelectorAll('.motion');
  const show = () => buttons.forEach((b) => b.setAttribute('aria-pressed', root.dataset.motion === 'off'));
  try {
    if (sessionStorage.getItem('motion') === 'off') root.dataset.motion = 'off';
  } catch { /* private mode */ }
  buttons.forEach((b) => {
    b.hidden = calm.matches;
    b.onclick = () => {
      root.dataset.motion = root.dataset.motion === 'off' ? 'on' : 'off';
      try { sessionStorage.setItem('motion', root.dataset.motion); } catch { /* private mode */ }
      show();
    };
  });
  show();
}

/* Moves a picture for four seconds, the time after which all of them rest. */
function play(poster) {
  if (still.matches || poster.classList.contains('playing')) return;
  poster.classList.add('playing');
  setTimeout(() => poster.classList.remove('playing'), 4000);
}

/* Pictures play when they come into view, and again under the mouse. */
function setUpPosters() {
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) play(e.target); });
  }, { threshold: 0.4 });
  document.querySelectorAll('.live .poster').forEach((p) => watch.observe(p));
  document.querySelectorAll('.poster, .card').forEach((p) => {
    p.addEventListener('pointerenter', () => play(p));
    p.addEventListener('focusin', () => play(p));
  });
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
  window.addEventListener('beforeprint', () => cards.forEach((c) => { c.open = true; }));
}

function afterLoad(run) {
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
}

setUpTheme();
setUpHeader();
setUpMotion();
setUpFigures();
setUpPosters();
if (page === 'projects') setUpProjects();
setUpConsent();
