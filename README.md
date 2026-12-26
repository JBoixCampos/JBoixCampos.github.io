# jboixcampos.github.io

A static site. The pages are written by a small Python script, so what visitors
download is finished HTML. No framework and nothing to install.

Edit the files below on `main` and a GitHub Action rebuilds the site. If it
finds a mistake it changes nothing and says what to fix, in the Actions tab.
Do not edit the `.html` files, the PDF, `llms.txt` or `sitemap.xml`: they are
generated.

To see a change on your computer first (Python 3.12):

    python3 scripts/build.py
    python3 scripts/cv_pdf.py      # only if the CV changed; needs Chrome
    python3 -m http.server

## Add a project

Copy an entry of `data/projects.json` and change it. It needs `name`, `status`
(`active` or `completed`), `category`, `tagline`, `description` and `keywords`.
The rest is optional:

| Field | What it does |
| --- | --- |
| `startDate`, `endDate` | Years shown on the card |
| `url`, `links`, `press` | Button and links inside the card |
| `art` | Picture: `"art": "map"` uses `art/map.svg`, 320 by 260. Draw what sits straight on the card in `var(--art-line)`, which turns light in dark mode. Without it, some cells are drawn |
| `result` | A line for the home page, with the figure in `**bold**` |
| `tint` | A fixed colour. Without it, the colour is random |

A new `category` gets its own filter. To show the project on the home page, add
its name to `featured` in `data/site.json`; five fit best.

## Add a job, a degree or a paper

- **Job or degree:** copy an entry in `data/cv.json`. Dates look like
  `Sep 2026`, or `Present`. An entry only goes in the PDF if it has `pdf`: for a
  job, the numbers of the highlights to print, such as `[1, 3]`; for the rest, a
  short text. The PDF must fit on one page.
- **Paper or talk:** copy an entry in `data/publications.json`. Papers also show
  up in the CV.

## Add a page

1. In `data/site.json`, describe it under `pages` and link to it from `nav`.
2. In `scripts/pages.py`, write a method of `Builder` that returns its content
   (`lost_page` is the shortest example) and add it to the list in `page`.
3. In `scripts/build.py`, add it to `OUTPUTS`.

## Everything else

| To change | Edit |
| --- | --- |
| Texts of the home page, menu, footer, cookies | `data/site.json` |
| Look | `style.css` |
| Structure of the pages | `scripts/pages.py` |
| The cell, the hexagons, the compression | `js/cell.js`, `js/lattice.js`, `js/blocks.js` |

The three figures are independent. Without them the pages keep all their
content.
