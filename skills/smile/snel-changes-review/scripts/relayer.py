#!/usr/bin/env python3
"""Put the current review layer (assets/review.css + assets/review.js) on a review page that is already built.

Usage:
  relayer.py <review dir>/index.html

For a change to the review layer on a page that is already published: `snel pull <name>` the newest version, run
this on its index.html, preview, publish. It swaps the page's review CSS and its "Team review" script for the
current assets, and keeps what is the page's own: its REVIEWERS list and the script's first comment
line. Everything else in the page (the changes, their demos, the content CSS) is left as it is, so another
session's content edits survive. Edits the file in place; keep a copy first if you want one.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')


def fail(msg):
    sys.exit(f'relayer.py: {msg}')


def main():
    if len(sys.argv) != 2:
        fail('usage: relayer.py <review dir>/index.html')
    page = sys.argv[1]
    h = open(page, encoding='utf-8').read()
    css = open(os.path.join(ASSETS, 'review.css'), encoding='utf-8').read().strip()
    js = open(os.path.join(ASSETS, 'review.js'), encoding='utf-8').read().strip()

    # The review CSS sits inside the page's <style>, appended by build.py. Its first and last lines rarely change,
    # so they mark where the page's copy starts and ends.
    first, last = css.splitlines()[0], css.splitlines()[-1]
    if h.count(first) != 1 or h.count(last) != 1:
        fail('could not find the review CSS in the page by its first and last lines: replace it by hand')
    i = h.index(first)
    j = h.index(last, i) + len(last)
    if '</style>' in h[i:j] or '<script' in h[i:j]:
        fail('the review CSS found runs past its <style>: replace it by hand')
    h = h[:i] + css + h[j:]

    marker = '<script>\n/* ---------- Team review'
    if h.count(marker) != 1:
        fail('the page has no single "Team review" script: is it a review page?')
    i = h.index(marker)
    j = h.index('</script>', i) + len('</script>')
    old = h[i:j]
    revs = re.search(r'const REVIEWERS = \[\n(.*?)\n  \]\.map', old, re.S)
    if not revs:
        fail('could not read REVIEWERS from the page')
    js = js.replace('    /*__REVIEWERS__*/', revs.group(1), 1)
    js = old.split('\n', 2)[0] + '\n' + old.split('\n', 2)[1] + '\n' + js.split('\n', 2)[2]
    h = h[:i] + js + h[j:]
    open(page, 'w', encoding='utf-8').write(h)
    print(page)


if __name__ == '__main__':
    main()
