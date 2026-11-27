#!/usr/bin/env python3
"""Put the html-alternatives picker on a copy of a real page.

Usage:
  inject.py --in <real page>.html --out <dir>/index.html --options options.json --css options.css \
            [--stub stub.js] [--strip <substring>]... [--hash '#/votes'] [--key <name>] [--title "Header Options"] \
            [--light]

--options  a JSON list of {"name", "desc"}; the first is the current design ("Now") and gets no CSS.
--css      the options' CSS, each rule scoped under body.alt-<n> (n = its index in --options).
--stub     a script that runs first, before the page's own (a stand-in for its backend with real data).
--strip    drops every <script src=...> whose src contains this text (the real backend, analytics, overlays).
--hash     the view to open on when the page has hash routes.
--light    forces light mode: sets data-theme="light" on <html> and color-scheme: light.
The input is never changed. Relative assets (images, video) are not copied: symlink them next to --out.
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--in', dest='src', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--options', required=True)
    ap.add_argument('--css', required=True)
    ap.add_argument('--stub')
    ap.add_argument('--strip', action='append', default=[])
    ap.add_argument('--hash')
    ap.add_argument('--key')
    ap.add_argument('--title')
    ap.add_argument('--light', action='store_true')
    a = ap.parse_args()

    h = open(a.src, encoding='utf-8').read()
    options = json.load(open(a.options, encoding='utf-8'))
    if len(options) < 2:
        sys.exit('inject.py: give the current design first, then at least one option')

    for s in a.strip:
        h, n = re.subn(r'[ \t]*<script\b[^>]*\bsrc="[^"]*' + re.escape(s) + r'[^"]*"[^>]*>\s*</script>\n?', '', h)
        if not n:
            sys.exit(f'inject.py: no <script src> contains {s!r}')

    first = ''
    if a.light:
        first += ('<script>document.documentElement.dataset.theme="light";</script>\n'
                  '<style>:root{color-scheme:light}</style>\n')
    if a.stub:
        first += '<script>\n' + open(a.stub, encoding='utf-8').read() + '\n</script>\n'
    m = re.search(r'<meta charset="[^"]*">\n?', h, re.I)
    if first:
        if not m:
            sys.exit('inject.py: the page has no <meta charset>, so there is nowhere to put the stub first')
        h = h[:m.end()] + first + h[m.end():]

    if a.title:
        h = re.sub(r'<title>.*?</title>', f'<title>{a.title}</title>', h, count=1, flags=re.S)

    css = open(os.path.join(ASSETS, 'picker.css'), encoding='utf-8').read() + '\n' + open(a.css, encoding='utf-8').read()
    i = h.lower().rindex('</head>')
    h = h[:i] + '<style>\n' + css + '\n</style>\n' + h[i:]

    cfg = {'key': a.key or os.path.basename(os.path.dirname(os.path.abspath(a.out))), 'options': options}
    if a.hash:
        cfg['hash'] = a.hash
    js = ('<script>\nwindow.ALTERNATIVES = Object.assign(' + json.dumps(cfg, ensure_ascii=False) + ', window.ALTERNATIVES || {});\n'
          + open(os.path.join(ASSETS, 'picker.js'), encoding='utf-8').read() + '\n</script>\n')
    i = h.lower().rindex('</body>')
    h = h[:i] + js + h[i:]

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    open(a.out, 'w', encoding='utf-8').write(h)
    print(a.out)


if __name__ == '__main__':
    main()
