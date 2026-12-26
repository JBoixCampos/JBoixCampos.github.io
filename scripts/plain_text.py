"""Write llms.txt, a plain text copy of everything on the site."""

import re

MY_NAMES = {'Boix-Campos J', 'Boix Campos J'}
EM_DASH = '—'

LINKS = """\
## Links

- Portfolio: https://jboixcampos.github.io/
- Projects: https://jboixcampos.github.io/projects.html
- Research: https://jboixcampos.github.io/research.html
- CV: https://jboixcampos.github.io/cv.html
- GitHub: https://github.com/JBoixCampos
- LinkedIn: https://www.linkedin.com/in/javier-boix-campos
- Bluesky: https://bsky.app/profile/jboixcampos.bsky.social
- Email: javierboixcampos@gmail.com
"""


def authors(names):
    """Join author names, marking mine in bold."""
    return ', '.join(
        f'**{n}**' if n.strip() in MY_NAMES else n for n in names
    )


def status(project):
    """Format the status line of a project."""
    start, end = project.get('startDate'), project.get('endDate')
    if project.get('status') == 'active':
        return f'Active ({start}–)' if start else 'Active'
    if start and end and start != end:
        return f'Completed ({start}–{end})'
    return f'Completed ({end or start})' if (end or start) else 'Completed'


def flat(text):
    """Join text that may be one string or a list of lines."""
    return text if isinstance(text, str) else ' '.join(text)


def highlights_section(site):
    """Summarise the home page from the text it shows."""
    hero, projects = site['hero'], site['projects']
    research, model = site['research'], site['compression']
    stats = '; '.join(f"{s['value']} {s['label']}" for s in model['stats'])
    return '\n'.join([
        '## Home page highlights (in order)',
        '',
        f"{flat(hero['statement'])} {flat(hero['now'])}",
        '',
        f"1. **{research['title']}.** {flat(research['body'])} "
        f"https://doi.org/{research['paperDoi']}",
        f"2. **{model['title']}.** {flat(model['body'])} {stats}. "
        f"{model.get('also', '')} {model['link']['url']}",
        f"3. **{projects['title']}.** {flat(projects['body'])} "
        f"Featured: {', '.join(projects['featured'])}.",
        '',
    ])


def profile_section(cv):
    b = cv['basics']
    return '\n'.join([
        '## Profile',
        '',
        f"**Name:** {b['name']}",
        f"**Role:** {b['label']}",
        f"**Location:** {b['location']['address']}",
        f"**Email:** {b['email']}",
        f"**Website:** {b['website']}",
        '',
        f"**Summary:** {b['summary']}",
        '',
    ])


def work_section(cv):
    out = [f"## {cv['headings'].get('work', 'Professional Experience')}", '']
    for job in cv['work']:
        out += [
            f"### {job['position']} · {job['company']}",
            f"**Period:** {job['startDate']} – {job['endDate']}",
            f"**Location:** {job['location']}",
        ]
        out += [f'- {h}' for h in job['highlights']]
        out.append('')
    return '\n'.join(out)


def education_section(cv):
    out = [f"## {cv['headings'].get('education', 'Education')}", '']
    for edu in cv['education']:
        out += [
            f"### {edu['studyType']}",
            f"**Institution:** {edu['institution']}",
            f"**Period:** {edu['startDate']} – {edu['endDate']}",
            f"**Location:** {edu['location']}",
            f"**Grade:** {edu['score']}",
            edu['summary'],
            '',
        ]
    return '\n'.join(out)


def skills_section(cv):
    out = [f"## {cv['headings'].get('skills', 'Technical Skills')}", '']
    for group in cv['skills']:
        keywords = ', '.join(k for k in group['keywords'] if k)
        out.append(f"- **{group['name']}:** {keywords}")
    out.append('')
    return '\n'.join(out)


def projects_section(projects):
    out = ['## Projects & Leadership', '']
    for p in projects['projects']:
        out += [f"### {p['name']} · {p['tagline']}",
                f'**Status:** {status(p)}']
        category = p['category']
        if p.get('organization'):
            category += f" ({p['organization']})"
        out.append(f'**Category:** {category}')
        if p.get('url'):
            out.append(f"**URL:** {p['url']}")
        if p.get('press'):
            press = ', '.join(
                f"{m['outlet']} ({m['url']})" for m in p['press']
            )
            out.append(f'**Press:** {press}')
        description = p['description']
        if p.get('details'):
            description += ' ' + p['details']
        out += [description,
                f"**Keywords:** {', '.join(p['keywords'])}", '']
    return '\n'.join(out)


def journals_section(pubs):
    out = ['## Journal Publications', '']
    for p in pubs['publications']:
        if p.get('type') != 'journal':
            continue
        venue = p['journal']
        if p.get('volume'):
            venue += f", Vol. {p['volume']}"
        if p.get('issue'):
            venue += f", No. {p['issue']}"
        if p.get('pages'):
            venue += f", pp. {p['pages']}"
        out += [
            f"### {p['title']}",
            f"**Authors:** {authors(p['authors'])}",
            f'**Journal:** {venue}',
            f"**Date:** {p['date']}",
            f"**DOI:** https://doi.org/{p['doi']}",
            '',
        ]
    return '\n'.join(out)


def conferences_section(pubs):
    out = ['## Conference Contributions', '']
    for c in pubs['conferences']:
        where = []
        if c.get('location') and c['location'] != 'Location TBD':
            where.append(c['location'])
        date = re.sub(r'^\d{4}\s*', '', c.get('date', '')).strip()
        if date:
            where.append(date)
        if c.get('journal'):
            where.insert(0, c['journal'])
        tail = f" {', '.join(where)}." if where else ''
        out.append(
            f"- **{c['year']}**: \"{c['title']}\" "
            f"({authors(c['authors'])}). {c['conference']}.{tail}"
        )
    out.append('')
    return '\n'.join(out)


def awards_section(cv):
    out = [f"## {cv['headings'].get('awards', 'Key Certifications')}", '']
    for a in cv['awards']:
        out.append(f"- **{a['title']}**: {a['awarder']} ({a['category']})")
    out.append('')
    return '\n'.join(out)


def volunteer_section(cv):
    out = [f"## {cv['headings']['volunteer']}", '']
    for v in cv['volunteer']:
        out.append(
            f"- **{v['position']}**, {v['organization']} "
            f"({v['startDate']} – {v['endDate']}): {v['summary']}"
        )
    out.append('')
    return '\n'.join(out)


def languages_section(cv):
    out = [f"## {cv['headings']['languages']}", '']
    for lang in cv['languages']:
        out.append(f"- **{lang['language']}:** {lang['fluency']}")
    out.append('')
    return '\n'.join(out)


def build(site, cv, projects, publications):
    """Return the text of llms.txt."""
    header = '\n'.join([
        '# Javier Boix Campos · Portfolio',
        '',
        "> This file is generated by scripts/build.py from the site's "
        'JSON data sources:',
        '> - /data/site.json (home page text and contact)',
        '> - /data/cv.json (profile, experience, education, skills, awards)',
        '> - /data/projects.json (projects and leadership roles)',
        '> - /data/publications.json (journal papers and conference '
        'contributions)',
        '>',
        '> The pages at https://jboixcampos.github.io are built from the '
        'same files.',
        '> Fetch this file for a complete, LLM-parseable snapshot of them.',
        '',
    ])
    sections = [
        header,
        highlights_section(site),
        profile_section(cv),
        work_section(cv),
        education_section(cv),
        skills_section(cv),
        projects_section(projects),
        journals_section(publications),
        conferences_section(publications),
        volunteer_section(cv),
        awards_section(cv),
        languages_section(cv),
        LINKS,
    ]
    text = '\n---\n\n'.join(s.rstrip('\n') + '\n' for s in sections)
    if EM_DASH in text:
        raise ValueError('Em dash found in generated llms.txt')
    if 'linkedin.com/posts' in text:
        raise ValueError('Link to a LinkedIn post found in llms.txt')
    return text
