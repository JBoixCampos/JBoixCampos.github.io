# jboixcampos.github.io

A static site. The pages are written by a small Python script, so what visitors
download is finished HTML.

| To change | Edit |
| --- | --- |
| Text, projects, papers, CV | `data/*.json` |
| A project's picture | `art/<name>.svg`, named by `"art"` in `data/projects.json` |
| Look | `style.css` |
| Page structure | `scripts/pages.py` |
| Interactive figures | `js/` |

Do not edit the `.html` files, the PDF, `llms.txt` or `sitemap.xml`: they are generated.
On `main`, a GitHub Action rebuilds them. To see a change locally (Python 3.12):

    python3 scripts/build.py
    python3 scripts/cv_pdf.py      # only if the CV changed; needs Chrome
    python3 -m http.server
