<script>
/* ---------- Team review: the reviewers accept or reject each change ---------- */
(() => {
  const REVIEWERS = [
    /*__REVIEWERS__*/
  ].map((r) => ({ ...r, avatarUrl: `/__snel__/identity/users/${r.email}/avatar` }));
  const TEAM = REVIEWERS.length;
  const STAMPS = { y: ['Approved'], n: ['This is shit', 'Rethink', 'Back to you', 'Nope'] };
  // Once every reviewer accepted a change (and you can see their votes), its stamp says so. Each ends with an emoji.
  const ALL_STAMPS = ['Approved by everyone 🎉', 'Everyone’s in 🙌', 'Unanimous yes ✅', 'Approved by all 🥳', 'The whole team says yes 💚'];
  const ICON = {
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    trash: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10h7.4l.8-10M8.5 9v4.5M11.5 9v4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    more: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4.5" r="1.6" fill="currentColor"/><circle cx="10" cy="10" r="1.6" fill="currentColor"/><circle cx="10" cy="15.5" r="1.6" fill="currentColor"/></svg>',
    down: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-7.5L7 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 10h8M8 13h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    mic: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7.5" y="2.5" width="5" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    stop: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5.5" y="5.5" width="9" height="9" rx="2" fill="currentColor"/></svg>',
    note: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    yes: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10.5 3.2 3L15 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    no: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    list: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5.5h9M7 10h9M7 14.5h9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="3.8" cy="5.5" r="1.1" fill="currentColor"/><circle cx="3.8" cy="10" r="1.1" fill="currentColor"/><circle cx="3.8" cy="14.5" r="1.1" fill="currentColor"/></svg>',
    onward: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 6l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5.5 4.5 4.5L8 14.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    eye: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    home: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 9 10 3.5 16.5 9M5.5 7.5V16h3.5v-4h2v4h3.5V7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5.5 7.5 10l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    spark: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5 11.6 8.4 17.5 10l-5.9 1.6L10 17.5l-1.6-5.9L2.5 10l5.9-1.6z" fill="currentColor"/></svg>',
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  const stampWord = (key, v) => STAMPS[v][hash(key) % STAMPS[v].length];
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  const first = (p) => String(p.name || p.email).split(/\s+/)[0];
  const tint = (email) => ['#8051d6', '#2a7f62', '#c0532b', '#2c6ecb', '#a33d7a', '#7a6a12'][hash(email) % 6];
  const avatar = (p, cls = '') => `<span class="av ${cls}" style="background:${tint(p.email)}" aria-hidden="true">${esc(initials(p.name))}${p.avatarUrl && window.snel ? `<img src="${esc(p.avatarUrl)}" alt="" onerror="this.remove()">` : ''}</span>`;
  const names = (list) => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const entries = [...document.querySelectorAll('section.entry[data-entry]')].map((card, i) => {
    const label = card.querySelector('.entry-toggle .label');
    const clone = label.cloneNode(true);
    clone.querySelectorAll('.tag').forEach((t) => t.remove());
    return { key: card.dataset.entry, card, n: i + 1, title: clone.textContent.trim(), toggle: card.querySelector('.entry-toggle'), body: card.querySelector('.entry-body') };
  });
  const TOTAL = entries.length;
  // The change's title and text get their own card; Before/After and the demo stay in the entry body, a card of its own.
  entries.forEach((e) => {
    const text = document.createElement('div');
    text.className = 'rv-text';
    text.append(e.toggle.closest('h3'));
    while (e.body.firstElementChild?.matches('.why, p:not(.try)')) text.append(e.body.firstElementChild);
    e.card.prepend(text);
  });
  // Each description's Before part and Now part (up to the grey note) get a box of their own, so the "Before and Now"
  // setting can lay them out as a split panel or a timeline. A description without both labels is left as it is.
  document.querySelectorAll('.why').forEach((why) => {
    const was = [...why.children].find((el) => el.querySelector(':scope > .was'));
    const now = [...why.children].find((el) => el.querySelector(':scope > .now'));
    if (!was || !now || was.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_PRECEDING) return;
    const pair = document.createElement('div'); pair.className = 'bn-pair';
    const a = document.createElement('div'); a.className = 'bn bn-was';
    const b = document.createElement('div'); b.className = 'bn bn-now';
    why.insertBefore(pair, was); pair.append(a, b);
    for (let el = was; el && el !== now;) { const n = el.nextElementSibling; a.append(el); el = n; }
    for (let el = now; el && !el.matches('.note');) { const n = el.nextElementSibling; b.append(el); el = n; }
  });

  const S = { me: null, docs: new Map(), myId: null, mine: {}, plans: {}, touched: false, ready: false, unanimous: new Set(), doneAll: false, present: [] };
  const isReviewer = () => !!S.me && REVIEWERS.some((r) => r.email === S.me.email);

  /* ---------- Data: one document per reviewer in snel.db "reviews" ---------- */
  let col = null;
  // createdBy is stamped by snel, so a document only ever speaks for the person who made it.
  function adoptMine() {
    if (!S.me) return;
    const docs = [...S.docs.values()].filter((d) => d.createdBy === S.me.email).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    if (!docs[0]) return;
    S.myId ??= docs[0].id;
    if (S.touched) return;
    if (isReviewer()) S.mine = structuredClone(docs[0].verdicts || {});
    S.plans = structuredClone(docs[0].plans || {});
  }
  function reviewers() {
    return REVIEWERS.map((r) => {
      if (S.me && r.email === S.me.email) return { ...r, verdicts: S.mine, isMe: true };
      const doc = [...S.docs.values()].filter((d) => d.createdBy === r.email).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      return { ...r, verdicts: doc?.verdicts || {} };
    });
  }
  const vOf = (r, key) => r.verdicts[key]?.v || null;
  const doneOf = (r) => entries.filter((e) => vOf(r, e.key)).length;

  let chain = Promise.resolve();
  function commit(statusEl) {
    S.touched = true;
    if (statusEl) statusEl.textContent = 'Saving…';
    const data = { name: S.me.name, verdicts: structuredClone(S.mine), plans: structuredClone(S.plans) };
    chain = chain.then(async () => {
      const d = S.myId ? await col.update(S.myId, data) : await col.create(data);
      S.myId = d.id;
      S.docs.set(d.id, d);
      if (statusEl) statusEl.textContent = 'Saved';
    }).catch((e) => { console.warn(e); toast('Couldn’t save that. Try again.'); if (statusEl) statusEl.textContent = 'Not saved'; });
  }
  // Dictation: record with MediaRecorder, then snel.ai.transcribe turns the clip into text in the box.
  function wireMic(mic, ta, status, { can, added }) {
    const setMic = (state) => {
      mic.dataset.state = state;
      mic.disabled = state === 'busy';
      mic.innerHTML = state === 'rec' ? ICON.stop : state === 'busy' ? '<span class="vc-spin"></span>' : ICON.mic;
      mic.setAttribute('aria-label', state === 'rec' ? 'Stop and turn into text' : 'Dictate');
      mic.title = state === 'rec' ? 'Stop' : 'Dictate';
    };
    let rec = null;
    mic.addEventListener('click', async () => {
      if (!can() || mic.dataset.state === 'busy') return;
      if (rec) return rec.recorder.stop();
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { status.textContent = 'This browser can’t record. Type it instead.'; return; }
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { status.textContent = 'No access to the microphone. Allow it in the browser to dictate.'; return; }
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      const t0 = Date.now();
      const show = () => {
        const s = Math.floor((Date.now() - t0) / 1000);
        status.innerHTML = `<span class="vc-dot"></span><span class="vc-time">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</span>Listening… click the mic again to stop`;
      };
      const mine = { recorder, tick: setInterval(show, 500), cap: setTimeout(() => recorder.state === 'recording' && recorder.stop(), 290000) };
      rec = mine;
      S.stopDictation = () => recorder.state === 'recording' && recorder.stop();
      recorder.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
      recorder.onstop = async () => {
        clearInterval(mine.tick);
        clearTimeout(mine.cap);
        stream.getTracks().forEach((t) => t.stop());
        rec = null;
        S.stopDictation = null;
        setMic('busy');
        status.innerHTML = '<span class="vc-spin"></span>Turning it into text…';
        try {
          const { text } = await window.snel.ai.transcribe(new Blob(chunks, { type: recorder.mimeType }));
          const said = String(text || '').trim();
          if (said) {
            ta.value = ta.value.trim() ? `${ta.value.trim()} ${said}` : said;
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            status.textContent = added;
          } else {
            status.textContent = 'Didn’t catch anything. Try again?';
          }
        } catch (err) {
          console.warn(err);
          status.textContent = 'Couldn’t turn that into text. Try again, or type it.';
        }
        setMic('idle');
      };
      recorder.start();
      setMic('rec');
      show();
    });
  }

  function vote(e, v) {
    if (!isReviewer()) return;
    // 'yc' is "Accept with a comment": an accept that keeps a comment and stays on the change.
    const withNote = v === 'yc';
    const next = withNote ? 'y' : v;
    const cur = S.mine[e.key] || {};
    // After "Change vote", any choice but Accept with a comment moves on to the next change (asked for), even one that
    // leaves the vote as it was; the last change goes to the Votes view. Accept with a comment stays, to write it.
    const moveOn = e.changing && !withNote && current() === e;
    e.changing = false;
    e.advancing = false;
    e.noteOpen = withNote;
    clearTimeout(S.advanceTimer);
    entries.forEach((x) => { x.advancing = false; });
    // While it waits to move on, the vote buttons stay up with the choice pressed (e.advancing): the "✓ Accepted ·
    // Change vote" row would only flash for those 450 ms before the next change slides in.
    const advance = (to) => {
      e.advancing = true;
      S.advanceTimer = setTimeout(() => {
        e.advancing = false;
        if (current() === e && S.mine[e.key]?.v) go(...to);
        else render();
      }, 450);
    };
    const onward = () => advance(entries[e.n] ? [entries[e.n].key, { toCard: true }] : ['votes']);
    // The same verdict again keeps the vote, and its comment, as they are.
    if (cur.v === next && (next === 'n' || !!cur.comment === withNote)) {
      if (moveOn) onward();
      return render();
    }
    const at = new Date().toISOString();
    const wasDone = entries.every((x) => S.mine[x.key]?.v);
    // A comment belongs to the verdict it was written for: switching verdicts drops it.
    S.mine[e.key] = withNote && cur.v === 'y' ? { ...cur, v: next, at } : { v: next, at };
    const finished = !wasDone && entries.every((x) => S.mine[x.key]?.v);
    if (next === 'y') toast(`${stampWord(e.key, 'y')}! ✓`);
    commit();
    // The vote that finishes the review takes you to the votes, where everyone's calls are now open to you. A first
    // reject or an accept with a comment stays put instead, so you can write it; the pager's Next goes on from there.
    if (moveOn) onward();
    else if (finished && next === 'y' && !withNote && current() === e) advance(['votes']);
    else if (next === 'y' && !withNote && entries[e.n] && current() === e) advance([entries[e.n].key, { toCard: true }]);
    render({ landed: next ? e.key : null });
    if (!moveOn && (next === 'n' || withNote)) e.vote.querySelector('.vote-comment textarea')?.focus();
  }

  // "Change vote" sits by the vote buttons, so it just reopens them, with focus on your current vote.
  function changeVote(e) {
    if (!isReviewer()) return;
    e.changing = true;
    render();
    pressedBtn(e)?.focus({ preventScroll: true });
  }
  // The pressed vote button, or ✓ when the vote is an accept with a comment: that button hides behind ✓ until hovered.
  function pressedBtn(e) {
    const b = e.vote.querySelector('.vbtn[aria-pressed="true"]');
    return b?.dataset.v === 'yc' && matchMedia('(hover: hover)').matches ? e.vote.querySelector('.vbtn.accept') : b;
  }

  /* ---------- Presence: who is looking at which change, and who is typing ---------- */
  let here = null;
  let live = null;
  let typingTimer;
  const myState = { entry: null, typing: false };
  function announce(patch) {
    if (!here) return;
    const next = { ...myState, ...patch };
    if (next.entry === myState.entry && next.typing === myState.typing) return;
    Object.assign(myState, next);
    here.presence.update(myState).catch(() => {});
  }
  const openKey = () => current()?.key || null;
  const presentOn = (key) => S.present.filter((m) => m.state?.entry === key);

  /* ---------- Board ---------- */
  const board = document.createElement('section');
  board.className = 'card rv-board';
  board.setAttribute('aria-labelledby', 'rv-h');
  board.innerHTML = `
    <div class="rv-top"><h2 id="rv-h">Your call on each change</h2><div class="rv-me" id="rv-me"></div></div>
    <div class="rv-progress" id="rv-progress"></div>
    <div class="rv-grid" id="rv-grid"></div>
    <div class="rv-ai" id="rv-ai" hidden>
      <div class="rv-ai-head"><strong>${ICON.spark}What to change</strong><button type="button" class="btn secondary" id="rv-ai-go">Sum up the rejects</button></div>
      <div class="rv-ai-out" id="rv-ai-out" aria-live="polite"></div>
    </div>`;
  document.querySelector('.wrap > header').after(board);
  // A row is one target: it opens the change's comments, or the change itself for a reviewer who hasn't voted on it
  // yet. A comment circle in it opens the same modal with that comment first.
  board.addEventListener('click', (ev) => {
    if (ev.target.closest('#rv-ai-go')) return summarize();
    const row = ev.target.closest('[data-goto]');
    if (!row) return;
    const key = row.dataset.goto;
    if (isReviewer() && !S.mine[key]?.v) return go(key);
    openNote(key, ev.target.closest('.cell[data-note]')?.dataset.note.split('|')[0]);
  });

  function renderMe() {
    const box = document.getElementById('rv-me');
    if (!window.snel) {
      box.innerHTML = '';
    } else if (!S.me) {
      box.innerHTML = '<span>Signing you in…</span>';
    } else if (isReviewer()) {
      box.innerHTML = '';
    } else {
      box.innerHTML = `${avatar(S.me, 'lg')}<span>Watching as <strong>${esc(first(S.me))}</strong></span>`;
    }
  }

  function renderBoard(list) {
    const mine = isReviewer();
    const votes = list.reduce((sum, r) => sum + doneOf(r), 0);
    const src = mine ? [list.find((r) => r.isMe)] : list;
    const y = src.reduce((s, r) => s + entries.filter((e) => vOf(r, e.key) === 'y').length, 0);
    const n = src.reduce((s, r) => s + entries.filter((e) => vOf(r, e.key) === 'n').length, 0);
    const of = mine ? TOTAL : TOTAL * TEAM;
    const lead = mine
      ? `<strong>${y + n} of ${TOTAL}</strong> decided${y + n === TOTAL ? ' 🎉' : ''}`
      : `<strong>${votes} of ${of}</strong> votes in`;
    // The team's count is the header's ring: no "team: 47 of 56 votes in" here (removed on request).
    // With every vote in and every one an accept, "14 accepted · 0 rejected" says nothing the bar doesn't.
    const tail = y === of ? '' : `${y} accepted · ${n} rejected`;
    document.getElementById('rv-progress').innerHTML = `
      <div class="bar-track" role="img" aria-label="${y} accepted and ${n} rejected of ${of}"><i class="y" style="width:${(y / of) * 100}%"></i><i class="n" style="width:${(n / of) * 100}%"></i></div>
      <div class="lbl"><span>${lead}</span><span>${tail}</span></div>`;

    const head = list.map((r) => {
      const d = doneOf(r);
      return `<span class="who-col${d === TOTAL ? ' done' : ''}" data-tip="${esc(r.name)}${r.isMe ? ' (you)' : ''}">${avatar(r)}</span>`;
    }).join('');
    // A reviewer sees the others' votes only after voting on every change, so theirs isn't swayed.
    const masked = blind();
    const rows = entries.map((e) => {
      const cells = list.map((r) => {
        if (masked && !r.isMe) return `<span class="cell q" data-tip="${esc(`Vote on all ${TOTAL} changes to see ${first(r)}’s vote`)}"><span>?</span></span>`;
        const x = r.verdicts[e.key] || {};
        const cls = x.v === 'y' ? 'y' : x.v === 'n' ? 'n' : 'p';
        const said = !!x.v && x.comment;
        const word = x.v === 'y' ? 'accepted' : x.v === 'n' ? 'rejected' : 'not yet';
        const hover = said ? `data-tip="${esc(`${first(r)}: “${x.comment}” · click to read`)}" data-note="${esc(r.email)}|${e.key}"` : `title="${esc(`${first(r)}: ${word}`)}"`;
        return `<span class="cell ${cls}${said ? ' c' : ''}" ${hover}><span>${cls === 'y' ? '✓' : cls === 'n' ? '✕' : ''}</span></span>`;
      }).join('');
      const a = list.filter((r) => vOf(r, e.key) === 'y').length;
      // Every reviewer accepted: the whole row turns green. When someone accepted with a comment, a small white
      // "1 comment" pill follows the title, so the tweaks to read stand out (picked from 10 proposals; it replaced a
      // pulse between green and white).
      const allYes = !masked && a === TEAM;
      const said = list.filter((x) => x.verdicts[e.key]?.comment).length;
      const noted = said > 0;
      const rowCls = allYes ? (noted ? ' all-in-noted' : ' all-in') : '';
      const rowLabel = allYes ? ` aria-label="${esc(`${e.n}. ${e.title}: everyone accepted${noted ? ', with comments' : ''}`)}"` : '';
      return `<button type="button" class="gr${rowCls}" data-goto="${e.key}" ${reachable(e) ? '' : 'aria-disabled="true" data-tip="Vote on the earlier changes first"'}${rowLabel}><span class="n">${e.n}</span><span class="t"><span class="tt">${esc(e.title)}</span>${allYes && noted ? `<span class="rv-nc">${said} comment${said === 1 ? '' : 's'}</span>` : ''}</span><span class="cells">${cells}</span></button>`;
    }).join('');
    document.getElementById('rv-grid').innerHTML = `<div class="gr head"><span class="n">#</span><span>Change</span><span class="cells">${head}</span></div>${rows}`;
    document.getElementById('rv-ai').hidden = !window.snel || masked || !list.some((r) => entries.some((e) => vOf(r, e.key) === 'n'));
  }

  /* ---------- Settings: the ⋮ button in the header ---------- */
  // Appearance is per viewer, kept in this browser: System default (no data-theme), Light or Dark.
  const THEME_KEY = 'rv-theme';
  const savedTheme = () => { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch { return 'system'; } };
  const applyTheme = (t) => {
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
  };
  applyTheme(savedTheme());
  // How each change's Before and Now look, also per viewer: four layouts, the split panel by default (picked from the
  // html-alternatives rounds). Each has a small preview card in Settings, drawn by bnPreview.
  const BN_KEY = 'rv-before-now';
  const BN_STYLES = [['split', 'Split panel'], ['split-rg', 'Red & green'], ['timeline', 'Timeline'], ['rail', 'Labelled timeline']];
  const savedBn = () => { let v = null; try { v = localStorage.getItem(BN_KEY); } catch {} return BN_STYLES.some(([k]) => k === v) ? v : 'split'; };
  const applyBn = (v) => { document.documentElement.dataset.bn = v; };
  applyBn(savedBn());
  const bnLines = (n) => '<i></i>'.repeat(n);
  const bnPreview = (v) => v.startsWith('split')
    ? `<span class="bnp bnp-split"><span class="bnp-a">${bnLines(3)}</span><span class="bnp-b">${bnLines(2)}</span><b>→</b></span>`
    : `<span class="bnp bnp-tl"><span class="bnp-a">${bnLines(2)}</span><span class="bnp-b">${bnLines(2)}</span></span>`;
  // Laid out like the custom settings in Herdr: a sidebar of sections on the left (always, even with one), and the open
  // section's options on the right, flat, with no cards: an optional small group heading, then rows split by hairlines.
  // Add a section with an icon to SETTINGS, or a row to a section's groups.
  const SETTINGS_ICON = {
    palette: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.75a7.25 7.25 0 0 0 0 14.5c1.1 0 1.6-.75 1.6-1.5 0-.5-.25-.85-.5-1.15-.25-.3-.45-.6-.45-1.05 0-.85.7-1.45 1.55-1.45h1.45a3.6 3.6 0 0 0 3.6-3.6C17.25 5.4 14.05 2.75 10 2.75Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="6.4" cy="9.4" r="1.05" fill="currentColor"/><circle cx="8.6" cy="6.2" r="1.05" fill="currentColor"/><circle cx="12.4" cy="6.4" r="1.05" fill="currentColor"/></svg>',
  };
  const SETTINGS = [
    { key: 'appearance', name: 'Appearance', icon: SETTINGS_ICON.palette, groups: [
      { rows: [
        { key: 'theme', label: 'Theme', help: 'System default follows your computer’s setting. Saved in this browser only.',
          options: [['system', 'System default'], ['light', 'Light'], ['dark', 'Dark']],
          get: savedTheme,
          set: (v) => { applyTheme(v); try { localStorage.setItem(THEME_KEY, v); } catch {} } },
        { key: 'beforeNow', label: 'Before and Now', help: 'How each change shows what it was and what it is now.', kind: 'cards',
          options: BN_STYLES, preview: bnPreview,
          get: savedBn,
          set: (v) => { applyBn(v); try { localStorage.setItem(BN_KEY, v); } catch {} } },
      ] },
    ] },
  ];
  const settingsAt = { section: SETTINGS[0].key };
  const settingsDialog = document.createElement('dialog');
  settingsDialog.className = 'rv-settings';
  settingsDialog.setAttribute('aria-labelledby', 'rv-settings-h');
  document.body.append(settingsDialog);
  function renderSettings() {
    const section = SETTINGS.find((s) => s.key === settingsAt.section) || SETTINGS[0];
    const rowHtml = (r) => r.kind === 'cards'
      ? `<div class="st-row st-row-cards"><div class="st-row-text"><span class="st-label" id="st-${r.key}">${esc(r.label)}</span>${r.help ? `<span class="st-help">${esc(r.help)}</span>` : ''}</div>
      <div class="st-cards" role="radiogroup" aria-labelledby="st-${r.key}">${r.options.map(([v, l]) => `<button type="button" class="st-card" role="radio" aria-checked="${r.get() === v}" data-row="${r.key}" data-value="${v}" data-bn-preview="${v}">${r.preview(v)}<span class="st-card-name">${esc(l)}${ICON.yes}</span></button>`).join('')}</div></div>`
      : `<div class="st-row"><div class="st-row-text"><span class="st-label" id="st-${r.key}">${esc(r.label)}</span>${r.help ? `<span class="st-help">${esc(r.help)}</span>` : ''}</div>
      <div class="st-seg" role="radiogroup" aria-labelledby="st-${r.key}">${r.options.map(([v, l]) => `<button type="button" role="radio" aria-checked="${r.get() === v}" data-row="${r.key}" data-value="${v}">${esc(l)}</button>`).join('')}</div></div>`;
    settingsDialog.innerHTML = `
      <nav class="st-side" aria-label="Settings sections">
        <h2 id="rv-settings-h">Settings</h2>
        ${SETTINGS.map((s) => `<button type="button" data-section="${s.key}" aria-current="${s === section}">${s.icon || ''}<span>${esc(s.name)}</span></button>`).join('')}
      </nav>
      <div class="st-main">
        <div class="st-top"><h3>${esc(section.name)}</h3><button type="button" class="st-x" data-close aria-label="Close" title="Close (Esc)">${ICON.no}</button></div>
        <div class="st-body">${section.groups.map((g) => `<div class="st-group">${g.title ? `<h4>${esc(g.title)}</h4>` : ''}${g.rows.map(rowHtml).join('')}</div>`).join('')}</div>
      </div>`;
  }
  settingsDialog.addEventListener('click', (ev) => {
    if (ev.target === settingsDialog || ev.target.closest('[data-close]')) return settingsDialog.close();
    const opt = ev.target.closest('[data-row]');
    if (opt) {
      const row = SETTINGS.flatMap((s) => s.groups.flatMap((g) => g.rows)).find((r) => r.key === opt.dataset.row);
      row.set(opt.dataset.value);
      opt.parentElement.querySelectorAll('[role="radio"]').forEach((b) => b.setAttribute('aria-checked', String(b === opt)));
      return;
    }
    const sec = ev.target.closest('[data-section]');
    if (sec) {
      settingsAt.section = sec.dataset.section;
      renderSettings();
      settingsDialog.querySelector(`[data-section="${sec.dataset.section}"]`)?.focus();
    }
  });
  settingsDialog.addEventListener('keydown', (ev) => {
    const side = ev.target.closest('[data-section]');
    if (side && ['ArrowUp', 'ArrowDown'].includes(ev.key)) {
      ev.preventDefault();
      const all = [...settingsDialog.querySelectorAll('[data-section]')];
      all[(all.indexOf(side) + (ev.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].click();
      return;
    }
    const opt = ev.target.closest('[role="radio"]');
    if (!opt || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    ev.preventDefault();
    const all = [...opt.parentElement.children];
    const next = all[(all.indexOf(opt) + (ev.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
    next.click();
    next.focus();
  });
  function openSettings() {
    renderSettings();
    settingsDialog.showModal();
    settingsDialog.querySelector('[aria-checked="true"]')?.focus();
  }

  /* ---------- Clear my votes: a confirmation, since it can't be undone ---------- */
  const clearDialog = document.createElement('dialog');
  clearDialog.className = 'rv-confirm';
  clearDialog.setAttribute('aria-labelledby', 'rv-clear-h');
  document.body.append(clearDialog);
  clearDialog.addEventListener('click', (ev) => {
    if (ev.target === clearDialog || ev.target.closest('[data-close]')) return clearDialog.close();
    if (ev.target.closest('[data-clear]')) clearMyVotes();
  });
  function openClear() {
    if (!isReviewer()) return;
    const n = Object.values(S.mine).filter((x) => x?.v).length;
    const said = Object.values(S.mine).filter((x) => x?.v && x.comment).length;
    clearDialog.innerHTML = `
      <div class="hd"><h2 id="rv-clear-h">Clear your votes?</h2><button type="button" class="x" data-close aria-label="Close">${ICON.no}</button></div>
      <div class="bd">
        <p>This removes your ${n === 1 ? 'vote' : `${n} votes`}${said ? ` and the ${said === 1 ? 'comment' : `${said} comments`} on ${said === 1 ? 'it' : 'them'}` : ''}. The team will see you as not started, and you can review the changes again from change 1.</p>
        <p>Prompts for an agent stay as they are.</p>
        <p class="warn">${ICON.no}You can’t undo this.</p>
      </div>
      <div class="ft"><button type="button" class="btn secondary" data-close>Cancel</button><button type="button" class="btn critical" data-clear>Clear my votes</button></div>`;
    clearDialog.showModal();
    clearDialog.querySelector('.ft [data-close]').focus();
  }
  function clearMyVotes() {
    S.mine = {};
    entries.forEach((e) => { e.changing = false; e.advancing = false; e.noteOpen = false; });
    commit();
    clearDialog.close();
    toast('Your votes are cleared');
    go('home');
  }

  /* ---------- A reviewer's comment, opened from the Votes table ---------- */
  // Laid out like Polaris's modal. The change's own <section> moves into the body while it is open, since its
  // Before/After and demo listen for clicks on it, and goes back to its place when the modal closes.
  const noteDialog = document.createElement('dialog');
  noteDialog.className = 'rv-note';
  noteDialog.setAttribute('aria-labelledby', 'rv-note-h');
  document.body.append(noteDialog);
  let lent = null;
  const giveBack = () => {
    if (!lent) return;
    const { e, spot, hidden, expanded, bodyHidden } = lent;
    lent = null;
    spot.replaceWith(e.card);
    e.card.hidden = hidden;
    e.toggle.setAttribute('aria-expanded', expanded);
    e.body.hidden = bodyHidden;
  };
  noteDialog.addEventListener('close', () => { S.stopDictation?.(); giveBack(); });
  noteDialog.addEventListener('click', (ev) => {
    if (ev.target === noteDialog || ev.target.closest('[data-close]')) return noteDialog.close();
    if (ev.target.closest('[data-dismiss]')) {
      try { localStorage.setItem('rv-hide-empty-comments', '1'); } catch {}
      return ev.target.closest('.said-empty').remove();
    }
    const plan = ev.target.closest('.plan-btn');
    if (plan) return togglePlan(plan.closest('.plan-zone'));
    const open = ev.target.closest('[data-open]');
    if (open) { noteDialog.close(); giveBack(); go(open.dataset.open); }
  });
  // A viewer can dismiss the "no comments" card; it stays away for them on every change, in this browser.
  const hideEmpty = () => { try { return localStorage.getItem('rv-hide-empty-comments') === '1'; } catch { return false; } };
  function openNote(key, email) {
    const e = entries.find((x) => x.key === key);
    if (!e) return;
    const list = reviewers();
    // Every comment on the change, the clicked one first. As in the Votes table, someone who hasn't voted on every
    // change sees only their own.
    const masked = blind();
    const withComment = list.filter((r) => r.verdicts[key]?.v && r.verdicts[key].comment && (!masked || r.isMe));
    const clicked = withComment.find((r) => r.email === email);
    const said = clicked ? [clicked, ...withComment.filter((r) => r !== clicked)] : withComment;
    const voted = list.filter((r) => r.verdicts[key]?.v).length;
    const title = `<span class="hn">${e.n}</span><span class="ht">${esc(e.title)}</span>${said.length ? `<span class="hc">${said.length} comment${said.length > 1 ? 's' : ''}</span>` : ''}`;
    const empty = masked
      ? ['No comments to show yet', `You’ll see the others’ comments once you’ve voted on all ${TOTAL} changes.`]
      : voted
        ? ['No comments on this change', `${voted} of ${TEAM} voted, and nobody left a comment.`]
        : ['No votes on this change yet', 'Comments show up here as people vote.'];
    const rows = said.map((r) => {
      const x = r.verdicts[key];
      const who = `${r.name}${r.isMe ? ' (you)' : ''}`;
      return `<div class="cm ${x.v}" role="group" aria-label="${esc(`${who}, ${x.v === 'y' ? 'accepted' : 'rejected'}`)}"><div class="bubble">
        <p>${esc(x.comment)}<span class="meta">${x.at ? esc(stamp(x.at)) : ''}${x.v === 'y' ? ICON.yes : ICON.no}</span></p></div>
        <span class="cm-av" data-tip="${esc(who)}">${avatar(r, 'xl')}</span></div>`;
    }).join('');
    // One plan per change, shared: the comments it answers include other reviewers', so it stays hidden from someone
    // who can't see their votes yet.
    const p = planOf(key);
    const plan = S.me && !masked && said.length ? `<div class="plan-zone" data-key="${e.key}">
        <button type="button" class="plan-btn" aria-expanded="${p ? 'true' : 'false'}" data-tip="AI writes a first draft of a prompt that tells a coding agent how to address these comments. It’s only text: nothing changes until someone uses it, and the whole team can edit it here.">${ICON.spark}${p ? 'Prompt for an agent' : 'Draft a prompt for an agent'}</button>
        <div class="plan"${p ? '' : ' hidden'}><div class="vc-field"><textarea aria-label="How to tackle the comments on change ${e.n}">${esc(p?.text || '')}</textarea>
          <div class="plan-carets" aria-hidden="true"></div>
          <button type="button" class="vc-mic" data-state="idle" aria-label="Dictate" title="Dictate">${ICON.mic}</button></div>
          <span class="vc-status" aria-live="polite"></span></div></div>` : '';
    noteDialog.innerHTML = `
      <div class="hd"><h2 id="rv-note-h">${title}</h2>
        <button type="button" class="x" data-close aria-label="Close">${ICON.no}</button></div>
      <div class="bd">
        ${said.length ? `<section class="said" aria-label="Comments">${rows}${plan}</section>` : hideEmpty() ? '' : `<section class="said said-empty" aria-label="Comments"><button type="button" class="x said-x" data-dismiss aria-label="Dismiss" data-tip="Don’t show this again">${ICON.no}</button>${ICON.chat}<strong>${empty[0]}</strong><span>${empty[1]}</span></section>`}
      </div>
      <div class="ft"><button type="button" class="btn secondary" data-close>Close</button>${reachable(e) ? `<button type="button" class="btn primary" data-open="${e.key}">${isReviewer() ? 'Open card with my vote' : `Open change ${e.n}`}</button>` : ''}</div>`;
    const spot = document.createComment('');
    lent = { e, spot, hidden: e.card.hidden, expanded: e.toggle.getAttribute('aria-expanded'), bodyHidden: e.body.hidden };
    e.card.replaceWith(spot);
    e.card.hidden = false;
    e.toggle.setAttribute('aria-expanded', 'true');
    e.body.hidden = false;
    noteDialog.querySelector('.bd').append(e.card);
    const zone = noteDialog.querySelector('.plan-zone');
    if (zone) {
      const ta = zone.querySelector('textarea');
      const mic = zone.querySelector('.vc-mic');
      mic.hidden = !window.snel?.ai?.transcribe;
      wireMic(mic, ta, zone.querySelector('.vc-status'), { can: () => !!S.me, added: '✓ Added. Edit it if you like.' });
      let timer;
      ta.addEventListener('input', () => {
        S.plans[key] = { text: ta.value, at: new Date().toISOString() };
        S.touched = true;
        clearTimeout(timer);
        timer = setTimeout(() => commit(), 700);
        sendCaret(ta, key);
        drawCarets();
      });
      ['select', 'keyup', 'click', 'focus'].forEach((ev) => ta.addEventListener(ev, () => sendCaret(ta, key)));
      ta.addEventListener('scroll', drawCarets);
      ta.addEventListener('blur', () => { live?.publish('caret', { key, on: false }).catch(() => {}); setTimeout(refreshPlan, 800); });
    }
    noteDialog.showModal();
    noteDialog.querySelector('.bd').scrollTop = 0;
    noteDialog.querySelector('.ft [data-close]').focus();
  }

  // The agent prompt ("Draft a prompt for an agent"): one per change, shared by everyone. Each person writes it into their own document
  // (plans[<card key>] = { text, at, ai }), and everyone shows the newest one, so an edit reaches the others with
  // their next snapshot. The first time anyone opens it, an AI suggestion fills it.
  const stamp = (at) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  function planOf(key) {
    let best = null;
    const consider = (pl, email, name) => {
      if (pl?.text?.trim() && (!best || String(pl.at) > String(best.at))) best = { ...pl, email, name };
    };
    S.docs.forEach((d) => consider(d.plans?.[key], d.createdBy, d.name));
    if (S.me) consider(S.plans[key], S.me.email, S.me.name);
    return best;
  }
  // Brings in someone else's edit, unless you're typing in the box or waiting on the AI.
  function refreshPlan() {
    const zone = noteDialog.open && noteDialog.querySelector('.plan-zone');
    if (!zone) return;
    const ta = zone.querySelector('textarea');
    const p = planOf(zone.dataset.key);
    if (!p || ta.disabled || document.activeElement === ta) return;
    if (ta.value !== p.text) ta.value = p.text;
    zone.querySelector('.plan').hidden = false;
    zone.querySelector('.plan-btn').setAttribute('aria-expanded', 'true');
    zone.querySelector('.plan-btn').lastChild.textContent = 'Prompt for an agent';
    drawCarets();
  }

  // Live cursors, as in Google Docs: whoever is in a plan box sends where their caret is (and, while it fits, the
  // text as they type it) on a volatile channel. Nothing is stored; the database still keeps the text.
  const carets = new Map();
  let caretTimer = 0;
  function sendCaret(ta, key) {
    if (!live || caretTimer) return;
    caretTimer = setTimeout(() => {
      caretTimer = 0;
      const payload = { key, on: document.activeElement === ta, start: ta.selectionStart, end: ta.selectionEnd };
      if (new Blob([ta.value]).size < 3500) payload.text = ta.value;
      live.publish('caret', payload).catch(() => {});
    }, 60);
  }
  function onCaret(payload, meta) {
    if (!S.me || meta.from === S.me.email || !payload?.key) return;
    if (payload.on === false) carets.delete(meta.from);
    else carets.set(meta.from, { ...payload, name: meta.name || meta.from, seen: Date.now() });
    const zone = noteDialog.open && noteDialog.querySelector('.plan-zone');
    if (zone && zone.dataset.key === payload.key && typeof payload.text === 'string') {
      const ta = zone.querySelector('textarea');
      if (document.activeElement !== ta && !ta.disabled && ta.value !== payload.text) {
        ta.value = payload.text;
        zone.querySelector('.plan').hidden = false;
        zone.querySelector('.plan-btn').setAttribute('aria-expanded', 'true');
      }
    }
    drawCarets();
  }
  setInterval(() => {
    const before = carets.size;
    carets.forEach((c, email) => { if (Date.now() - c.seen > 20000) carets.delete(email); });
    if (carets.size !== before) drawCarets();
  }, 5000);
  // Where a character offset sits in the textarea: a hidden copy with the same box and text, measured at a marker.
  function caretXY(ta, at) {
    const cs = getComputedStyle(ta);
    const m = document.createElement('div');
    ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'tabSize'].forEach((k) => { m.style[k] = cs[k]; });
    Object.assign(m.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', borderStyle: 'solid' });
    m.textContent = ta.value.slice(0, at);
    const mark = document.createElement('span');
    mark.textContent = '\u200b';
    m.append(mark);
    document.body.append(m);
    const xy = { x: mark.offsetLeft, y: mark.offsetTop - ta.scrollTop, h: mark.offsetHeight };
    m.remove();
    return xy;
  }
  function drawCarets() {
    const zone = noteDialog.open && noteDialog.querySelector('.plan-zone');
    if (!zone) return;
    const layer = zone.querySelector('.plan-carets');
    const ta = zone.querySelector('textarea');
    const on = [...carets.entries()].filter(([, c]) => c.key === zone.dataset.key && c.on);
    layer.innerHTML = on.map(([email, c]) => {
      const at = Math.min(Number(c.end ?? c.start) || 0, ta.value.length);
      const { x, y, h } = caretXY(ta, at);
      if (y < 0 || y > ta.clientHeight - 4) return '';
      return `<span class="plan-caret" style="--c:${tint(email)};left:${ta.offsetLeft + x}px;top:${ta.offsetTop + y}px;height:${h}px"><span>${esc(first({ name: c.name, email }))}</span></span>`;
    }).join('');
  }
  function togglePlan(zone) {
    const btn = zone.querySelector('.plan-btn');
    const box = zone.querySelector('.plan');
    const open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (!open) { if (box.querySelector('.vc-mic').dataset.state === 'rec') S.stopDictation?.(); return; }
    const ta = box.querySelector('textarea');
    if (ta.value.trim() || ta.disabled) return ta.focus();
    suggest(zone);
  }
  async function suggest(zone) {
    const ta = zone.querySelector('textarea');
    const status = zone.querySelector('.vc-status');
    const key = zone.dataset.key;
    const e = entries.find((x) => x.key === key);
    if (!e) return;
    if (!window.snel?.ai?.chat) { status.textContent = 'No AI here. Write the plan yourself.'; return ta.focus(); }
    const about = [...e.card.querySelectorAll('.rv-text > :not(h3)')].map((el) => el.innerText.trim()).filter(Boolean).join('\n');
    const comments = reviewers().filter((r) => r.verdicts[key]?.comment)
      .map((r) => `- ${r.name} ${r.verdicts[key].v === 'y' ? 'accepted it with a comment' : 'rejected it'}: ${r.verdicts[key].comment}`);
    const prompt = [`Review: ${document.title}`, `Change ${e.n}: ${e.title}`, '', 'What the change does:', about, '', 'Reviewers\' comments:', ...comments].join('\n');
    ta.disabled = true;
    status.innerHTML = '<span class="vc-spin"></span>Drafting a prompt for an agent…';
    try {
      const res = await window.snel.ai.chat(prompt, {
        tier: 'default',
        maxTokens: 500,
        system: 'Write a prompt that the author of a product change will give to a coding agent so it updates the change to address the reviewers\' comments. Speak to the agent directly ("Update…"). Start with one sentence on what the change is now. Then list each adjustment to make as "- " bullets, naming who asked for it. Where reviewers disagree, tell the agent which way to go if one is clearly better, or to ask the author first. End with one line on how to know it is done. At most 180 words, plain text, no intro addressed to the author, no headings.',
      });
      const text = String(res?.text || '').trim();
      const now = planOf(key);
      if (now) {
        ta.value = now.text;
        status.textContent = '';
      } else if (text) {
        ta.value = text;
        S.plans[key] = { text, at: new Date().toISOString(), ai: true };
        zone.querySelector('.plan-btn').lastChild.textContent = 'Prompt for an agent';
        commit();
        sendCaret(ta, key);
        status.textContent = '✨ AI drafted this as a prompt for an agent. Edit it together: everyone sees the text and each other’s cursors live, and it saves as you type.';
      } else {
        status.textContent = 'No suggestion came back. Write the plan yourself, or close and open it again.';
      }
    } catch (err) {
      console.warn(err);
      status.textContent = 'Couldn’t get a suggestion just now. Write the plan yourself, or close and open it again.';
    }
    ta.disabled = false;
    ta.focus();
  }

  /* ---------- AI: turn the rejects into a to-do list ---------- */
  async function summarize() {
    const out = document.getElementById('rv-ai-out');
    const go = document.getElementById('rv-ai-go');
    const list = reviewers();
    const lines = entries.flatMap((e) => {
      const rs = list.filter((r) => vOf(r, e.key) === 'n');
      if (!rs.length) return [];
      return [`#${e.n} ${e.title}`, ...rs.map((r) => { const x = r.verdicts[e.key]; return `- ${first(r)} rejected: ${x.comment || '(no comment)'}`; })];
    });
    go.disabled = true;
    out.innerHTML = '<p class="muted">Reading the rejects…</p>';
    try {
      const res = await snel.ai.chat(lines.join('\n'), {
        tier: 'default',
        maxTokens: 700,
        system: 'You help the author of a set of product changes act on their reviewers\' rejects. Write one short bullet per change that needs work: start with the change number, then say plainly what the reviewers want changed, naming who asked. Where reviewers disagree, say so. No intro, no closing line, no markdown other than "- " bullets.',
      });
      out.innerHTML = `<ul>${res.text.split('\n').map((l) => l.replace(/^[-*•]\s*/, '').trim()).filter(Boolean).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
    } catch (e) {
      console.warn(e);
      out.innerHTML = '<p class="muted">Couldn’t sum them up just now. Try again in a moment.</p>';
    } finally { go.disabled = false; }
  }

  /* ---------- Each change's vote ---------- */
  entries.forEach((e) => {
    const v = document.createElement('div');
    v.className = 'vote';
    const id = `rv-c-${e.key}`;
    v.innerHTML = `
      <div class="vote-row mine">
        <span class="vbtns">
          <button type="button" class="vbtn accept" data-v="y" aria-pressed="false" aria-label="Accept" data-tip="Accept&#10;Good as it is. Moves on to the next change.">${ICON.yes}</button>
          <button type="button" class="vbtn accept-note" data-v="yc" aria-pressed="false" aria-label="Accept with a comment" data-tip="Accept with a comment&#10;Good to go, with a tweak to suggest. Stays here so you can type or dictate it.">${ICON.yes}<span class="dot">${ICON.note}</span></button>
          <button type="button" class="vbtn reject" data-v="n" aria-pressed="false" aria-label="Reject" data-tip="Reject&#10;Needs another pass. Stays here so you can say what should change.">${ICON.no}</button>
        </span>
        <span class="vstate" hidden></span>
        <button type="button" class="btn secondary vchange" hidden>Change vote</button>
      </div>
      <div class="vote-comment" hidden>
        <label for="${id}"><span class="vc-q">What should change?</span> <span class="muted" style="font-weight:500">(optional)</span></label>
        <div class="vc-field">
          <textarea id="${id}"></textarea>
          <button type="button" class="vc-mic" data-state="idle" aria-label="Dictate" title="Dictate" hidden>${ICON.mic}</button>
          <button type="button" class="vc-next" aria-label="${e.n < TOTAL ? 'Next change' : 'Back to Votes'}" data-tip="${e.n < TOTAL ? 'Next change' : 'Back to Votes'}&#10;Your comment is already saved. Enter works too; Shift+Enter starts a new line.">${ICON.onward}</button>
        </div>
        <span class="vc-status" aria-live="polite"></span>
        <span class="saved" aria-live="polite"></span>
      </div>
      <p class="typing" aria-live="polite"></p>`;
    // The vote sits at the top right of the demo card, on the Before/After row, and its comment box opens under that
    // row (picked from 10 proposals, then 4). A demo or picture with no Before/After row gets a row of its own at the top
    // of its card, buttons on the right. Only a change with no second card at all has it in its text card's top right.
    const bar = e.body.querySelector(':scope > .bar');
    if (bar) { v.classList.add('in-demo'); bar.after(v); }
    else if (e.body.children.length) { v.classList.add('in-demo', 'no-bar'); e.body.prepend(v); }
    else { v.classList.add('in-text'); e.card.querySelector('.rv-text').append(v); }
    v.setAttribute('role', 'group');
    v.setAttribute('aria-label', `Your call on change ${e.n}`);
    // Under the change, a quiet pager on the page itself, no card: ← Previous · 6 of 15 · Next →. Next waits for a vote,
    // with a tooltip saying so.
    e.voteCard = document.createElement('nav');
    e.voteCard.className = 'rv-pager';
    e.voteCard.setAttribute('aria-label', 'Changes');
    e.voteCard.innerHTML = `<button type="button" class="linkbtn vprev"${e.n > 1 ? '' : ' hidden'}>← Previous</button>
      <span class="rv-pager-n">${e.n} of ${TOTAL}</span>
      <button type="button" class="linkbtn vnext">${e.n < TOTAL ? 'Next →' : 'Back to Votes'}</button>`;
    e.card.after(e.voteCard);
    e.voteCard.addEventListener('click', (ev) => {
      const nx = ev.target.closest('.vnext');
      if (nx) return nx.getAttribute('aria-disabled') === 'true' ? null : go(entries[e.n]?.key || 'votes', { toCard: true });
      if (ev.target.closest('.vprev')) return stepBy(-1, { toCard: true });
    });
    e.vote = v;
    const ta = v.querySelector('textarea');
    const saved = v.querySelector('.saved');
    let commentTimer;
    v.addEventListener('click', (ev) => {
      const b = ev.target.closest('.vbtn');
      if (b) return vote(e, b.dataset.v);
      if (ev.target.closest('.vchange')) return changeVote(e);
      if (ev.target.closest('.vc-next')) return onFromComment();
    });
    // The way on from an open comment box (picked from 10 proposals, then 5, then 5): the black round arrow in the
    // field's corner, or Enter (Shift+Enter starts a new line). The comment saves first if it's still waiting to.
    function onFromComment() {
      if (commentTimer) { clearTimeout(commentTimer); commentTimer = null; commit(saved); }
      go(entries[e.n]?.key || 'votes', { toCard: true });
    }
    ta.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      ev.preventDefault();
      onFromComment();
    });
    ta.addEventListener('input', () => {
      if (!isReviewer()) return;
      S.mine[e.key] = { ...(S.mine[e.key] || {}), comment: ta.value };
      S.touched = true;
      saved.textContent = 'Typing…';
      announce({ entry: e.key, typing: true });
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => announce({ typing: false }), 2500);
      clearTimeout(commentTimer);
      commentTimer = setTimeout(() => { commentTimer = null; commit(saved); render(); }, 700);
    });
    new MutationObserver(() => announce({ entry: openKey(), typing: false })).observe(e.toggle, { attributes: true, attributeFilter: ['aria-expanded'] });

    const mic = v.querySelector('.vc-mic');
    wireMic(mic, ta, v.querySelector('.vc-status'), { can: isReviewer, added: '✓ Added to your comment. Edit it if you like.' });
    e.mic = mic;
  });

  function renderEntry(e, list, landed) {
    const canVote = isReviewer();
    const mine = canVote ? S.mine[e.key] || {} : {};
    e.vote.querySelector('.vote-row.mine').hidden = !canVote;
    const withNote = mine.v === 'y' && (!!mine.comment || !!e.noteOpen);
    const pressed = (d) => (d === 'yc' ? withNote : d === 'y' ? mine.v === 'y' && !withNote : mine.v === d);
    e.vote.querySelectorAll('.vbtn').forEach((b) => b.setAttribute('aria-pressed', String(pressed(b.dataset.v))));
    const voted = !!mine.v && !e.changing && !e.advancing;
    e.vote.querySelector('.vbtns').hidden = voted;
    const state = e.vote.querySelector('.vstate');
    state.hidden = !voted;
    state.className = `vstate ${mine.v || ''}`;
    state.innerHTML = mine.v === 'y' ? `${ICON.yes}Accepted${mine.comment ? '<span class="with">· with a comment</span>' : ''}` : `${ICON.no}Rejected`;
    e.vote.querySelector('.vchange').hidden = !voted;
    const nextLink = e.voteCard.querySelector('.vnext');
    const waiting = canVote && !mine.v && e.n < TOTAL;
    // aria-disabled, not disabled, so the instant tooltip still shows on hover.
    if (waiting) { nextLink.setAttribute('aria-disabled', 'true'); nextLink.dataset.tip = 'Vote on this change first'; } else { nextLink.removeAttribute('aria-disabled'); delete nextLink.dataset.tip; }
    const box = e.vote.querySelector('.vote-comment');
    // While changing a vote, and while moving on after it, the box stays shut unless that vote already has a comment.
    box.hidden = !canVote || ((e.changing || e.advancing) && !mine.comment) || !(mine.v === 'n' || (mine.v === 'y' && (e.noteOpen || mine.comment)));
    box.classList.toggle('y', mine.v === 'y');
    e.mic.hidden = !window.snel?.ai?.transcribe;
    if (box.hidden && e.mic.dataset.state === 'rec') S.stopDictation?.();
    box.querySelector('.vc-q').textContent = mine.v === 'y' ? 'What would you tweak?' : 'What should change?';
    const ta = box.querySelector('textarea');
    if (document.activeElement !== ta) ta.value = mine.comment || '';

    const typers = presentOn(e.key).filter((m) => m.state?.typing);
    e.vote.querySelector('.typing').textContent = typers.length ? `${names(typers.map(first))} ${typers.length > 1 ? 'are' : 'is'} typing a comment…` : '';


    const a = list.filter((r) => vOf(r, e.key) === 'y').length;
    const unanimous = a === TEAM && !blind();
    const justUnanimous = unanimous && S.ready && !S.unanimous.has(e.key);

    let stamp = e.card.querySelector(':scope > .stamp');
    if (mine.v) {
      if (!stamp) { stamp = document.createElement('span'); stamp.setAttribute('aria-hidden', 'true'); e.card.prepend(stamp); }
      stamp.className = `stamp ${mine.v}${unanimous ? ' all' : ''}${landed === e.key || justUnanimous ? ' land' : ''}`;
      stamp.textContent = unanimous ? ALL_STAMPS[hash(e.key) % ALL_STAMPS.length] : stampWord(e.key, mine.v);
    } else stamp?.remove();
    return unanimous;
  }

  function blind() { return isReviewer() && !entries.every((e) => S.mine[e.key]?.v); }

  function render({ landed } = {}) {
    adoptMine();
    const list = reviewers();
    renderMe();
    renderBoard(list);
    refreshPlan();
    const now = new Set(entries.filter((e) => renderEntry(e, list, landed)).map((e) => e.key));
    renderNav();
    const done = isReviewer() && entries.every((e) => S.mine[e.key]?.v);
    if (S.ready) {
      const fresh = [...now].filter((k) => !S.unanimous.has(k));
      if (done && !S.doneAll) { confetti(); setTimeout(() => toast(`That’s all ${TOTAL}. Thank you!`), 400); }
      else if (fresh.length) { confetti(); toast(`Everyone accepted #${entries.find((e) => e.key === fresh[0]).n}`); }
    }
    S.doneAll = done;
    S.unanimous = now;
  }

  /* ---------- Views: nothing but the header on load, the votes alone, or one change at a time ---------- */
  entries.forEach((e) => {
    let h = e.card.previousElementSibling;
    while (h && h.tagName !== 'H2') h = h.previousElementSibling;
    e.section = h?.textContent.trim() || '';
  });
  document.querySelectorAll('.wrap > h2').forEach((h) => { h.hidden = true; });
  // The header: the team's ring of votes, the title, a bar per reviewer, and a slim strip with the way in (or the ‹ › and
  // dots while reviewing) and the ⋮ menu, on top of the card. The h1 "Topic: changes since <date>" splits at its colon into
  // the title and the line under it.
  const header = document.querySelector('.wrap > header');
  header.classList.add('rv-header');
  const h1 = header.querySelector('h1');
  const [titleText, ...restParts] = h1.textContent.split(':');
  const rest = restParts.join(':').trim();
  h1.textContent = titleText.trim();
  const subText = !rest ? `${TOTAL} changes` : /^changes\b/i.test(rest) ? `${TOTAL} ${rest}` : rest.charAt(0).toUpperCase() + rest.slice(1);
  header.insertAdjacentHTML('beforeend', `
    <div class="rv-tp-main">
      <div class="rv-tp-ring" role="img"><div><b></b><small>votes in</small></div></div>
      <div class="rv-tp-title">
        <button type="button" class="rv-tp-home" data-view="home">${ICON.prev}Home</button>
        <div class="rv-tp-sub">${esc(subText)}</div>
      </div>
      <ul class="rv-tp-team" aria-label="Reviewers"></ul>
    </div>
    <div class="rv-head-row rv-tp-foot">
      <div class="rv-step" hidden>
        <button type="button" class="icon-btn" data-step="-1" aria-label="Previous change">${ICON.prev}</button>
        <span class="rv-step-label" aria-live="polite"></span>
        <button type="button" class="icon-btn" data-step="1" aria-label="Next change">${ICON.next}</button>
        <span class="rv-dots" role="group" aria-label="Jump to a change"></span>
      </div>
    </div>`);
  header.querySelector('.rv-tp-sub').before(h1);
  const step = header.querySelector('.rv-step');
  const ring = header.querySelector('.rv-tp-ring');
  const teamList = header.querySelector('.rv-tp-team');
  const headActions = document.createElement('div');
  headActions.className = 'rv-head-actions';
  headActions.innerHTML = `<button type="button" class="rv-cta-home" data-view="home" aria-label="Home" data-tip="Home">${ICON.home}</button>
    <button type="button" class="rv-cta-main" data-view="review"><span class="rv-go"></span></button>`;
  headActions.insertAdjacentHTML('beforeend', `<button type="button" class="rv-cta-more" data-menu aria-label="More" aria-haspopup="menu" aria-expanded="false">${ICON.more}</button>
    <div class="rv-menu" role="menu" aria-label="More" hidden>
      <button type="button" role="menuitem" data-act="votes">${ICON.list}See votes</button>
      <button type="button" role="menuitem" data-act="settings">${ICON.gear}Settings</button>
      <button type="button" role="menuitem" class="danger" data-act="clear">${ICON.trash}Clear my votes</button>
    </div>`);
  const moreBtn = headActions.querySelector('[data-menu]');
  const menu = headActions.querySelector('.rv-menu');
  // The ⋮ menu: See votes (not on the votes themselves) and Settings for everyone, Clear my votes for a reviewer
  // (greyed out until they have a vote to clear).
  function toggleMenu(force) {
    const open = force ?? menu.hidden;
    menu.hidden = !open;
    moreBtn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    // Fixed beside the button, to its right, since the header card clips what overflows it. Where the viewport
    // has no room on the right, it drops below the button instead, lined up with its right edge.
    const r = moreBtn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    Object.assign(menu.style, { top: '', left: '', right: '' });
    if (r.right + 8 + menu.offsetWidth <= vw - 8) Object.assign(menu.style, { top: `${r.top}px`, left: `${r.right + 8}px` });
    else Object.assign(menu.style, { top: `${r.bottom + 6}px`, right: `${vw - r.right}px` });
    menu.querySelector('[data-act="votes"]').hidden = S.view === 'votes';
    const clear = menu.querySelector('[data-act="clear"]');
    clear.hidden = !isReviewer();
    clear.disabled = !Object.values(S.mine).some((x) => x?.v);
    menu.querySelector('[role="menuitem"]:not([hidden]):not(:disabled)')?.focus();
  }
  menu.addEventListener('click', (ev) => {
    const item = ev.target.closest('[data-act]');
    if (!item || item.disabled) return;
    toggleMenu(false);
    if (item.dataset.act === 'votes') go('votes');
    else if (item.dataset.act === 'settings') openSettings();
    else openClear();
  });
  menu.addEventListener('keydown', (ev) => {
    const items = [...menu.querySelectorAll('[role="menuitem"]:not([hidden]):not(:disabled)')];
    const i = items.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); toggleMenu(false); moreBtn.focus(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  });
  document.addEventListener('click', (ev) => { if (!menu.hidden && !ev.target.closest('.rv-menu, [data-menu]')) toggleMenu(false); });
  ['scroll', 'resize'].forEach((t) => addEventListener(t, () => { if (!menu.hidden) toggleMenu(false); }, { passive: true }));
  header.querySelector('.rv-tp-foot').append(headActions);
  const mineCard = document.createElement('section');
  mineCard.className = 'card rv-yv';
  mineCard.hidden = true;
  mineCard.setAttribute('aria-labelledby', 'rv-yv-h');
  mineCard.innerHTML = `
    <div class="rv-yv-head"><h2 id="rv-yv-h">Your votes</h2></div>
    <div class="rv-yv-strip"></div>`;
  header.after(mineCard);
  // A static welcome card on Home, above Your votes: a calm drawing of a store page with the widget's spot, and one
  // line on what to do. No counts, dates or votes, so it never goes out of date (picked from 10 proposals over six
  // rounds; it replaced a walkthrough video, which went stale with every change).
  const welcomeCard = document.createElement('section');
  welcomeCard.className = 'card rv-welcome';
  welcomeCard.hidden = true;
  welcomeCard.innerHTML = `<svg class="rv-welcome-art" viewBox="0 0 240 150" aria-hidden="true">
      <rect x="8" y="8" width="224" height="134" rx="12" fill="var(--surface)" stroke="var(--border)"/>
      <circle cx="24" cy="22" r="3" fill="var(--border)"/><circle cx="34" cy="22" r="3" fill="var(--border)"/><circle cx="44" cy="22" r="3" fill="var(--border)"/>
      <line x1="8" y1="34" x2="232" y2="34" stroke="var(--border)"/>
      <rect x="22" y="48" width="90" height="70" rx="8" fill="var(--chip)"/>
      <rect x="126" y="50" width="70" height="8" rx="4" fill="var(--chip)"/><rect x="126" y="64" width="44" height="8" rx="4" fill="var(--chip)"/>
      <rect x="126" y="82" width="92" height="16" rx="8" fill="var(--chip)"/>
      <rect x="124" y="104" width="96" height="24" rx="8" fill="none" stroke="var(--yes)" stroke-width="1.5" stroke-dasharray="4 3"/>
      <rect x="132" y="110" width="80" height="12" rx="6" fill="var(--yes-bg)"/><circle cx="140" cy="116" r="3" fill="var(--yes)"/><rect x="148" y="114" width="52" height="4" rx="2" fill="color-mix(in srgb, var(--yes) 50%, transparent)"/>
    </svg>
    <div class="rv-welcome-text"><h2>Welcome to the review</h2><p>Read each change, try it in its demo, then say yes or no.</p></div>`;
  header.after(welcomeCard);
  mineCard.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-goto]');
    if (b) go(b.dataset.goto);
  });
  header.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-menu]')) return toggleMenu();
    const tab = ev.target.closest('[data-view]');
    if (tab) return go(tab.dataset.view === 'review' ? resumeKey() : tab.dataset.view);
    const s = ev.target.closest('[data-step]');
    if (s) return stepBy(Number(s.dataset.step));
    const dot = ev.target.closest('[data-dot]');
    if (dot) go(dot.dataset.dot);
  });
  // Switching a demo between Before and After plays a soft wipe from that side (After from the left edge across,
  // Before from the right), under a pale green or grey wash; review.css has the motion. The page's own handler redraws the stage on the same click; this only marks
  // the stage, before that redraw, so the next frame starts the animation.
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.seg[data-k="v"] button');
    if (!btn || btn.getAttribute('aria-pressed') === 'true') return;
    const stage = btn.closest('.entry')?.querySelector('.stage');
    if (!stage) return;
    stage.classList.remove('rv-swap-l', 'rv-swap-r');
    void stage.offsetWidth;
    stage.classList.add(btn.dataset.v === 'before' ? 'rv-swap-l' : 'rv-swap-r');
  }, true);
  document.addEventListener('animationend', (ev) => {
    if (ev.target.classList?.contains('stage')) ev.target.classList.remove('rv-swap-l', 'rv-swap-r');
  });
  // In the review the open change stays open: its header is a title, not a toggle.
  document.addEventListener('click', (ev) => {
    if (current() && ev.target.closest('.entry-toggle')) { ev.stopPropagation(); ev.preventDefault(); }
  }, true);

  const current = () => entries.find((e) => e.key === S.view);
  function resumeKey() {
    if (!isReviewer()) return current()?.key || entries[0].key;
    return (entries.find((e) => !S.mine[e.key]?.v) || entries[0]).key;
  }
  // A reviewer moves through the changes in order: the ones already voted, and the first one not voted yet.
  function reachable(e) {
    return !isReviewer() || !!S.mine[e.key]?.v || e === entries.find((x) => !S.mine[x.key]?.v);
  }
  function stepBy(d, opts) {
    const i = entries.indexOf(current()) + d;
    if (i < 0) return go('home');
    if (entries[i]) go(entries[i].key, opts);
  }
  // toCard: land with the change's text card at the top of the viewport, not the page header.
  function go(view, { toCard = false } = {}) {
    const target = entries.find((e) => e.key === view);
    if (target && !reachable(target)) return;
    S.toCard = toCard;
    const hash = view === 'home' ? '#/' : view === 'votes' ? '#/votes' : `#/review/${view}`;
    const from = current();
    if (target && from && target !== from && location.hash !== hash && !reducedMotion()) {
      const out = target.n > from.n ? 'l' : 'r';
      [from.card, from.voteCard].forEach((el) => { el.classList.remove('rv-in-l', 'rv-in-r'); el.classList.add(`rv-out-${out}`); });
      clearTimeout(S.slideTimer);
      S.slideTimer = setTimeout(() => { location.hash = hash; }, 110);
      return;
    }
    if (location.hash !== hash) location.hash = hash;
    else route();
  }
  function route() {
    S.stopDictation?.();
    const prev = current();
    const m = location.hash.match(/^#\/review\/([\w-]+)$/);
    S.view = (m && entries.some((e) => e.key === m[1])) ? m[1] : location.hash === '#/votes' ? 'votes' : 'home';
    if (current() && !reachable(current())) {
      history.replaceState(null, '', `#/review/${resumeKey()}`);
      return route();
    }
    const review = !!current();
    document.body.classList.toggle('rv-reviewing', review);
    board.hidden = S.view !== 'votes';
    welcomeCard.hidden = S.view !== 'home';
    step.hidden = !review;
    entries.forEach((e) => {
      const on = e.key === S.view;
      e.card.hidden = !on;
      e.voteCard.hidden = !on;
      [e.card, e.voteCard].forEach((el) => {
        el.classList.remove('rv-out-l', 'rv-out-r', 'rv-in-l', 'rv-in-r');
        if (on && prev && prev !== e && !reducedMotion()) el.classList.add(`rv-in-${e.n > prev.n ? 'r' : 'l'}`);
      });
      if (on) { e.toggle.setAttribute('aria-expanded', 'true'); e.body.hidden = false; }
    });
    const toCard = S.toCard && current();
    S.toCard = false;
    if (toCard) toCard.card.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
    announce({ entry: openKey(), typing: false });
    render();
  }
  window.addEventListener('hashchange', route);

  function renderHero() {
    const list = reviewers();
    header.classList.toggle('watching', !isReviewer());
    let votes = 0;
    teamList.innerHTML = list.map((r) => {
      const d = doneOf(r);
      votes += d;
      const online = !r.isMe && S.present.some((m) => m.email === r.email);
      const status = d === TOTAL ? 'Done' : online ? 'Here now' : d ? `${d} of ${TOTAL}` : 'Not started';
      return `<li class="${online ? 'online' : ''}${d === TOTAL ? ' done' : ''}" aria-label="${esc(r.name)}${r.isMe ? ' (you)' : ''}: ${status}">
        <span class="rv-tp-av" data-tip="${esc(r.name)}${r.isMe ? ' (you)' : ''} · ${status}">${avatar(r)}</span>
        <span class="rv-tp-name" aria-hidden="true">${r.isMe ? 'You' : esc(first(r))}</span>
        <span class="rv-tp-bar" aria-hidden="true"><i style="width:${(d / TOTAL) * 100}%"></i></span>
        <span class="rv-tp-n" aria-hidden="true">${d === TOTAL ? 'Done' : ''}</span>
      </li>`;
    }).join('');
    const all = TEAM * TOTAL;
    ring.style.setProperty('--p', `${(votes / all) * 100}%`);
    ring.querySelector('b').textContent = `${votes}/${all}`;
    ring.setAttribute('aria-label', `${votes} of ${all} votes in`);
  }

  function renderMine() {
    mineCard.hidden = S.view !== 'home' || !isReviewer();
    if (mineCard.hidden) return;
    const next = entries.find((e) => !S.mine[e.key]?.v);
    const sections = [...new Set(entries.map((e) => e.section))];
    mineCard.querySelector('.rv-yv-strip').innerHTML = sections.map((s) => `
      <div class="rv-yv-group" role="group" aria-label="${esc(s)}"><div class="rv-yv-cells">${entries.filter((e) => e.section === s).map((e) => {
        const v = S.mine[e.key]?.v;
        const state = v === 'y' ? 'Accepted' : v === 'n' ? 'Rejected' : e === next ? 'Next' : 'Not voted yet';
        const locked = !v && e !== next;
        return `<button type="button" class="rv-yv-cell ${v || ''}${e === next ? ' next' : ''}" data-goto="${e.key}" ${locked ? 'aria-disabled="true" data-tip="Vote on the earlier changes first"' : `title="${e.n}. ${esc(e.title)} (${state})"`} aria-label="${e.n}. ${esc(e.title)}: ${state}">${e.n}</button>`;
      }).join('')}</div></div>`).join('');
  }

  function renderNav() {
    renderHero();
    renderMine();
    const goBtn = header.querySelector('[data-view="review"]');
    // The way into the review shows on Home and on the votes: from the votes you go straight back to voting.
    goBtn.hidden = S.view !== 'home' && S.view !== 'votes';
    const decided = isReviewer() ? entries.filter((e) => S.mine[e.key]?.v).length : 0;
    // "‹ Home" above the title is always there. The Home button (an icon) shows on every view but Home, and only once
    // there is nothing left to vote on: until then Resume review is the way on, and Home would only lead away from it.
    header.querySelector('.rv-cta-home').hidden = S.view === 'home' || (isReviewer() && decided < TOTAL);
    const goLabel = !isReviewer() || decided === 0 ? 'Start review' : decided === TOTAL ? 'Review again' : 'Resume review';
    header.querySelectorAll('.rv-go').forEach((x) => { x.textContent = goLabel; });
    // A regular white button, the label alone: no green fill and no "12/14" (removed on request).
    const e = current();
    if (!e) return;
    step.querySelector('.rv-step-label').innerHTML = `<span class="muted">${esc(e.section)}</span> <strong>${e.n} of ${TOTAL}</strong>`;
    const back = step.querySelector('[data-step="-1"]');
    back.setAttribute('aria-label', e.n === 1 ? 'Back to Home' : 'Previous change');
    back.title = e.n === 1 ? 'Back to Home' : '';
    const fwd = step.querySelector('[data-step="1"]');
    fwd.disabled = e.n === TOTAL;
    const waiting = e.n < TOTAL && !reachable(entries[e.n]);
    fwd.toggleAttribute('aria-disabled', waiting);
    if (waiting) { fwd.setAttribute('aria-disabled', 'true'); fwd.dataset.tip = 'Vote on this change first'; } else delete fwd.dataset.tip;
    const list = reviewers();
    step.querySelector('.rv-dots').innerHTML = entries.map((x) => {
      let cls = '';
      if (isReviewer()) cls = S.mine[x.key]?.v || '';
      else if (list.some((r) => vOf(r, x.key) === 'n')) cls = 'n';
      else if (list.every((r) => vOf(r, x.key) === 'y')) cls = 'y';
      return `<button type="button" class="rv-dot ${cls}" data-dot="${x.key}" ${reachable(x) ? '' : 'disabled'} aria-label="${x.n}. ${esc(x.title)}" title="${x.n}. ${esc(x.title)}" ${x === e ? 'aria-current="step"' : ''}></button>`;
    }).join('');
  }

  function confetti() {
    if (reducedMotion()) return;
    const box = document.createElement('div');
    box.className = 'confetti';
    box.setAttribute('aria-hidden', 'true');
    const colors = ['#29845a', '#ffc72c', '#6e56ff', '#4da3ff', '#ff7a8a', '#affebf'];
    for (let i = 0; i < 90; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--x', Math.random() * 240 - 120 + 'px');
      p.style.setProperty('--r', Math.random() * 1000 - 500 + 'deg');
      p.style.setProperty('--d', 1.3 + Math.random() * 1.4 + 's');
      p.style.animationDelay = Math.random() * 0.35 + 's';
      box.append(p);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 3400);
  }

  (async () => {
    route();
    // snel.js is a module, so it can set window.snel after this script runs: take it now or wait for snel:ready.
    const snel = window.snel || await new Promise((resolve) => addEventListener('snel:ready', (ev) => resolve(ev.detail.snel), { once: true }));
    col = snel.db.collection('reviews');
    here = snel.ws.channel('review-here');
    live = snel.ws.volatile ? snel.ws.channel('plan-live', { volatile: true }) : snel.ws.channel('plan-live');
    live.subscribe('caret', onCaret);
    const hint = snel.identity.me();
    if (hint) { S.me = { email: hint.email, name: hint.name }; render(); }
    const p = await snel.identity.profile().catch(() => null);
    if (!p) { S.me = null; render(); snel.identity.signIn(); return; }
    S.me = { email: p.email, name: p.name, avatarUrl: p.avatarUrl };
    render();
    col.subscribe({
      onSnapshot(docs) {
        S.docs.clear();
        docs.forEach((d) => S.docs.set(d.id, d));
        S.ready = false;
        if (current() && (adoptMine(), !reachable(current()))) route();
        else render();
        S.ready = true;
      },
      onCreate(d) { S.docs.set(d.id, d); render(); },
      onUpdate(d) { S.docs.set(d.id, d); render(); },
      onDelete(id) { S.docs.delete(id); render(); },
      onDeparted(id) { S.docs.delete(id); render(); },
      onError(e) { console.warn('reviews', e); toast('Couldn’t load the votes. Reload to try again.'); },
    });
    here.presence.subscribe((members) => {
      const seen = new Map();
      members.filter((m) => m.email !== S.me.email).forEach((m) => {
        const prev = seen.get(m.email);
        if (!prev || (m.state?.typing && !prev.state?.typing) || (!prev.state?.entry && m.state?.entry)) seen.set(m.email, m);
      });
      S.present = [...seen.values()];
      render();
    });
    myState.entry = openKey();
    here.presence.join(myState).catch(() => {});
  })();
})();
</script>
