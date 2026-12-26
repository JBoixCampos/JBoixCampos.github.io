/*
 * Deals the card colours at random. build.py puts this in the <head>, so they
 * are set before anything shows, and calls it with every project in order and
 * the pairs of cards that touch. Those never match. A visit keeps its colours
 * from page to page; reloading deals again.
 */
function dealColours(names, pairs) {
  const tints = ['peach', 'slate', 'sand'];
  const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  let deal;
  try { deal = JSON.parse(sessionStorage.getItem('colours')); } catch { /* deal anew */ }
  if (reload || deal?.length !== names.length) {
    do {
      deal = names.map(() => Math.floor(Math.random() * 3));
      for (const [a, b] of pairs) {
        if (deal[a] === deal[b]) deal[b] = (deal[b] + 1 + Math.floor(Math.random() * 2)) % 3;
      }
    } while (pairs.some(([a, b]) => deal[a] === deal[b]));
    try { sessionStorage.setItem('colours', JSON.stringify(deal)); } catch { /* private mode */ }
  }
  names.forEach((name, i) => {
    document.documentElement.style.setProperty(`--c-${name}`, `var(--card-${tints[deal[i]]})`);
  });
}
