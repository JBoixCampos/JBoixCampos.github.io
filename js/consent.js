/*
 * Google Analytics loads only after a yes. Until there is an answer, a small
 * card asks for it; the "Cookies" button in the footer asks again.
 */
const KEY = 'cookies';
const card = document.getElementById('cookies');
const id = card?.dataset.analytics;

function answer(value) {
  try {
    if (value) localStorage.setItem(KEY, value);
    return localStorage.getItem(KEY);
  } catch {
    return null;          // private mode: ask again next time
  }
}

function load() {
  window[`ga-disable-${id}`] = false;
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.append(script);
}

/* Stops measuring and deletes what Analytics had stored. */
function forget() {
  window[`ga-disable-${id}`] = true;
  document.cookie.split('; ').map((c) => c.split('=')[0])
    .filter((name) => name.startsWith('_ga'))
    .forEach((name) => {
      ['', `; domain=${location.hostname}`].forEach((domain) => {
        document.cookie = `${name}=; max-age=0; path=/${domain}`;
      });
    });
}

let leaving = [];           // timers of a card that has its answer

function ask() {
  leaving.forEach(clearTimeout);
  const past = card.querySelector('.past');
  past.textContent = past.dataset[answer()] ?? '';
  card.className = '';
  card.hidden = false;
}

/* Hides the card. Focus goes back to the footer if it was inside. */
function close() {
  const inside = card.contains(document.activeElement);
  card.hidden = true;
  if (inside) document.getElementById('cookie-settings').focus({ preventScroll: true });
}

/* On a phone the card would hide the first buttons, so it waits for a scroll. */
function askWhenClear() {
  if (answer() || !card.hidden) return;
  if (matchMedia('(max-width: 600px)').matches && scrollY < 300) {
    window.addEventListener('scroll', askWhenClear, { once: true, passive: true });
  } else ask();
}

/* The cell eats or shrugs, and then the card leaves. */
function choose(yes) {
  if (card.className) return;
  answer(yes ? 'yes' : 'no');
  if (yes) load();
  else forget();
  card.className = yes ? 'fed' : 'unfed';
  leaving = [
    setTimeout(() => card.classList.add('gone'), 1000),
    setTimeout(close, 1300),
  ];
}

export function setUpConsent() {
  if (!card) return;
  const [yes, no] = card.querySelectorAll('button');
  yes.onclick = () => choose(true);
  no.onclick = () => choose(false);
  card.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  const again = document.getElementById('cookie-settings');
  again.hidden = false;
  again.onclick = () => {
    ask();
    yes.focus();
  };
  // A no in another tab counts here too.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue === 'no') forget();
  });
  if (answer() === 'yes') {
    load();
    return;
  }
  forget();                 // the old site stored cookies without asking
  if (answer() !== 'no') setTimeout(askWhenClear, 4000);
}
