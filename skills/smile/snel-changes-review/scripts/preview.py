#!/usr/bin/env python3
"""Serve a review page locally with a stand-in for window.snel, so voting can be tried before publishing.

Usage:
  preview.py <review dir> [--port 8790] [--seed]

Copies <review dir>/index.html into <review dir>-preview/ with the stand-in, serves that folder on
127.0.0.1, and prints the URL. Open it with ?as=<reviewer email> to vote as that person. Votes are kept
in the browser's localStorage under "mock-snel:<email>", so a reload keeps them; nobody else sees them.
--seed gives the other reviewers a few made-up votes and comments. The stand-in's AI summary answers a
placeholder. The real page (on snel) never contains any of this.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

MOCK = r"""<script>
(() => {
  const reviewers = __REVIEWERS__;
  const people = Object.fromEntries(reviewers.map((r) => [r.email, r.name]));
  const as = new URLSearchParams(location.search).get('as') || reviewers[0].email;
  const t = new Date(Date.now() - 3600e3).toISOString();
  const keys = __KEYS__;
  const FIRST = [
    { v: 'y', at: t, comment: 'Looks right to me. Could the rewards row be a touch lighter, so it doesn’t pull the eye away from the cart total? Everything else reads well.' },
    { v: 'n', at: t, comment: 'Too flat for me: merchants won’t recognise it as their own cart. I’d keep the words and the prices, and only drop the Check out button so it stops looking clickable.\n\nHappy to pair on a version with a lighter grey if that helps.' },
    { v: 'y', at: t, comment: 'Nice.' },
    { v: 'n', at: t, comment: 'Agree with Candido. On a phone the sketch is so small that the rewards row is the only thing you can make out, and without words it isn’t clear that it’s a cart at all. Maybe a short caption under it, like “Your cart drawer”, would be enough to fix that without bringing back the busy version.' },
  ];
  const docs = __SEED__ ? reviewers.filter((r) => r.email !== as).map((r, i) => ({
    id: 'seed' + i, createdBy: r.email, updatedAt: t, name: r.name,
    // One shared plan already written, so the comment modal shows how someone else's plan looks.
    plans: i === 1 && keys[1] ? { [keys[1]]: { text: '- Keep the dialog, but only for the last placed spot.\n- Rows with a spot elsewhere remove at once, with an Undo toast.', at: t } } : {},
    // Every seeded reviewer comments on the first change, at different lengths, so the comment modal shows several.
    verdicts: Object.fromEntries(keys.slice(0, 2 + i).map((k, j) => [k, j === 0
      ? FIRST[i % FIRST.length]
      : (i + j) % 3 === 1 ? { v: 'n', comment: 'A made-up comment from the preview.', at: t } : { v: 'y', at: t }]).concat(
      // Everyone accepts the last change, so the Votes table shows a unanimous row. Everyone accepts the one before
      // it too, but one with a comment, so that row stays white.
      [[keys.at(-1), { v: 'y', at: t }],
        [keys.at(-2), i === 0 ? { v: 'y', at: t, comment: 'Good call. Could we add “for now” so it doesn’t read as a promise?' } : { v: 'y', at: t }]])),
  })) : [];
  // ?voted: the reviewer you open as has already voted on every change, so you see what a reviewer sees after voting.
  if (__SEED__ && new URLSearchParams(location.search).has('voted') && reviewers.some((r) => r.email === as)) {
    docs.push({ id: 'seed-me', createdBy: as, updatedAt: t, name: people[as], verdicts: Object.fromEntries(keys.map((k) => [k, { v: 'y', at: t }])) });
  }
  let n = 0;
  const K = 'mock-snel:' + as;
  const save = (d) => { try { localStorage.setItem(K, JSON.stringify(d)); } catch {} return d; };
  window.snel = {
    identity: { me: () => ({ email: as, name: people[as] || as }), profile: async () => ({ email: as, name: people[as] || as }), signIn() {} },
    db: { collection: () => ({
      subscribe(h) {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(K)); } catch {}
        setTimeout(() => h.onSnapshot([...docs, ...(saved ? [saved] : [])].map((d) => ({ ...d }))), 50);
        return () => {};
      },
      async create(data) { return save({ id: 'm' + ++n, createdBy: as, updatedAt: new Date().toISOString(), ...data }); },
      async update(id, data) { return save({ id, createdBy: as, updatedAt: new Date().toISOString(), ...data }); },
    }) },
    // plan-live: a made-up teammate's cursor wanders through the first change's plan box, so the live cursors show.
    ws: { volatile: true, channel: (name) => ({
      presence: { subscribe(h) { setTimeout(() => h([], {}), 80); return () => {}; }, async join() {}, async update() {} },
      subscribe(ev, h) {
        if (name !== 'plan-live' || typeof h !== 'function') return () => {};
        const other = reviewers.find((r) => r.email !== as);
        let at = 0;
        const t = setInterval(() => { at = (at + 7) % 160; h({ key: keys[0], on: true, start: at, end: at }, { from: other.email, name: other.name, volatile: true }); }, 700);
        return () => clearInterval(t);
      },
      async publish() { return { eventId: null }; },
    }) },
    ai: { chat: async (_prompt, o = {}) => {
      await new Promise((r) => setTimeout(r, 900));
      // The comment modal's "How to tackle this" asks about one comment; the Votes table sums up the rejects.
      return /coding agent/.test(o.system || '')
        ? { text: 'Update the cart sketch at the top of the redeem points at cart page. It is now a flat grey illustration with no words or prices.\n\n- Add a one-line caption under it, "Your cart drawer", so merchants recognise it (Mariano, Candido).\n- Make the rewards row a step lighter so it stops pulling focus from the cart total (Christian).\n- Candido wants the words and prices back; Mariano prefers a caption. Ask the author before bringing prices back.\n\nDone when the sketch reads as a cart at phone width and the rewards row is no darker than the totals.' }
        : { text: '- The preview has no AI; on snel this lists what each reject asks for.' };
    }, transcribe: async () => { await new Promise((r) => setTimeout(r, 800)); return { text: 'Dictated in the preview: on snel this is what you said.' }; } },
  };
})();
</script>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--port', type=int, default=8790)
    ap.add_argument('--seed', action='store_true')
    a = ap.parse_args()

    src = os.path.join(a.dir.rstrip('/'), 'index.html')
    h = open(src, encoding='utf-8').read()
    m = re.search(r'const REVIEWERS = \[(.*?)\]\.map', h, re.S)
    if not m:
        sys.exit('preview.py: not a review page (no REVIEWERS list)')
    # The page writes the list as JavaScript ({ email: '…', name: '…' }), not JSON.
    reviewers = [{'email': e, 'name': n} for e, n in re.findall(r"email:\s*['\"]([^'\"]+)['\"],\s*name:\s*['\"]([^'\"]+)['\"]", m.group(1))]
    keys = re.findall(r'class="card entry" data-entry="([^"]+)"', h)
    mock = (MOCK.replace('__REVIEWERS__', json.dumps(reviewers, ensure_ascii=False))
                .replace('__KEYS__', json.dumps(keys))
                .replace('__SEED__', 'true' if a.seed else 'false'))
    # The snel nav and comments scripts can't sign in on localhost; leave them out of the preview.
    h = re.sub(r'<script src="https://(nav|comments)\.snel\.smilehq\.co/[^"]+"></script>\n', '', h)
    h = h.replace('<script type="module" src="/__snel__/snel.js"></script>\n', '')
    h = h.replace('<head>\n', '<head>\n' + mock, 1)

    out = a.dir.rstrip('/') + '-preview'
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(h)
    for f in os.listdir(a.dir):
        if f.lower().endswith(('.mp4', '.webm', '.jpg', '.png')):
            shutil.copyfile(os.path.join(a.dir, f), os.path.join(out, f))

    subprocess.run(['pkill', '-f', f'http.server {a.port}'], check=False)
    subprocess.Popen([sys.executable, '-m', 'http.server', str(a.port), '--bind', '127.0.0.1'], cwd=out,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    print(f'http://127.0.0.1:{a.port}/?as={reviewers[0]["email"]}')


if __name__ == '__main__':
    main()
