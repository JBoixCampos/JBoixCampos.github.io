/*
 * Deals the card colours at random. build.py puts this in the <head>, so they
 * are set before anything shows. It gives every project in order and, for each
 * screen width from wide to narrow, the pairs of cards that touch. Those get
 * different colours, or as few equal ones as possible if there is no way.
 * A visit keeps its colours from page to page; reloading deals again.
 */
function dealColours(names, layouts) {
  const tints = ['peach', 'slate', 'sand'];
  const [width, pairs] = layouts.find(([from]) => innerWidth >= from);
  const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  let last;
  try { last = JSON.parse(sessionStorage.getItem('colours')); } catch { /* deal anew */ }
  let deal = last?.deal;
  if (reload || last?.width !== width || deal?.length !== names.length) {
    let now;
    let fewest = Infinity;
    // Repaints one clashing card at a time, and remembers the best deal. It
    // starts again now and then, because some starts lead nowhere.
    for (let i = 0; i < 3000; i++) {
      if (i % 60 === 0) now = names.map(() => any([0, 1, 2]));
      const clashes = pairs.filter(([a, b]) => now[a] === now[b]);
      if (clashes.length < fewest) {
        fewest = clashes.length;
        deal = [...now];
      }
      if (!fewest) break;
      const card = any(any(clashes));
      const near = pairs.filter((p) => p.includes(card)).map(([a, b]) => now[a === card ? b : a]);
      const equal = [0, 1, 2].map((t) => near.filter((n) => n === t).length);
      now[card] = any([0, 1, 2].filter((t) => equal[t] === Math.min(...equal)));
    }
    try { sessionStorage.setItem('colours', JSON.stringify({ width, deal })); } catch { /* private mode */ }
  }
  names.forEach((name, i) => {
    document.documentElement.style.setProperty(`--c-${name}`, `var(--card-${tints[deal[i]]})`);
  });
}
