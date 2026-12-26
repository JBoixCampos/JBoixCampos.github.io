"""Draw the HTML of every page from the site's data.

    data/site.json          navigation, page titles, home page text, contact
    data/projects.json      projects ("art" picks the poster and
                            "tint" fixes its colour)
    data/publications.json  papers, conferences and talks
    data/cv.json            CV ("pdf" picks what the one-page PDF holds)
    art/<name>.svg          posters
"""

import html
import json
import math
import re
import unicodedata
from collections import Counter

# Apps remember this picture by its address: add ?v=2 if it changes.
SHARE_IMAGE = '/og-image.jpg'
CV_PDF = '/Javier-Boix-Campos-CV.pdf'
ANALYTICS_ID = 'G-8LLYJS2P0W'
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
ME = re.compile(r'Boix[- ]Campos J')
AUTHORS_SHOWN = 8
TINTS = ('peach', 'slate', 'sand')
# From each window width in style.css: columns of the projects page, and which
# posters of the home page touch. Narrow screens show them in one row.
GRID = ((0, 1), (0, 2), (0, 3), (1, 3), (1, 4), (2, 3), (3, 4))
ROW = ((0, 1), (1, 2), (2, 3), (3, 4))
LAYOUTS = ((1021, 4, GRID), (861, 2, GRID), (601, 2, ROW), (0, 1, ROW))

THEME_SCRIPT = (
    "try{const t=localStorage.getItem('theme');"
    'if(t)document.documentElement.dataset.theme=t}catch{}'
)
# Without JavaScript, what needs it to do anything is not shown.
NO_SCRIPT = (
    '.lattice figure,.shrink figure,.filters,#theme,.hint{display:none}'
)
# Pages of this site are fetched when a link is hovered or touched.
SPECULATION = json.dumps({
    'prefetch': [{
        'where': {'href_matches': '/*.html'},
        'eagerness': 'moderate',
    }],
})

MARK = (
    '<svg class="mark" viewBox="2 4 198 96" aria-hidden="true">'
    '<g fill="none" stroke="currentColor" stroke-width="11" '
    'stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M34,10 V70 C34,88 20,96 6,88"/>'
    '<path d="M54,10 V90 M54,10 H72 C90,10 90,48 72,48 H54 '
    'M54,48 H78 C98,48 98,90 78,90 H54"/>'
    '<path d="M179.1,74.4 A38,38 0 1 1 150,12"/></g>'
    '<g class="dots"><circle cx="167" cy="12" r="6"/>'
    '<circle cx="182" cy="12" r="5"/>'
    '<circle cx="195" cy="12" r="4"/></g></svg>'
)
THEME_ICON = (
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">'
    '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" '
    'stroke-width="2"/>'
    '<path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>'
)
ARROW = (
    '<svg class="arrow" viewBox="0 0 20 20" aria-hidden="true">'
    '<path d="M3 10h13M11 4.5 16.5 10 11 15.5"/></svg>'
)
SIGN = '<span class="sign" aria-hidden="true"></span>'


def esc(value):
    """Escape text for use in HTML or in an attribute."""
    return html.escape(str(value))


def each(items, draw):
    """Draw every item and join the result."""
    return ''.join(draw(item) for item in items)


def bold(text):
    """Escape text and turn **words** into bold ones."""
    return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', esc(text))


def titled(name):
    """Escape a name and mark the AI in TAIlored, or it reads TAllored."""
    return re.sub('AI(?=[a-z])', '<span class="ai">AI</span>', esc(name))


def heading(text):
    """Return the title of a home page section with its subtitle."""
    return (
        f"<h2>{esc(text['title'])}</h2>"
        f"<p class=\"under\">{esc(text['subtitle'])}</p>"
    )


def paragraphs(text):
    """Turn text with blank lines between ideas into paragraphs."""
    return each(text.split('\n\n'), lambda p: f'<p>{esc(p)}</p>')


def lines(text, tag):
    """Wrap one string, or each string of a list, in a tag."""
    items = [text] if isinstance(text, str) else text
    return ' '.join(f'<{tag}>{esc(item)}</{tag}>' for item in items)


def slug(text):
    """Return text as an id: "Pain & Nutrition" is "pain-and-nutrition"."""
    plain = unicodedata.normalize('NFD', text.lower())
    plain = ''.join(c for c in plain if not unicodedata.combining(c))
    return re.sub('[^a-z0-9]+', '-', plain.replace('&', 'and')).strip('-')


def link(url, label, css=''):
    """Return a link. The label is HTML; other sites open in a new tab."""
    css = f' class="{css}"' if css else ''
    out = ''
    if url.startswith('http'):
        out = ' target="_blank" rel="noopener"'
    return f'<a href="{esc(url)}"{css}{out}>{label}</a>'


def more(item):
    """Return a link with an arrow from a {label, url} pair."""
    return link(item['url'], f"{esc(item['label'])}{ARROW}", 'more')


def host(url):
    """Return the address without protocol, www or final slash."""
    return re.sub(r'^https?://(www\.)?', '', url).rstrip('/')


def doi(paper):
    return f"https://doi.org/{paper['doi']}"


def author(name):
    if ME.fullmatch(name.strip()):
        return f'<strong>{esc(name)}</strong>'
    return esc(name)


def authors(names):
    """List authors with my name marked. A long list folds away."""
    everyone = ', '.join(map(author, names))
    if len(names) <= AUTHORS_SHOWN:
        return f'<p>{everyone}</p>'
    first = ', '.join(map(author, names[:3]))
    mine = next((author(n) for n in names if ME.fullmatch(n.strip())), '')
    return (
        f'<details class="authors"><summary>{first} … {mine} … and others'
        f' <span>Show all {len(names)}</span></summary>'
        f'<p>{everyone}</p></details>'
    )


def venue(paper):
    return (
        f"<em>{esc(paper['journal'])}</em> {esc(paper['volume'])}"
        f"({esc(paper['issue'])}), {esc(paper['pages'])}"
    )


def years(project):
    """Return when a project ran, such as "Since 2025"."""
    start, end = project.get('startDate'), project.get('endDate')
    if not start:
        return ''
    if not end:
        return f'Since {start}'
    return start if start == end else f'{start} to {end}'


def when(item):
    """Return the period of a CV entry."""
    start, end = item['startDate'], item['endDate']
    if start == end:
        return esc(start)
    return f"{esc(start)} to {'now' if end == 'Present' else esc(end)}"


def cluster(seed):
    """Draw cells from a name, for projects without a picture."""
    state = 7
    for char in seed:
        state = (state * 31 + ord(char)) % 99991

    def rnd():
        nonlocal state
        state = (state * 7919 + 101) % 99991
        return state / 99991

    fills = ['var(--art-soft)', 'var(--art-grey)', '#fff', 'var(--art-ink)']
    cells = []
    for i in range(9):
        x = 44 + i % 3 * 112 + rnd() * 24
        y = 40 + i // 3 * 84 + rnd() * 20
        r = 34 + rnd() * 22
        fill = fills[math.floor(rnd() * 4)]
        core = 'var(--art-hot)' if fill == fills[3] else fills[3]
        cells.append(
            f'<g class="a-bob" style="--i:{i}">'
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}"/>'
            f'<circle cx="{x + rnd() * 12 - 6:.1f}" '
            f'cy="{y + rnd() * 12 - 6:.1f}" r="{r * .34:.1f}" '
            f'fill="{core}"/></g>'
        )
    return ''.join(cells)


def contours(rings=9, points=36):
    """Draw the lines of the footer: a cell as a map would show a hill."""
    paths = []
    for ring in range(rings):
        bend = .45 + ring * .09     # outer rings wander more
        dots = []
        for i in range(points):
            a = i / points * math.tau
            r = (48 + ring * 50) * (1 + bend * (
                .16 * math.sin(2 * a + 1.2) + .13 * math.sin(3 * a + 1.6)
                + .07 * math.sin(5 * a + 2.5)))
            dots.append((1170 + 1.25 * r * math.cos(a), 120 + r * math.sin(a)))
        # Curves through the middle of every two points join without corners.
        path = ''
        for (x, y), (x2, y2) in zip(dots, dots[1:] + dots[:1]):
            path += f'Q{x:.0f} {y:.0f} {(x + x2) / 2:.0f} {(y + y2) / 2:.0f}'
        (x, y), (x2, y2) = dots[-1], dots[0]
        start = f'M{(x + x2) / 2:.0f} {(y + y2) / 2:.0f}'
        paths.append(
            f'<path style="--lean:{rings - ring}" d="{start}{path}"/>')
    return (
        '<svg class="contours" viewBox="0 0 1440 560" aria-hidden="true" '
        f'preserveAspectRatio="xMaxYMin slice">{"".join(paths)}</svg>'
    )


class Builder:
    """Holds the data and draws one page at a time."""

    def __init__(self, data, art_dir, css, colours, today):
        self.site = data['site']
        self.cv = data['cv']
        self.groups = Counter(
            p['category'] for p in data['projects']['projects'])
        self.projects = sorted(
            data['projects']['projects'],
            key=lambda p: p['status'] != 'active',
        )
        self.papers = data['publications']['publications']
        self.talks = data['publications']['conferences']
        self.css = css
        self.colours = colours
        self.today = today
        self.art = {
            path.stem: re.sub(
                r'^.*?<svg[^>]*>|</svg>\s*$', '',
                path.read_text(encoding='utf-8'), flags=re.DOTALL,
            )
            for path in sorted(art_dir.glob('*.svg'))
        }

    def page(self, name):
        """Return the whole HTML document of a page."""
        body = {
            'index': self.home,
            'projects': self.projects_page,
            'research': self.research_page,
            'cv': self.cv_page,
            '404': self.lost_page,
        }[name]()
        return (
            '<!DOCTYPE html>\n'
            '<!-- Written by scripts/build.py. Edit data/, not this. -->\n'
            f'<html lang="en">\n<head>\n{self.head(name)}\n</head>\n'
            f'<body data-page="{name}">\n'
            f'<a class="skip" href="#main">Skip to content</a>\n'
            f'{self.header(name)}\n<main id="main">\n{body}\n</main>\n'
            f'{self.footer()}\n{self.cookie_card()}\n</body>\n</html>\n'
        )

    # Shared parts

    def head(self, name):
        site, meta = self.site, self.site['pages'][name]
        title = esc(meta['title'])
        tags = [
            '<meta charset="UTF-8">',
            '<meta name="viewport" '
            'content="width=device-width, initial-scale=1">',
            f'<title>{title}</title>',
        ]
        if name == '404':
            tags.append('<meta name="robots" content="noindex">')
        else:
            text = esc(meta['description'])
            url = site['url'] + ('/' if name == 'index' else f'/{name}.html')
            image = f"{site['url']}{SHARE_IMAGE}"
            alt = f"{site['name']}, {esc(site['hero']['role'])}"
            graph = {
                'title': title, 'description': text, 'url': url,
                'type': 'website', 'image': image, 'image:width': 1200,
                'image:height': 630, 'image:alt': alt,
                'site_name': site['name'],
            }
            tags += [
                f'<meta name="description" content="{text}">',
                *(f'<meta property="og:{key}" content="{value}">'
                  for key, value in graph.items()),
                '<meta name="twitter:card" content="summary_large_image">',
                f'<link rel="canonical" href="{url}">',
            ]
        tags += [
            f'<script>{THEME_SCRIPT}</script>',
            '<link rel="preload" href="/fonts/jbc-sans.woff2" as="font" '
            'type="font/woff2" crossorigin>',
            f'<style>\n{self.css}\n</style>',
            f'<noscript><style>{NO_SCRIPT}</style></noscript>',
            '<link rel="icon" type="image/svg+xml" href="/favicon.svg">',
            '<link rel="alternate" type="text/plain" href="/llms.txt" '
            'title="Everything on this site as plain text">',
            '<script type="module" src="/js/site.js"></script>',
            f'<script type="speculationrules">{SPECULATION}</script>',
        ]
        if name in ('index', '404'):
            tags += [
                f'<link rel="preload" href="/art/{image}.webp" as="image" '
                f'media="(prefers-color-scheme: {theme})">'
                for image, theme in (('cell', 'light'), ('cell-dark', 'dark'))
            ]
        if name in ('index', 'projects'):
            tags.append(self.colour_script())
        if name == 'index':
            tags.append(
                '<script type="application/ld+json">'
                f'{self.structured_data()}</script>'
            )
        return '\n'.join(tags)

    def structured_data(self):
        """Describe me and my main paper for search engines."""
        site = self.site
        me = f"{site['url']}/#person"
        paper = self.main_paper()
        job = next((j for j in self.cv['work'] if j['endDate'] == 'Present'),
                   None)
        year, month, day = f"{paper['date']} Jan 1".split()[:3]
        person = {
            '@type': 'Person',
            '@id': me,
            'name': site['name'],
            'url': site['url'],
            'image': f"{site['url']}{SHARE_IMAGE}",
            'email': f"mailto:{site['email']}",
            'alumniOf': {
                '@type': 'CollegeOrUniversity',
                'name': self.cv['education'][0]['institution'],
            },
            'sameAs': [s['url'] for s in site['social']],
        }
        if job:
            person['jobTitle'] = job['position']
            person['worksFor'] = {
                '@type': 'Organization', 'name': job['company']}
            if job.get('website'):
                person['worksFor']['url'] = job['website']
        article = {
            '@type': 'ScholarlyArticle',
            'headline': paper['title'],
            'datePublished':
                f'{year}-{MONTHS.index(month) + 1:02}-{int(day):02}',
            'isPartOf': {'@type': 'Periodical', 'name': paper['journal']},
            'url': doi(paper),
            'author': {'@id': me},
        }
        text = json.dumps(
            {'@context': 'https://schema.org', '@graph': [person, article]},
            ensure_ascii=False,
        )
        # A title with </script> in it must not end the script.
        return text.replace('<', '\\u003c')

    def main_paper(self):
        wanted = self.site['research']['paperDoi']
        return next(p for p in self.papers if p['doi'] == wanted)

    def header(self, name):
        def item(entry):
            here = entry['url'] == f'/{name}.html'
            current = ' aria-current="page"' if here else ''
            return (
                f"<a href=\"{esc(entry['url'])}\"{current}>"
                f"{esc(entry['label'])}</a>"
            )
        return (
            '<header class="top"><div class="veil"><i></i><i></i><i></i>'
            '<i></i></div><div class="wrap">'
            f"<a class=\"home\" href=\"/\" "
            f"aria-label=\"{esc(self.site['name'])}, home\">{MARK}</a>"
            f'<nav aria-label="Main">{each(self.site["nav"], item)}</nav>'
            '<button id="theme" type="button" '
            f'aria-label="Switch between light and dark">{THEME_ICON}'
            '</button></div></header>'
        )

    def footer(self):
        site = self.site
        email = esc(site['email'])
        social = each(
            site['social'], lambda s: link(s['url'], esc(s['label'])))
        return (
            f'<footer class="band foot">{contours()}<div class="wrap">'
            f"<h2>{esc(site['contact']['title'])}</h2>"
            f"<p>{esc(site['contact']['body'])}</p>"
            f'<a class="mail" href="mailto:{email}">'
            f"{email.replace('@', '<wbr>@')}</a>"
            f'<div class="ends"><nav aria-label="Elsewhere">{social}</nav>'
            # December already shows the year that is about to start.
            f"<p>© {self.today.year + (self.today.month == 12)} "
            f"{esc(site['name'])}</p>"
            '<button type="button" id="cookie-settings" hidden>'
            f"{esc(site['cookies']['settings'])}</button>"
            '</div></div></footer>'
        )

    def cookie_card(self):
        """Return the question that js/consent.js shows and answers."""
        text = self.site['cookies']
        source = link(text['link']['url'], esc(text['link']['label']))
        return (
            f'<aside id="cookies" data-analytics="{ANALYTICS_ID}" '
            f"aria-label=\"{esc(text['settings'])}\" hidden>"
            '<div class="mini" aria-hidden="true"><i class="cell"></i>'
            '<i class="cookie"></i></div>'
            f"<p><strong>{esc(text['title'])}</strong> "
            f"{esc(text['before'])}{source}{esc(text['after'])}"
            f"<span class=\"past\" data-yes=\"{esc(text['now']['yes'])}\" "
            f"data-no=\"{esc(text['now']['no'])}\"></span></p>"
            f"<div class=\"choice\"><button type=\"button\">"
            f"{esc(text['yes'])}</button><button type=\"button\">"
            f"{esc(text['no'])}</button></div></aside>"
        )

    def poster(self, project):
        """Return the picture of a project."""
        inner = self.art.get(project.get('art')) or cluster(project['name'])
        return (
            '<span class="art"><svg viewBox="0 0 320 260" '
            f'aria-hidden="true">{inner}</svg></span>'
        )

    @staticmethod
    def result(project):
        """Return what a project has achieved, if projects.json says it."""
        if not project.get('result'):
            return ''
        return f"<span class=\"result\">{bold(project['result'])}</span>"

    def card_style(self, project):
        """Name a card and its colour. The fallback is for no JavaScript."""
        name = slug(project['name'])
        if project.get('tint'):
            return f"--name:{name};--c:var(--card-{project['tint']})"
        tint = TINTS[self.projects.index(project) % len(TINTS)]
        return f'--name:{name};--c:var(--c-{name},var(--card-{tint}))'

    def colour_script(self):
        """Return the script that deals the card colours."""
        names = [p['name'] for p in self.projects]
        shown = [names.index(n) for n in self.site['projects']['featured']]
        # A project with its own colour does not take part.
        fixed = {i for i, p in enumerate(self.projects) if p.get('tint')}

        def touching(columns, posters):
            pairs = {(i - columns, i) for i in range(columns, len(names))}
            pairs |= {(i - 1, i) for i in range(len(names)) if i % columns}
            pairs |= {(shown[a], shown[b]) for a, b in posters
                      if b < len(shown)}
            return sorted(p for p in pairs if not fixed & set(p))

        layouts = [(width, touching(columns, posters))
                   for width, columns, posters in LAYOUTS]
        slugs = json.dumps([slug(n) for n in names])
        return (
            f'<script>{self.colours}'
            f'dealColours({slugs},{json.dumps(layouts)})</script>'
        )

    @staticmethod
    def stage():
        """Return where the cell lives. style.css gives its still image."""
        return '<div class="stage" id="stage"></div>'

    # Pages

    def home(self):
        return '\n'.join([
            self.hero_section(),
            self.research_section(),
            self.compression_section(),
            self.sharing_section(),
        ])

    def hero_section(self):
        hero = self.site['hero']
        actions = each(
            hero['actions'], lambda a: link(a['url'], esc(a['label']), 'btn'))
        return (
            '<section class="hero" id="hero"><div class="wrap">'
            f"<h1>{lines(self.site['name'].split(' '), 'span')}</h1>"
            f"<div class=\"intro\"><p class=\"title\">{esc(hero['role'])}</p>"
            f"<p class=\"say\">{lines(hero['statement'], 'span')}</p>"
            f"<p class=\"now\">{lines(hero['now'], 'span')}</p>"
            f'<div class="acts">{actions}</div></div>'
            f"{self.stage()}<p class=\"hint\">{esc(hero['hint'])}</p>"
            '</div></section>'
        )

    def research_section(self):
        text, paper = self.site['research'], self.main_paper()
        return (
            '<section class="band lattice"><div class="wrap">'
            f'<div class="text">{heading(text)}'
            f"{lines(text['body'], 'p')}"
            '<article class="paper"><h3>'
            f"{link(doi(paper), esc(paper['title']))}</h3>"
            f"{authors(paper['authors'])}"
            f"<p>{venue(paper)}, {esc(paper['year'])}</p></article>"
            f"{more(text['link'])}</div>"
            '<figure><canvas id="lattice" role="img" '
            f"aria-label=\"{esc(text['caption'])}\"></canvas>"
            f"<figcaption><strong>{esc(text['hint'])}</strong> "
            f"{esc(text['caption'])}</figcaption></figure></div></section>"
        )

    def compression_section(self):
        text = self.site['compression']
        start, end = text['from'], text['to']
        stats = each(text['stats'], lambda s: (
            f"<div><dt>{esc(s['label'])}</dt>"
            f"<dd>{esc(s['value'])}</dd></div>"
        ))
        return (
            '<section class="band shrink"><div class="wrap">'
            f'<div class="text">{heading(text)}'
            f"{lines(text['body'], 'p')}"
            f"<p class=\"also\">{esc(text['also'])}</p>"
            f"{more(text['link'])}</div>"
            f'<figure><p class="read"><b id="size">{start}</b> '
            f"{esc(text['unit'])}</p>"
            f'<canvas id="blocks" data-from="{start}" data-to="{end}" '
            f'role="img" aria-label="{start} hexagons shrink to {end}">'
            '</canvas><input type="range" id="press" min="0" max="100" '
            'value="0" aria-label="Compression" '
            f"aria-valuetext=\"{start} {esc(text['unit'])}\">"
            f"<figcaption>{esc(text['caption'])}</figcaption></figure>"
            f'<dl>{stats}</dl></div></section>'
        )

    def sharing_section(self):
        text = self.site['projects']
        by_name = {p['name']: p for p in self.projects}
        posters = each((by_name[n] for n in text['featured']), lambda p: (
            '<a class="poster" '
            f"href=\"/projects.html#{slug(p['name'])}\" "
            f'style="{self.card_style(p)}">{self.poster(p)}'
            f"<span class=\"label\"><strong>{titled(p['name'])}</strong>"
            f"<span>{esc(p['tagline'])}</span>"
            f"{self.result(p)}</span></a>"
        ))
        return (
            '<section class="band built"><div class="wrap text">'
            f"{heading(text)}{lines(text['body'], 'p')}</div>"
            f'<div class="posters live">{posters}</div>'
            f"<div class=\"wrap\">{more(text['link'])}</div></section>"
        )

    def page_head(self, name, extra=''):
        meta = self.site['pages'][name]
        return (
            f'<section class="band head {name}"><div class="wrap">'
            f"<h1>{esc(meta['heading'])}</h1>"
            f"<p>{esc(meta['lead'])}</p></div>{extra}</section>"
        )

    def project_card(self, project):
        url = project.get('url')
        links = project.get('links', [])
        topics = project['category'] in ('Global Shapers', 'Community')
        facts = [
            ('With', esc(project.get('organization', ''))),
            ('Press', ', '.join(
                link(m['url'], esc(m['outlet']))
                for m in project.get('press', []))),
            ('See also', ', '.join(
                link(x['url'], esc(x['label'])) for x in links)),
            ('Topics' if topics else 'Built with',
             esc(', '.join(project['keywords']))),
        ]
        facts = each((f for f in facts if f[1]), lambda f: (
            f'<div><dt>{f[0]}</dt><dd>{f[1]}</dd></div>'))
        text = paragraphs(project['description'])
        if project.get('details'):
            text += paragraphs(project['details'])
        if url:
            text += link(url, f'Visit {esc(host(url))}{ARROW}', 'btn')
        name = slug(project['name'])
        return (
            f'<details class="card" id="{name}" '
            f'style="{self.card_style(project)}" '
            f"data-group=\"{slug(project['category'])}\"><summary>"
            f'{self.poster(project)}<span class="label">'
            '<strong role="heading" aria-level="2">'
            f"{titled(project['name'])}</strong>"
            f"<span>{esc(project['tagline'])}</span>"
            f'<span class="date">{esc(years(project))}</span></span>'
            f'{SIGN}</summary>'
            f'<div class="body"><div>{text}</div><dl>{facts}</dl></div>'
            '</details>'
        )

    def projects_page(self):
        buttons = [('', 'All', len(self.projects))]
        buttons += [(slug(g), g, count) for g, count in self.groups.items()]
        filters = each(buttons, lambda b: (
            f'<button type="button" data-group="{b[0]}" '
            f'aria-pressed="{str(not b[0]).lower()}">{esc(b[1])} '
            f'<span>{b[2]}</span></button>'
        ))
        return (
            f"{self.page_head('projects')}\n"
            '<section class="band list"><div class="wrap">'
            '<div class="filters" role="group" '
            f'aria-label="Filter projects by area">{filters}</div>'
            f'<div class="cards">{each(self.projects, self.project_card)}'
            '</div></div></section>'
        )

    def research_page(self):
        def paper(item):
            title = link(doi(item), esc(item['title']))
            return (
                f"<article><p class=\"where\"><em>{esc(item['journal'])}</em>"
                f"<span>{esc(item['date'])}</span></p>"
                f"<div><h3>{title}</h3>{authors(item['authors'])}"
                f'<p>{venue(item)}. '
                f"{link(doi(item), 'doi:' + esc(item['doi']))}</p>"
                '</div></article>'
            )

        def talk(item):
            title = esc(item['title'])
            if item.get('url'):
                title = link(item['url'], title)
            place = item.get('location', '')
            if place == 'Location TBD':
                place = ''
            date = item['date'].removeprefix(str(item['year'])).strip()
            place = ', '.join(esc(x) for x in (place, date) if x)
            return (
                f'<li><div><h4>{title}</h4>'
                f"<p>{', '.join(map(author, item['authors']))}</p></div>"
                f"<p class=\"at\"><strong>{esc(item['conference'])}</strong>"
                f'{place}</p></li>'
            )

        by_year = {}
        for item in self.talks:
            by_year.setdefault(item['year'], []).append(item)
        talks = each(sorted(by_year, reverse=True), lambda year: (
            f'<section><h3>{year}</h3>'
            f'<ul>{each(by_year[year], talk)}</ul></section>'
        ))
        figure = '<canvas id="lattice" aria-hidden="true"></canvas>'
        return (
            f"{self.page_head('research', figure)}\n"
            '<section class="band papers"><div class="wrap">'
            f'<h2>Journal papers</h2>{each(self.papers, paper)}'
            '</div></section>\n'
            '<section class="band talks"><div class="wrap">'
            f'<h2>Conferences and talks</h2>{talks}</div></section>'
        )

    def lost_page(self):
        meta = self.site['pages']['404']
        return (
            '<section class="hero lost" id="hero"><div class="wrap">'
            f"<h1>{lines(meta['heading'].split(' '), 'span')}</h1>"
            f"<div class=\"intro\"><p class=\"say\">{esc(meta['lead'])}</p>"
            '<div class="acts"><a class="btn" href="/">Take me home</a>'
            f'</div></div>{self.stage()}</div></section>'
        )

    # CV

    def year_of(self, text, end=False):
        """Return "Sep 2020" as years. An end counts to its month's end."""
        if text == 'Present':
            return self.today.year + self.today.month / 12
        if text[:3] in MONTHS:
            month = MONTHS.index(text[:3]) + end
            return int(text[-4:]) + month / 12
        return int(text[-4:]) + end

    def cv_part(self, key, inner, css='pair'):
        return (
            f'<section class="{key}"><h2>{esc(self.cv["headings"][key])}'
            f'</h2><div><div class="{css}">{inner}</div></div></section>'
        )

    def jobs(self):
        """Draw the jobs. Each top line shows when the job ran."""
        work = self.cv['work']
        first = min(self.year_of(j['startDate']) for j in work)
        total = self.year_of('Present') - first

        def share(length):
            return f'{length / total * 100:.2f}%'

        def job(item):
            start = self.year_of(item['startDate'])
            end = self.year_of(item['endDate'], end=True)
            points = each(item['highlights'], lambda h: f'<li>{esc(h)}</li>')
            return (
                f"<details class=\"job\"{' open' * (item is work[0])}>"
                '<summary><span class="track" aria-hidden="true" '
                f'style="--from:{share(start - first)};'
                f'--long:{share(end - start)}"></span>'
                f"<span class=\"what\"><strong>{esc(item['position'])}"
                f"</strong><span>{esc(item['company'])}</span></span>"
                f'<span class="date">{when(item)}<span class="place">'
                f"{esc(item['location'])}</span></span>{SIGN}</summary>"
                f'<ul>{points}</ul></details>'
            )

        ticks = range(math.ceil(first), math.ceil(first + total - .3))
        axis = each(ticks, lambda year: (
            f'<span style="left:{share(year - first)}">{year}</span>'))
        return (
            f'<div class="axis" aria-hidden="true">{axis}</div>'
            f'{each(work, job)}'
        )

    def cv_page(self):
        cv, basics = self.cv, self.cv['basics']

        def item(title, sub='', dates='', text=''):
            parts = [f'<article><h3>{title}</h3>']
            for css, value in (('sub', sub), ('date', dates), ('', text)):
                if value:
                    css = f' class="{css}"' if css else ''
                    parts.append(f'<p{css}>{value}</p>')
            return ''.join(parts) + '</article>'

        def project(entry):
            title = titled(entry['name'])
            if entry.get('url'):
                title = link(entry['url'], title)
            text = entry.get('pdf') or entry['description']
            return item(title, dates=when(entry), text=esc(text))

        education = each(cv['education'], lambda e: (
            f"<article><p class=\"score\">{esc(e['score'])}</p><div>"
            f"<h3>{esc(e['studyType'])}</h3>"
            f"<p class=\"sub\">{esc(e['institution'])}</p>"
            f"<p class=\"date\">{when(e)}</p><p>{esc(e['summary'])}</p>"
            '</div></article>'
        ))
        papers = each(self.papers, lambda p: item(
            link(doi(p), esc(p['title'])), esc(p['journal']),
            esc(p['year'])))
        volunteer = each(cv['volunteer'], lambda v: item(
            esc(v['position']), esc(v['organization']), when(v),
            esc(v['summary'])))
        skills = each(cv['skills'], lambda s: item(
            esc(s['name']),
            text=esc(', '.join(k for k in s['keywords'] if k))))
        awards = each(cv['awards'], lambda a: item(
            esc(a['title']), esc(a['awarder'])))
        languages = each(cv['languages'], lambda x: item(
            esc(x['language']), text=esc(x['fluency'])))
        talks = more({'url': '/research.html',
                      'label': 'All papers and talks'})
        others = more({'url': '/projects.html', 'label': 'All projects'})
        email = esc(basics['email'])
        return ''.join([
            '<section class="band head cv-head"><div class="wrap">',
            f"<h1>{esc(basics['name'])}</h1>",
            f"<p class=\"role\">{lines(basics['label'].split(' | '), 'span')}"
            '</p>',
            f'<p class="reach"><a href="mailto:{email}">{email}</a>',
            f"<span>{esc(basics['location']['address'])}</span></p>",
            f'<a class="btn" href="{CV_PDF}" download>',
            'Download as one-page PDF</a></div></section>\n',
            '<div class="band cv"><div class="wrap">',
            '<section class="profile"><h2>Profile</h2><div class="lead">',
            f"{paragraphs(basics['summary'])}</div></section>",
            self.cv_part('work', self.jobs(), 'jobs'),
            self.cv_part('education', education, 'degrees'),
            self.cv_part('publications', papers + talks),
            self.cv_part('projects', each(cv['projects'], project) + others),
            self.cv_part('volunteer', volunteer),
            self.cv_part('skills', skills),
            self.cv_part('awards', awards),
            self.cv_part('languages', languages),
            f'</div></div>\n{self.sheet()}',
        ])

    def sheet(self):
        """Draw the one-page CV that is printed instead of the page.

        It holds the entries of data/cv.json that have "pdf": a list of
        highlight numbers for a job, a short text for a project or degree,
        or true for the rest.
        """
        cv, basics = self.cv, self.cv['basics']

        def chosen(key):
            return [x for x in cv[key] if x.get('pdf')]

        def part(key, inner):
            title = esc(cv['headings'][key].split(' & ')[0])
            return f'<section><h2>{title}</h2><div>{inner}</div></section>'

        def entry(title, item, sub='', body=''):
            sub = f', {esc(sub)}' if sub else ''
            dates = re.sub('now$', 'present', when(item))
            return (
                f'<article><h3><span><b>{esc(title)}</b>{sub}</span>'
                f'<time>{dates}</time></h3>{body}</article>'
            )

        def job(item):
            points = each(item['pdf'], lambda n: (
                f"<li>{esc(item['highlights'][n - 1])}</li>"))
            return entry(item['position'], item, item['company'],
                         f'<ul>{points}</ul>')

        def degree(item):
            return entry(item['studyType'], item, body=(
                f"<p>{esc(item['institution'])}. Grade "
                f"{esc(item['score'])}. {esc(item['pdf'])}</p>"))

        def project(item):
            name = titled(item['name'].split(':')[0])
            if item.get('url'):
                name = link(item['url'], name)
            return f"<p><b>{name}.</b> {esc(item['pdf'])}</p>"

        papers = each(self.papers, lambda p: (
            f"<p>{link(doi(p), esc(p['title']))}. "
            f"<i>{esc(p['journal'])}</i>, {esc(p['year'])}.</p>"))
        volunteer = each(chosen('volunteer'), lambda v: entry(
            v['position'], v, v['organization']))
        skills = each(chosen('skills'), lambda s: (
            f"<b>{esc(s['name'])}:</b> {esc(', '.join(s['keywords']))}. "))
        awards = '. '.join(
            f"<b>{esc(a['title'])}</b>, {esc(a['awarder'])}"
            for a in chosen('awards'))
        languages = '. '.join(
            f"<b>{esc(x['language'])}:</b> {esc(x['fluency'])}"
            for x in cv['languages'])
        email, website = esc(basics['email']), basics['website']
        return ''.join([
            f"<div class=\"sheet\"><header><h1>{esc(basics['name'])}</h1>",
            f"<p><b>{esc(basics['label'].split(' | ')[0])}</b></p>",
            f'<p><a href="mailto:{email}">{email}</a> · ',
            f'{link(website, esc(host(website)))} · ',
            *(f"{link(s['url'], esc(s['label']))} · "
              for s in self.site['social'] if s['label'] != 'Bluesky'),
            f"{esc(basics['location']['address'])}</p></header>",
            f"<p>{esc(basics['pdfSummary'])}</p>",
            part('work', each(chosen('work'), job)),
            part('education', each(chosen('education'), degree)),
            part('publications', papers),
            part('projects', each(chosen('projects'), project)),
            part('volunteer', volunteer),
            part('skills', f'<p>{skills}</p>'),
            part('awards', f'<p>{awards}.</p>'),
            part('languages', f'<p>{languages}.</p>'),
            '</div>',
        ])
