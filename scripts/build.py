"""Build the whole site from data/, art/ and style.css.

Writes the five HTML pages, llms.txt and sitemap.xml. The GitHub Action
in .github/workflows/build.yml runs this and commits the result. To run
it locally, from the repository root:

    python3 scripts/build.py

If the data has mistakes it lists them and writes nothing. Only the
standard library is used.
"""

import datetime
import json
import pathlib
import re
import sys

import checks
import pages
import plain_text

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUTPUTS = {
    'index': '/',
    'projects': '/projects.html',
    'research': '/research.html',
    'cv': '/cv.html',
}


def load(name):
    """Return the parsed JSON file data/<name>.json."""
    path = ROOT / 'data' / f'{name}.json'
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except json.JSONDecodeError as error:
        sys.exit(
            f'data/{name}.json is not valid near line {error.lineno}: '
            f'{error.msg}.\nLook for a missing or extra comma or quote there '
            'or just before.')


def source(name):
    """Return a CSS or JavaScript file without comments or indentation."""
    text = (ROOT / name).read_text(encoding='utf-8')
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.DOTALL)
    return '\n'.join(s.strip() for s in text.splitlines() if s.strip())


def with_fallback(css):
    """Add plain copies of the light-dark() colours for older browsers."""
    pairs = re.findall(
        r'(--[\w-]+): light-dark\((#\w+), (#\w+)\);', css)
    if len(pairs) != css.count('light-dark('):
        sys.exit('style.css: use light-dark(#light, #dark) only for the '
                 'variables at the top.')
    light = ''.join(f'{name}:{value};' for name, value, _ in pairs)
    dark = ''.join(f'{name}:{value};' for name, _, value in pairs)
    return (
        f'{css}\n@supports not (color: light-dark(#000, #fff)) {{\n'
        f':root {{ {light} }}\n'
        '@media (prefers-color-scheme: dark) {\n'
        f":root:not([data-theme='light']) {{ {dark} }}\n}}\n"
        f":root[data-theme='dark'] {{ {dark} }}\n}}"
    )


def write(name, text):
    """Write a file and say whether its content changed."""
    path = ROOT / name
    if path.exists() and path.read_text(encoding='utf-8') == text:
        return False
    path.write_text(text, encoding='utf-8')
    print(f'Wrote {name}')
    return True


def known_dates():
    """Return the last change of every page listed in sitemap.xml."""
    path = ROOT / 'sitemap.xml'
    if not path.exists():
        return {}
    return dict(re.findall(
        r'<loc>(.*?)</loc>\s*<lastmod>(.*?)</lastmod>',
        path.read_text(encoding='utf-8'),
    ))


def sitemap(site_url, dates):
    """Return sitemap.xml for a mapping of page path to last change."""
    urls = '\n'.join(
        f'  <url>\n    <loc>{site_url}{path}</loc>\n'
        f'    <lastmod>{date}</lastmod>\n  </url>'
        for path, date in dates.items()
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f'{urls}\n</urlset>\n'
    )


def main():
    data = {
        name: load(name)
        for name in ('site', 'cv', 'projects', 'publications')
    }
    found = checks.problems(data, OUTPUTS, ROOT, (*pages.TINTS, 'ash'))
    if found:
        sys.exit('Nothing was built. Please fix:\n- ' + '\n- '.join(found))

    today = datetime.date.today()
    builder = pages.Builder(
        data, ROOT / 'art', with_fallback(source('style.css')),
        source('scripts/colours.js'), today)

    # Everything is drawn before the first file is written.
    drawn = {name: builder.page(name) for name in (*OUTPUTS, '404')}
    text = plain_text.build(**data)

    site_url = data['site']['url']
    before = known_dates()
    dates = {}
    for name, path in OUTPUTS.items():
        changed = write(f'{name}.html', drawn[name])
        dates[path] = (
            today.isoformat() if changed
            else before.get(site_url + path, today.isoformat())
        )
    write('404.html', drawn['404'])
    write('sitemap.xml', sitemap(site_url, dates))
    write('llms.txt', text)


if __name__ == '__main__':
    main()
