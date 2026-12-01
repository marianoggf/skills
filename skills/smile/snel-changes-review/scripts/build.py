#!/usr/bin/env python3
"""Turn a changes page (the first half of the snel-changes-review skill) into a team review page.

Usage:
  build.py --in <changes>/index.html --out <dir> \
           --reviewer "email|Full Name" [--reviewer ...] [--title "Placement Changes Review"] \

Writes <dir>/index.html. Leaves the input untouched.
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')
SNEL_LIBS = (
    # snel.js sets window.snel and fires snel:ready; review.js waits for it.
    '<script type="module" src="/__snel__/snel.js"></script>\n'
    '<script src="https://nav.snel.smilehq.co/v1/nav.js"></script>\n'
    '<script src="https://comments.snel.smilehq.co/v1/comments.js"></script>\n'
)


def fail(msg):
    sys.exit(f'build.py: {msg}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--in', dest='src', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--reviewer', action='append', required=True, help='"email|Full Name"')
    ap.add_argument('--title', help='the <title>, 2 to 4 words; defaults to the h1 before its colon + "Review"')
    a = ap.parse_args()

    h = open(a.src, encoding='utf-8').read()

    # The hooks the review layer relies on (see section 6 of the snel-changes-review skill).
    for needle, what in [
        ('<div class="wrap">', 'a .wrap container'),
        ('<header class="card"', 'a <header class="card"> with the h1'),
        ('class="card entry" data-entry="', 'cards as <section class="card entry" data-entry="…">'),
        ('entry-toggle', 'the collapse script that builds .entry-toggle and .entry-body'),
        ('function toast(', 'the global toast() helper'),
        ('<meta charset="utf-8">', 'a <meta charset="utf-8">'),
    ]:
        if needle not in h:
            fail(f'the changes page has no {what}')
    if 'Team review ----------' in h:
        fail('the input is already a review page')

    reviewers = []
    for r in a.reviewer:
        email, _, name = r.partition('|')
        if '@' not in email or not name.strip():
            fail(f'bad --reviewer {r!r}; use "email|Full Name"')
        reviewers.append({'email': email.strip(), 'name': name.strip()})

    # A stray "/div>" (a closing tag missing its "<") breaks the layout of everything after it.
    h = re.sub(r'(?m)^/div>$', '</div>', h)

    title = a.title
    if not title:
        m = re.search(r'<h1>(.*?)</h1>', h, re.S)
        base = re.sub('<[^>]+>', '', m.group(1)).split(':')[0].strip() if m else 'Changes'
        title = f'{base} Review'
    h = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', h, count=1, flags=re.S)

    h = h.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + SNEL_LIBS, 1)

    # Reviewers asked for less: no area pills on the titles, no "In <repo> #<n>" lines.
    h = re.sub(r'(<h3>)<span class="tag[^"]*">[^<]*</span>', r'\1', h)
    h = re.sub(r'\n\s*<p class="pr">.*?</p>', '', h)

    css = open(os.path.join(ASSETS, 'review.css'), encoding='utf-8').read()
    js = open(os.path.join(ASSETS, 'review.js'), encoding='utf-8').read()
    js = js.replace('/*__REVIEWERS__*/', ',\n    '.join(json.dumps(r, ensure_ascii=False) for r in reviewers) + ',', 1)

    i = h.rindex('</style>')
    h = h[:i] + css + h[i:]
    i = h.rindex('</body>')
    h = h[:i] + js + h[i:]

    os.makedirs(a.out, exist_ok=True)
    out = os.path.join(a.out, 'index.html')
    open(out, 'w', encoding='utf-8').write(h)
    print(out)


if __name__ == '__main__':
    main()
