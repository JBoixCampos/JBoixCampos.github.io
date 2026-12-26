"""Look for mistakes in data/ and explain them in plain words."""

import difflib
import re

DATE = re.compile(
    r'((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) )?\d{4}|Present')
PERIOD = ('startDate', 'endDate')
# What every entry needs, by file and list.
REQUIRED = {
    ('projects', 'projects'): (
        'name', 'status', 'category', 'tagline', 'description', 'keywords'),
    ('publications', 'publications'): (
        'title', 'authors', 'journal', 'volume', 'issue', 'pages', 'year',
        'date', 'doi'),
    ('publications', 'conferences'): (
        'title', 'authors', 'conference', 'year', 'date'),
    ('cv', 'work'): (
        'company', 'position', 'location', 'highlights', *PERIOD),
    ('cv', 'education'): (
        'institution', 'studyType', 'location', 'score', 'summary', *PERIOD),
    ('cv', 'projects'): ('name', 'description', *PERIOD),
    ('cv', 'volunteer'): ('position', 'organization', 'summary', *PERIOD),
}


def similar(word, options):
    """Return a hint with the option that looks most like a word."""
    lower = {o.lower(): o for o in options}
    close = difflib.get_close_matches(word.lower(), lower, 1)
    return f' Did you mean "{lower[close[0]]}"?' if close else ''


def entries(data):
    """Yield every entry of the lists above with a name for messages."""
    for (file, key), fields in REQUIRED.items():
        for number, item in enumerate(data[file][key], 1):
            label = item.get('name') or item.get('title') or (
                item.get('position') or item.get('studyType'))
            label = f'"{label}"' if label else f'number {number}'
            yield f'data/{file}.json, {key}, {label}', fields, item


def missing_fields(data):
    for where, fields, item in entries(data):
        for field in fields:
            if field not in item:
                yield f'{where}: "{field}" is missing.'
        for field in PERIOD:
            if field in fields and not DATE.fullmatch(item.get(field, '2000')):
                yield (f'{where}: "{field}" is "{item[field]}". Write it '
                       'like "Sep 2026", "2026" or "Present".')


def wrong_names(data, art, tints):
    """Check what one file calls by the name it has in another."""
    projects = data['projects']['projects']
    names = [p['name'] for p in projects if 'name' in p]
    for name in sorted({n for n in names if names.count(n) > 1}):
        yield f'data/projects.json: "{name}" appears more than once.'
    for name in data['site']['projects']['featured']:
        if name not in names:
            yield (f'data/site.json, featured: there is no project "{name}" '
                   f'in data/projects.json.{similar(name, names)}')
    for project in projects:
        where = f'data/projects.json, "{project.get("name")}"'
        picture, tint = project.get('art'), project.get('tint')
        if picture and picture not in art:
            yield (f'{where}: there is no art/{picture}.svg.'
                   f'{similar(picture, art)}')
        if tint and tint not in tints:
            yield (f'{where}: there is no tint "{tint}". '
                   f"Choose from {', '.join(tints)}.")
    wanted = data['site']['research']['paperDoi']
    if wanted not in [p.get('doi') for p in
                      data['publications']['publications']]:
        yield (f'data/site.json, paperDoi: no paper in '
               f'data/publications.json has the DOI {wanted}.')


def wrong_highlights(data):
    for job in data['cv']['work']:
        total = len(job.get('highlights', []))
        for number in job.get('pdf', []):
            if not 1 <= number <= total:
                yield (f'data/cv.json, work, "{job.get("position")}": "pdf" '
                       f'asks for highlight {number}, but it has {total}.')


def dead_links(data, pages, root):
    """Check that the links to this site lead somewhere."""
    site = data['site']
    links = [('nav', x) for x in site['nav']]
    links += [('hero, actions', x) for x in site['hero']['actions']]
    for where, item in links:
        path = item['url'].split('#')[0]
        if not path.startswith('/') or path in pages.values():
            continue
        if not (root / path.lstrip('/')).is_file():
            yield (f'data/site.json, {where}: "{item["label"]}" leads to '
                   f'{path}, which does not exist. README.md explains how '
                   'to add a page.')
    for name in pages:
        if name not in site['pages']:
            yield f'data/site.json, pages: "{name}" is missing.'


def problems(data, pages, root, tints):
    """Return a message for every mistake found."""
    art = [path.stem for path in (root / 'art').glob('*.svg')]
    return [
        *missing_fields(data),
        *wrong_names(data, art, tints),
        *wrong_highlights(data),
        *dead_links(data, pages, root),
    ]
