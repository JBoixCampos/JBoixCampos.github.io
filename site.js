/*
 * Renders every page from the JSON files in data/.
 *
 *   data/site.json          navigation, home page text, contact
 *   data/projects.json      projects ("art" and "color" pick the poster)
 *   data/publications.json  papers, conferences and talks
 *   data/cv.json            CV ("track" and "short" feed the home timeline)
 *
 * <body data-page="..."> says which page to draw.
 */
(function () {
  'use strict';

  const root = document.documentElement;
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  window.isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);
  const themeChanged = () => window.dispatchEvent(new Event('themechange'));
  systemDark.addEventListener('change', themeChanged);
  const themeWatch = new MutationObserver(themeChanged);
  themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── Helpers ───────────────────────────────────────────────────── */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const each = (list, f) => (list || []).map(f).join('');
  const paras = (text) => each(text.split('\n\n'), (p) => `<p>${esc(p)}</p>`);
  const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const link = (url, label, cls = '') => {
    const out = /^https?:/.test(url) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${esc(url)}"${cls && ` class="${cls}"`}${out}>${label}</a>`;
  };
  const more = (l) => (l ? link(l.url, `${esc(l.label)} <span aria-hidden="true">→</span>`, 'more') : '');
  const host = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  const years = (p) => {
    if (!p.startDate) return '';
    if (!p.endDate) return `Since ${p.startDate}`;
    return p.startDate === p.endDate ? p.startDate : `${p.startDate} to ${p.endDate}`;
  };
  const isMe = (n) => /^Boix[- ]Campos J$/.test(n.trim());
  const author = (n) => (isMe(n) ? `<strong>${esc(n)}</strong>` : esc(n));
  function authors(list, short) {
    if (!short || list.length <= 8) return list.map(author).join(', ');
    const me = list.findIndex(isMe);
    const out = list.slice(0, 3).map(author);
    if (me >= 3) out.push(...(me > 3 ? ['…'] : []), author(list[me]));
    return `${out.join(', ')} et al.`;
  }
  const venue = (p) => `<em>${esc(p.journal)}</em> ${esc(p.volume)}(${esc(p.issue)}), ${esc(p.pages)}`;

  const MARK = `<svg class="mark" viewBox="2 4 198 96" aria-hidden="true"><g fill="none"
    stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">
    <path d="M34,10 V70 C34,88 20,96 6,88"/><path d="M54,10 V90 M54,10 H72 C90,10 90,48 72,48
    H54 M54,48 H78 C98,48 98,90 78,90 H54"/><path d="M179.1,74.4 A38,38 0 1 1 150,12"/></g>
    <g fill="var(--accent)"><circle cx="167" cy="12" r="6"/><circle cx="182" cy="12" r="5"/>
    <circle cx="195" cy="12" r="4"/></g></svg>`;

  /* ── Shared parts ──────────────────────────────────────────────── */
  const header = (site, page) => `<header class="top"><div class="wrap">
    <a class="home" href="index.html" aria-label="${esc(site.name)}, home">${MARK}</a>
    <nav aria-label="Main">${each(site.nav, (n) => `<a href="${esc(n.url)}"${
  n.url === `${page}.html` ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`)}</nav>
    <button id="theme" type="button" aria-label="Switch between light and dark">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12"
        r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18z"
        fill="currentColor"/></svg></button></div></header>`;

  const footer = (site) => `<footer class="band foot"><div class="wrap">
    <div><h2>${esc(site.contact.title)}</h2><p>${esc(site.contact.body)}</p></div>
    <a class="mail" href="mailto:${esc(site.email)}">${esc(site.email).replace('@', '<wbr>@')}</a>
    <div class="ends"><nav aria-label="Elsewhere">${each(site.social, (s) => link(s.url, esc(s.label)))}</nav>
    <p>© ${new Date().getFullYear()} ${esc(site.name)}</p></div></div></footer>`;

  const pageHead = (title, sub) => `<section class="band head"><div class="wrap">
    <h1>${esc(title)}</h1><p>${esc(sub)}</p></div></section>`;

  /* ── Home ──────────────────────────────────────────────────────── */
  function poster(p) {
    return `<a class="poster c-${esc(p.color || 'sand')}" href="projects.html#${slug(p.name)}">
      ${window.posterArt(p.art, p.name)}
      <span class="label"><strong>${esc(p.name)}</strong><span>${esc(p.tagline)}</span></span></a>`;
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function when(text, isEnd) {
    const now = new Date();
    if (text === 'Present') return now.getFullYear() + (now.getMonth() + 1) / 12;
    const [m, y] = text.split(' ');
    return Number(y) + (MONTHS.indexOf(m) + (isEnd ? 1 : 0)) / 12;
  }

  function timeline(path, cv) {
    const all = [...cv.work, ...cv.education, ...path.extra].filter((x) => x.track)
      .map((x) => ({
        ...x, name: x.short || x.company, a: when(x.startDate), b: when(x.endDate, true),
      }));
    const min = Math.floor(Math.min(...all.map((x) => x.a)));
    const max = Math.ceil(Math.max(...all.map((x) => x.b)));
    const pc = (v) => `${(((v - min) / (max - min)) * 100).toFixed(2)}%`;
    const ticks = Array.from({ length: max - min }, (_, i) => min + i);
    return `<div class="time" style="--n:${max - min}">
      <div class="years" aria-hidden="true">${each(ticks, (y) => `<span>${y}</span>`)}</div>
      ${each(path.tracks, (t) => `<section class="t-${esc(t.id)}"><h3>${esc(t.label)}</h3>
        <ul>${each(all.filter((x) => x.track === t.id).sort((x, y) => x.a - y.a), (x) => {
    const late = (x.a + x.b) / 2 > (min + max) / 2;
    const pos = late ? `right:calc(100% - ${pc(x.b)})` : `left:${pc(x.a)}`;
    const text = x.highlights ? x.highlights[0] : x.summary;
    return `<li><button type="button" aria-expanded="false"><span class="who" style="${pos}">
          ${esc(x.name)}</span>
          <i style="left:${pc(x.a)};width:calc(${pc(x.b)} - ${pc(x.a)})"></i></button>
          <div class="card" hidden><strong>${esc(x.position || x.studyType)}</strong>
          <span>${esc(x.company || x.institution)}, ${esc(x.startDate)} to
          ${esc(x.endDate === 'Present' ? 'now' : x.endDate)}</span>
          <p>${esc(text)}</p></div></li>`;
  })}</ul></section>`)}</div>`;
  }

  function home({ site, projects, publications, cv }) {
    const { hero, research: r, compression: c, projects: pr, people, path, route } = site;
    const paper = publications.publications.find((p) => p.doi === r.paperDoi);
    const featured = pr.featured.map((n) => projects.projects.find((p) => p.name === n))
      .filter(Boolean);
    return `
    <section class="hero" id="hero"><div class="wrap">
      <div class="intro"><h1>${each(site.name.split(' '), (w) => `<span>${esc(w)}</span> `)}</h1>
        <p class="say">${esc(hero.statement)}</p><p class="now">${esc(hero.now)}</p>
        <div class="acts">${each(hero.actions, (a, i) => link(a.url, esc(a.label), 'btn'))}</div>
      </div>
      <div class="stage" id="stage"></div>
      <div class="lab"><p>${esc(hero.hint)}</p>
        <div class="step" role="group" aria-label="Number of arms">
          <button type="button" id="fewer" aria-label="Fewer arms">−</button>
          <output id="arms" aria-live="polite">4 arms</output>
          <button type="button" id="extra" aria-label="More arms">+</button></div></div>
    </div></section>

    <section class="band lattice"><div class="wrap"><div class="text">
      <h2>${esc(r.title)}</h2>${each(r.body, (p) => `<p>${esc(p)}</p>`)}
      ${paper ? `<article class="paper"><h3>${link(`https://doi.org/${paper.doi}`, esc(paper.title))}</h3>
        <p>${authors(paper.authors, true)}</p><p>${venue(paper)}, ${esc(paper.year)}</p></article>` : ''}
      ${more(r.link)}</div>
      <figure><canvas id="lattice" role="img" aria-label="${esc(r.caption)}"></canvas>
        <figcaption><strong>${esc(r.hint)}</strong> ${esc(r.caption)}</figcaption></figure></div></section>

    <section class="band shrink"><div class="wrap">
      <div class="text"><h2>${esc(c.title)}</h2><p>${esc(c.body)}</p></div>
      <figure><div class="read"><p><b id="size">${esc(c.from)}</b> ${esc(c.unit)}</p>
</div>
        <canvas id="blocks" role="img" aria-label="${esc(`${c.from} squares shrink to ${c.to}`)}"></canvas>
        <input type="range" id="press" min="0" max="100" value="0" aria-label="Compression">
        <figcaption>${esc(c.caption)}</figcaption></figure>
      <dl>${each(c.stats, (s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`)}</dl>
      <div class="also"><p>${esc(c.also)}</p>${more(c.link)}</div></div></section>

    <section class="band built"><div class="wrap"><div class="row"><h2>${esc(pr.title)}</h2>
      ${more(pr.link)}</div></div>
      <div class="posters" tabindex="0" role="group" aria-label="${esc(pr.title)}">${each(featured, poster)}</div>
      </section>

    <section class="band game"><div class="wrap"><div class="text"><h2>${esc(route.title)}</h2>
      ${each(route.body, (p) => `<p>${esc(p)}</p>`)}${more(route.link)}</div>
      <div class="board"><svg id="route" role="group" aria-label="${esc(route.title)}"></svg>
        <div class="score"><p id="score" aria-live="polite"></p><div>
          <button type="button" id="undo">Undo</button>
          <button type="button" id="fresh">New city</button></div></div></div></div></section>

    <section class="band people"><div class="wrap"><div class="text"><h2>${esc(people.title)}</h2>
      <p>${esc(people.body)}</p>${more(people.link)}</div>
      <ol>${each(people.steps, (s, i) => `<li style="--i:${i}"><strong>${esc(s.what)}</strong>
        <span>${esc(s.when)}</span></li>`)}</ol></div></section>

    <section class="band path"><div class="wrap"><h2>${esc(path.title)}</h2>
      <p class="tip">${esc(path.hint)}</p>
      ${timeline(path, cv)}<div class="row"><p>${esc(path.note)}</p>${more(path.link)}</div></div></section>`;
  }

  home.start = ({ site }) => {
    const $ = (id) => document.getElementById(id);
    const cell = window.startCell($('hero'), $('stage'));
    let n = 4;
    const set = (d) => {
      n = Math.max(2, Math.min(6, n + d));
      $('arms').textContent = `${n} arms`;
      $('fewer').disabled = n === 2;
      $('extra').disabled = n === 6;
      cell.setArms(n);
    };
    $('fewer').onclick = () => set(-1);
    $('extra').onclick = () => set(1);
    window.startLattice($('lattice'));
    const blocks = window.startBlocks($('blocks'), {
      from: site.compression.from,
      to: site.compression.to,
      onChange(v, k) {
        $('size').textContent = v;
        $('press').value = Math.round(k * 100);
        $('press').style.setProperty('--k', k);
      },
    });
    $('press').oninput = (e) => blocks.set(e.target.value / 100);

    const game = window.startRoute($('route'), {
      stops: site.route.stops,
      onChange({ count, stops, over }) {
        const pct = Math.round(over * 100);
        $('undo').textContent = over === null ? 'Undo' : 'Try again';
        $('undo').disabled = count === 0;
        $('undo').onclick = over === null ? game.undo : game.retry;
        if (over === null) $('score').textContent = count ? `${count} of ${stops} visited` : 'Pick your first falla';
        else if (over < 0.0005) $('score').textContent = 'A tie! You found the shortest route.';
        else $('score').textContent = `Yours is ${pct < 1 ? 'under 1' : pct}% longer than the shortest route, in grey.`;
      },
    });
    $('fresh').onclick = game.fresh;

    const bars = [...document.querySelectorAll('.time li button')];
    bars.forEach((b) => {
      b.onclick = () => {
        const open = b.getAttribute('aria-expanded') === 'true';
        bars.forEach((x) => {
          x.setAttribute('aria-expanded', 'false');
          x.nextElementSibling.hidden = true;
        });
        b.setAttribute('aria-expanded', String(!open));
        b.nextElementSibling.hidden = open;
      };
    });
  };

  /* ── Projects ──────────────────────────────────────────────────── */
  function projectRow(p) {
    const art = window.posterArt(p.art, p.name);
    const extra = [
      p.organization && ['With', esc(p.organization)],
      p.press && ['Press', p.press.map((m) => link(m.url, esc(m.outlet))).join(', ')],
      p.links && ['See also', p.links.map((l) => link(l.url, esc(l.label))).join(', ')],
      ['Built with', esc(p.keywords.join(', '))],
    ].filter(Boolean);
    if (p.category === 'Global Shapers' || p.category === 'Community') extra[extra.length - 1][0] = 'Topics';
    return `<details class="proj" id="${slug(p.name)}" data-group="${slug(p.category)}"><summary>
      <span class="thumb c-${esc(p.color || 'sand')}">${art}</span>
      <span class="what"><strong>${esc(p.name)}</strong><span>${esc(p.tagline)}</span></span>
      <span class="date">${esc(years(p))}</span><span class="sign" aria-hidden="true"></span></summary>
      <div class="body"><div>${paras(p.description)}${p.details ? `<p>${esc(p.details)}</p>` : ''}
        ${p.url ? link(p.url, `Visit ${esc(host(p.url))} <span aria-hidden="true">↗</span>`, 'btn') : ''}</div>
        <dl>${each(extra, ([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)}</dl></div></details>`;
  }

  function projectsPage({ projects }) {
    const list = [...projects.projects]
      .sort((a, b) => (b.status === 'active') - (a.status === 'active'));
    const groups = [...new Set(projects.projects.map((p) => p.category))];
    return `${pageHead('Projects', 'Open source tools, civic apps with Global Shapers, data work and freelance.')}
    <section class="band list"><div class="wrap">
      <div class="filters" role="group" aria-label="Filter projects by area">
        ${each(['All', ...groups], (g) => `<button type="button" data-g="${g === 'All' ? '' : slug(g)}"
          aria-pressed="${g === 'All'}">${esc(g)}</button>`)}</div>
      ${each(list, projectRow)}</div></section>`;
  }

  projectsPage.start = (data, hash) => {
    const rows = [...document.querySelectorAll('.proj')];
    const buttons = [...document.querySelectorAll('.filters button')];
    const show = (g) => {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === g)));
      rows.forEach((r) => { r.hidden = Boolean(g) && r.dataset.group !== g; });
    };
    buttons.forEach((b) => { b.onclick = () => show(b.dataset.g); });
    // A hash names a group (#software) or one project (#vivum).
    const open = (h) => {
      const row = rows.find((r) => r.id === h);
      if (row) {
        show('');
        row.open = true;
        document.fonts.ready.then(() => row.scrollIntoView());
      } else if (buttons.some((b) => b.dataset.g === h)) show(h);
    };
    open(hash);
    window.onhashchange = () => open(decodeURIComponent(location.hash.slice(1)));
    window.onbeforeprint = () => rows.forEach((r) => { r.open = true; });
  };

  /* ── Research ──────────────────────────────────────────────────── */
  function researchPage({ publications }) {
    const byYear = new Map();
    publications.conferences.forEach((c) => {
      byYear.set(c.year, [...(byYear.get(c.year) || []), c]);
    });
    const place = (c) => [c.location === 'Location TBD' ? '' : c.location, c.date]
      .filter(Boolean).map(esc).join(', ');
    return `${pageHead('Research', 'How cells move and decide, read with deep learning.')}
    <section class="band papers"><div class="wrap"><h2>Journal papers</h2>
      ${each(publications.publications, (p) => `<article>
        <p class="where"><em>${esc(p.journal)}</em><span>${esc(p.date)}</span></p>
        <div><h3>${link(`https://doi.org/${p.doi}`, esc(p.title))}</h3><p>${authors(p.authors)}</p>
        <p>${venue(p)}. ${link(`https://doi.org/${p.doi}`, `doi:${esc(p.doi)}`)}</p></div></article>`)}
    </div></section>
    <section class="band talks"><div class="wrap"><h2>Conferences and talks</h2>
      ${each([...byYear].sort((a, b) => b[0] - a[0]), ([y, list]) => `<section><h3>${esc(y)}</h3><ul>
        ${each(list, (c) => `<li><strong>${c.url ? link(c.url, esc(c.title)) : esc(c.title)}</strong>
          <span>${authors(c.authors)}</span><span>${esc(c.conference)}</span>
          <span>${place(c)}</span></li>`)}</ul></section>`)}</div></section>`;
  }

  /* ── CV ────────────────────────────────────────────────────────── */
  function cvPage({ cv }) {
    const b = cv.basics;
    const entry = (dates, title, sub, place, body) => `<article><p class="date">${dates}</p><div>
      <h3>${title}</h3><p class="sub">${[sub, place].filter(Boolean).join(', ')}</p>${body}</div></article>`;
    const span = (x) => (x.startDate === x.endDate ? esc(x.startDate)
      : `${esc(x.startDate)} to ${esc(x.endDate === 'Present' ? 'now' : x.endDate)}`);
    const part = (key, inner) => `<section class="${key}"><h2>${esc(cv.headings[key])}</h2>
      <div>${inner}</div></section>`;
    return `<section class="band head"><div class="wrap"><h1>${esc(b.name)}</h1>
      <p>${esc(b.label.replace(' | ', '. '))}</p>
      <p class="reach"><a href="mailto:${esc(b.email)}">${esc(b.email)}</a>
        ${link(b.website, esc(host(b.website)))}<span>${esc(b.location.address)}</span></p>
      <button type="button" class="btn" id="print">Print or save as PDF</button></div></section>
    <div class="band cv"><div class="wrap"><section><h2>Profile</h2><div class="lead">${paras(b.summary)}</div></section>
      ${part('work', each(cv.work, (j) => entry(span(j), esc(j.company), esc(j.position), esc(j.location),
    `<ul>${each(j.highlights, (h) => `<li>${esc(h)}</li>`)}</ul>`)))}
      ${part('education', each(cv.education, (e) => entry(span(e), esc(e.studyType), esc(e.institution), '',
    `<p>${esc(e.summary)}</p>`)))}
      ${part('projects', each(cv.projects, (p) => entry(span(p), p.url ? link(p.url, esc(p.name)) : esc(p.name),
    '', '', `<p>${esc(p.description)}</p>`)))}
      ${part('skills', `<dl>${each(cv.skills, (s) => `<div><dt>${esc(s.name)}</dt>
        <dd>${esc(s.keywords.filter(Boolean).join(', '))}</dd></div>`)}</dl>`)}
      ${part('awards', `<ul class="won">${each(cv.awards, (a) => `<li><strong>${esc(a.title)}</strong>
        <span>${esc(a.awarder)}</span></li>`)}</ul>`)}</div></div>`;
  }
  cvPage.start = () => { document.getElementById('print').onclick = () => window.print(); };

  function lost() {
    return `<section class="hero lost" id="hero"><div class="wrap"><div class="intro">
      <h1><span>Don’t</span> <span>panic</span></h1>
      <p class="say">This page is mostly harmless, and mostly absent. The cell got lost too.</p>
      <div class="acts"><a class="btn" href="/index.html">Take me home</a></div></div>
      <div class="stage" id="stage"></div></div></section>`;
  }
  lost.start = () => window.startCell(document.getElementById('hero'), document.getElementById('stage'));

  /* ── Start ─────────────────────────────────────────────────────── */
  const PAGES = {
    index: [home, ['projects', 'publications', 'cv']],
    projects: [projectsPage, ['projects']],
    research: [researchPage, ['publications']],
    cv: [cvPage, ['cv']],
    404: [lost, []],
  };

  async function load(name) {
    if (window.SITE_DATA) return window.SITE_DATA[name];
    const r = await fetch(`/data/${name}.json`);
    if (!r.ok) throw new Error(`data/${name}.json: ${r.status}`);
    return r.json();
  }

  window.mount = async function (page, hash = '') {
    const app = document.getElementById('app');
    const [view, needs] = PAGES[page];
    try {
      const names = ['site', ...needs];
      const files = await Promise.all(names.map(load));
      const data = Object.fromEntries(names.map((n, i) => [n, files[i]]));
      window.onhashchange = window.onbeforeprint = null;
      app.innerHTML = `${header(data.site, page)}<main id="main">${view(data)}</main>${footer(data.site)}`;
      app.dataset.page = page;
      document.getElementById('theme').onclick = () => {
        root.dataset.theme = window.isDark() ? 'light' : 'dark';
        try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private mode */ }
      };
      if (view.start) view.start(data, hash);
    } catch (e) {
      console.error(e);
      if (!app.querySelector('main')) {
        app.innerHTML = '<p class="oops">This page could not load its data. Please reload, or write to '
          + 'javierboixcampos@gmail.com.</p>';
      }
    }
  };

  if (!window.SITE_DATA) {
    window.mount(document.body.dataset.page, decodeURIComponent(location.hash.slice(1)));
  }
})();
