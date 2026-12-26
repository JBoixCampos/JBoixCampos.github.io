"""Look for mistakes in data/ and explain them in plain words."""

import difflib
import json
import re

EM_DASH = '\N{EM DASH}'
DATE = re.compile(
    r'((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) )?\d{4}|Present')
PAPER_DATE = re.compile(
    r'\d{4}( (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)( \d{1,2})?)?')
PERIOD = ('startDate', 'endDate')
STATUS = ('active', 'completed')
LISTS = ('highlights', 'keywords', 'authors')
LINKS = {'links': ('label', 'url'), 'press': ('outlet', 'url')}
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


def wrong_kinds(data):
    """Check that text is text, a list is a list and dates are dates."""
    for where, fields, item in entries(data):
        for field, value in item.items():
            optional = field not in fields
            if field == 'pdf' or optional and value is None:
                continue
            if field in LISTS:
                if not is_list(value, str):
                    yield (f'{where}: "{field}" must be a list of texts, like '
                           '["one", "two"].')
            elif field in LINKS:
                yield from wrong_links(where, field, value)
            elif field == 'year':
                if not isinstance(value, int):
                    yield f'{where}: "year" must be a number, without quotes.'
            elif field in PERIOD:
                if not DATE.fullmatch(str(value)) or not is_text(value):
                    yield (f'{where}: "{field}" is {shown(value)}. Write it '
                           'like "Sep 2026", "2026" or "Present".')
            elif not is_text(value):
                yield (f'{where}: "{field}" is {shown(value)}, and it must '
                       'be a text between quotes.')


def is_text(value):
    return isinstance(value, str)


def is_list(value, kind):
    return isinstance(value, list) and all(
        isinstance(x, kind) and not isinstance(x, bool) for x in value)


def shown(value):
    """Return a value as it is written in the file."""
    return json.dumps(value, ensure_ascii=False)


def wrong_links(where, field, value):
    needed = LINKS[field]
    if not is_list(value, dict):
        yield f'{where}: "{field}" must be a list of {{...}} entries.'
        return
    for number, item in enumerate(value, 1):
        for name in needed:
            if not is_text(item.get(name)):
                yield f'{where}: "{field}" number {number} needs "{name}".'


def wrong_words(data):
    """Look for what must not reach the site, in any text of any file."""
    def texts(value, path):
        if isinstance(value, dict):
            for key, item in value.items():
                yield from texts(item, f'{path}, {key}')
        elif isinstance(value, list):
            for number, item in enumerate(value, 1):
                name = item.get('name') if isinstance(item, dict) else None
                yield from texts(item, f'{path}, {name or number}')
        elif is_text(value):
            yield path, value

    for file, content in data.items():
        for path, text in texts(content, f'data/{file}.json'):
            if EM_DASH in text:
                yield f'{path}: there is an em dash. Use a comma or a colon.'
            if 'linkedin.com/posts' in text:
                yield f'{path}: this links to a LinkedIn post.'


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
        if project.get('status', STATUS[0]) not in STATUS:
            yield (f'{where}: "status" is {shown(project["status"])}. '
                   'Write "active" or "completed".')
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
        total = len(job.get('highlights') or [])
        if not is_list(job.get('pdf', []), int):
            yield (f'data/cv.json, work, "{job.get("position")}": "pdf" must '
                   'list the numbers of its highlights, like [1, 3].')
            continue
        for number in job.get('pdf', []):
            if not 1 <= number <= total:
                yield (f'data/cv.json, work, "{job.get("position")}": "pdf" '
                       f'asks for highlight {number}, but it has {total}.')


def wrong_paper_dates(data):
    for paper in data['publications']['publications']:
        date = paper.get('date', '2000')
        if not PAPER_DATE.fullmatch(str(date)):
            yield (f'data/publications.json, "{paper.get("title")}": "date" '
                   f'is {shown(date)}. Write it like "2026 Jan 2".')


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
        *wrong_kinds(data),
        *wrong_words(data),
        *wrong_paper_dates(data),
        *wrong_names(data, art, tints),
        *wrong_highlights(data),
        *dead_links(data, pages, root),
    ]
