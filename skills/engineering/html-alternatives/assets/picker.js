/* html-alternatives picker: a dark bar of options on top of a copy of the real UI. Picking one puts `alt-<n>` on
   <body> (nothing for option 0, the current design), so each option is plain CSS scoped under `body.alt-<n>`.
   Config: window.ALTERNATIVES = { key, options: [{ name, desc }], onPick(i), play(i) } set before this script.
   play(i) is for options that are animations: it runs on every chip click (the selected one too), on ← →, and once
   on load, so each option shows its motion without the user clicking around the page.
   ← → step through the options; ?o=<n> opens on one; the pick is remembered per key in localStorage. */
(() => {
  const cfg = window.ALTERNATIVES || {};
  const OPTIONS = cfg.options || [];
  const KEY = `alt-choice:${cfg.key || location.pathname}`;
  const bar = document.createElement('div');
  bar.className = 'alt-picker';
  bar.innerHTML = `<div class="alt-picker-in"><div class="alt-chips">${OPTIONS.map((o, i) => `<button type="button" class="alt-chip" data-i="${i}"><b>${i === 0 ? 'Now' : i}</b>${o.name}</button>`).join('')}</div>
    <div class="alt-note"><strong></strong><span></span>${cfg.play ? '<em>Click an option again to replay</em>' : ''}<kbd>← →</kbd></div></div>`;
  document.body.prepend(bar);
  const setH = () => document.documentElement.style.setProperty('--alt-picker-h', `${bar.offsetHeight}px`);
  addEventListener('resize', setH);

  let choice = (() => {
    const q = new URLSearchParams(location.search).get('o');
    if (q !== null && OPTIONS[+q]) return +q;
    try { const s = localStorage.getItem(KEY); if (s !== null && OPTIONS[+s]) return +s; } catch {}
    return OPTIONS.length > 1 ? 1 : 0;
  })();

  function pick(i) {
    choice = (i + OPTIONS.length) % OPTIONS.length;
    try { localStorage.setItem(KEY, String(choice)); } catch {}
    const u = new URL(location.href);
    u.searchParams.set('o', choice);
    history.replaceState(null, '', u);
    [...document.body.classList].filter((c) => /^alt-\d+$/.test(c)).forEach((c) => document.body.classList.remove(c));
    if (choice) document.body.classList.add(`alt-${choice}`);
    bar.querySelectorAll('.alt-chip').forEach((c) => c.setAttribute('aria-pressed', String(+c.dataset.i === choice)));
    bar.querySelector('.alt-note strong').textContent = `${choice ? `${choice}. ` : ''}${OPTIONS[choice].name}`;
    bar.querySelector('.alt-note span').textContent = OPTIONS[choice].desc || '';
    // Animations scoped to an option replay each time it is picked.
    document.getAnimations?.().forEach((a) => { if (a.playState === 'finished') a.play(); });
    cfg.onPick?.(choice);
    setH();
  }

  const play = () => cfg.play?.(choice);
  bar.addEventListener('click', (ev) => { const c = ev.target.closest('.alt-chip'); if (c) { pick(+c.dataset.i); play(); } });
  addEventListener('keydown', (ev) => {
    if (ev.target.closest?.('input, textarea, select, video, dialog, [contenteditable="true"]')) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === 'ArrowRight') { pick(choice + 1); play(); }
    if (ev.key === 'ArrowLeft') { pick(choice - 1); play(); }
  });
  if (cfg.hash && (!location.hash || location.hash === '#/')) location.hash = cfg.hash;
  pick(choice);
  if (cfg.play) setTimeout(play, 500);
})();
