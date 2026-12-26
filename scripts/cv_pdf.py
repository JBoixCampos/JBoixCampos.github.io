"""Print the one-page CV of cv.html to a PDF file with headless Chrome.

Run it after build.py, from the repository root:

    python3 scripts/cv_pdf.py

The PDF ends with a comment that holds a fingerprint of what it was made
from, so it is only written again when the CV or its style change.
"""

import functools
import hashlib
import http.server
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading

import pages

ROOT = pathlib.Path(__file__).resolve().parent.parent
BROWSERS = ('google-chrome', 'google-chrome-stable', 'chromium', 'chrome')
TITLE = 'Javier Boix Campos CV'


def printable(page):
    """Return cv.html without scripts and with the title of the PDF."""
    page = re.sub(r'<script.*?</script>', '', page, flags=re.DOTALL)
    return re.sub(r'<title>.*?</title>', f'<title>{TITLE}</title>', page)


def fingerprint(page):
    """Return a comment that changes when the printed sheet does."""
    style = re.search(r'<style>.*?</style>', page, re.DOTALL)[0]
    sheet = page[page.index('<div class="sheet">'):page.index('</main>')]
    digest = hashlib.sha256((style + sheet).encode()).hexdigest()
    return f'% source {digest}\n'.encode()


class Handler(http.server.SimpleHTTPRequestHandler):
    """Serve the site, with the printable CV as its front page."""

    page = b''

    def do_GET(self):
        if self.path != '/':
            super().do_GET()
            return
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(self.page)))
        self.end_headers()
        self.wfile.write(self.page)

    def log_message(self, *args):
        """Keep quiet."""


def print_page(page):
    """Return the PDF that the browser makes of a page."""
    browser = next(filter(None, map(shutil.which, BROWSERS)), None)
    if not browser:
        sys.exit('No Chrome or Chromium found to print the CV.')
    Handler.page = page.encode()
    serve = functools.partial(Handler, directory=str(ROOT))
    with (
        http.server.ThreadingHTTPServer(('127.0.0.1', 0), serve) as server,
        tempfile.TemporaryDirectory() as folder,
    ):
        threading.Thread(target=server.serve_forever, daemon=True).start()
        target = pathlib.Path(folder) / 'cv.pdf'
        subprocess.run([
            browser, '--headless', '--no-sandbox', '--disable-gpu',
            f'--user-data-dir={folder}/profile', '--no-pdf-header-footer',
            f'--print-to-pdf={target}',
            f'http://127.0.0.1:{server.server_port}/',
        ], check=True, timeout=90, stderr=subprocess.DEVNULL)
        server.shutdown()
        return target.read_bytes()


def main():
    page = printable((ROOT / 'cv.html').read_text(encoding='utf-8'))
    mark = fingerprint(page)
    path = ROOT / pages.CV_PDF.lstrip('/')
    if path.exists() and path.read_bytes().endswith(mark):
        return
    pdf = print_page(page)
    count = len(re.findall(rb'/Type\s*/Page\b', pdf))
    if count != 1:
        sys.exit(f'The CV takes {count} pages instead of one.')
    path.write_bytes(pdf.rstrip(b'\n') + b'\n' + mark)
    print(f'Wrote {path.name}')


if __name__ == '__main__':
    main()
