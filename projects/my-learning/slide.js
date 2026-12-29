/* My Learning, part 4: sliding. The page, the lesson step, the slide, the card or the sheet moves under the finger, and lets go smoothly. */
const EASE = 'cubic-bezier(.22,.8,.3,1)', calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
let rushed = null; /* ends a running glide at once, so a second quick swipe is never ignored */
const px = x => `translate3d(${x.toFixed(1)}px,0,0)`;
function settle(list, ms, done) {
  let over = false; const fin = () => { if (over) return; over = true; clearTimeout(t); rushed = null; for (const [e] of list) { e.style.transition = ''; e.style.transform = ''; } S.sliding = false; done?.(); };
  const t = setTimeout(fin, calm() ? 0 : ms + 16); rushed = fin; for (const [e, to] of list) { e.style.transition = calm() ? 'none' : `transform ${ms}ms ${EASE}`; e.style.transform = to; }
}
/* true when the finger is on something that scrolls sideways by itself, or in a field being edited */
function sideways(e, root) {
  if (e.closest('.etb,.aopt') || (e.matches('input,textarea') && document.activeElement === e)) return true;
  for (; e && e !== root; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 3 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false;
}
/* begin(target, dir) answers { w, stay, move(dx), end(go) } or nothing. dir is 1 for "next" (finger moves left) and -1 for "previous". */
function slider(root, begin) {
  let a = null, g = null, raf = 0;
  const end = ok => { const m = g; a = null; g = null; cancelAnimationFrame(raf); if (m) m.end(ok && !m.stay); };
  root.addEventListener('touchstart', e => { if (g) return end(false); rushed?.(); const t = e.touches[0]; a = e.touches.length === 1 && !sideways(e.target, root) ? { x: t.clientX, y: t.clientY, el: e.target, p: [[e.timeStamp, t.clientX]] } : null; }, { passive: true });
  root.addEventListener('touchmove', e => {
    if (!a) return; const t = e.touches[0], x = t.clientX - a.x, y = t.clientY - a.y;
    if (!g) {
      if (Math.abs(x) < 9 && Math.abs(y) < 9) return;
      if (Math.abs(x) < Math.abs(y) * 1.2 || !e.cancelable || String(getSelection())) { a = null; return; }
      a.dir = x < 0 ? 1 : -1; g = begin(a.el, a.dir); if (!g) { a = null; return; } a.x += x < 0 ? -9 : 9; S.sliding = true;
    }
    e.preventDefault(); a.p.push([e.timeStamp, t.clientX]); if (a.p.length > 6) a.p.shift(); a.dx = a.dir > 0 ? Math.min(0, t.clientX - a.x) : Math.max(0, t.clientX - a.x); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (g && a) g.move(g.stay ? a.dx * .2 : a.dx); });
  }, { passive: false });
  root.addEventListener('touchend', () => { if (!g) { a = null; return; } const p = a.p, l = p.at(-1), f = p.find(q => l[0] - q[0] < 110) || p[0], v = (l[1] - f[1]) / Math.max(12, l[0] - f[0]) * -a.dir, d = Math.abs(a.dx || 0); end(v > -.15 && (d > g.w * .3 || (v > .35 && d > 18))); }, { passive: true });
  root.addEventListener('touchcancel', () => end(false), { passive: true });
}
/* two panes side by side: the one on screen, and the one the finger is pulling in */
function pull(box, view, dir, html, o) {
  const w = box.clientWidth; let p = null; if (html != null) { p = document.createElement('div'); p.className = 'pk'; p.inert = true; p.style.top = o.top + 'px'; p.style.transform = px(dir * w); p.innerHTML = html; box.append(p); o.show?.(p); }
  view.style.transition = 'none';
  return { w, stay: !p, move(x) { view.style.transform = px(x); if (p) { p.style.transform = px(x + dir * w); o.at?.(-x / w); } },
    end(go) { const l = [[view, go ? px(-dir * w) : px(0)]]; if (p) l.push([p, go ? px(0) : px(dir * w)]); o.at?.(go ? dir : 0, true); settle(l, go ? 220 : 180, () => { p?.remove(); if (go) o.done(p); else if (owed) redraw(); }); } };
}
/* a whole panel that leaves the screen when it is pushed far enough */
function push(el, axis, sign, done) {
  const w = axis === 'x' ? el.offsetWidth : el.offsetHeight, at = x => axis === 'x' ? px(x) : `translate3d(0,${x.toFixed(1)}px,0)`; el.style.transition = 'none';
  return { w, move(x) { el.style.transform = at(x); }, end(go) { if (go) { el.style.transition = calm() ? 'none' : `transform 190ms ${EASE}`; el.style.transform = at(sign * w); setTimeout(() => { S.sliding = false; done(); }, calm() ? 0 : 190); } else settle([[el, at(0)]], 180, () => { if (owed) redraw(); }); } };
}
/* a tap on a tab slides the new page in from its side */
function enter(el, dir) { if (dir && !calm()) el.animate?.([{ transform: `translateX(${dir * 34}px)`, opacity: .25 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: EASE }); }

/* ---------- pages ---------- */
const mark = (el, i, slow) => { el.style.setProperty('--i', i); el.classList.toggle('drag', !slow); };
function pageNear(dir) { const i = TABS.findIndex(t => t[0] === page()); if (i < 0) return dir < 0 ? [S.lastTab || 'today', -1] : null; const n = TABS[i + dir]; return n ? [n[0], i] : null; }
slider($('main'), (t, dir) => {
  if (!S.ready || item()) return null; const r = S.rev && page() === 'review';
  if (r) { const c = $('.fc'); if (!c || !t.closest('.fc')) return null; const show = S.rev.show, w = innerWidth; c.style.transition = 'none'; return { w: show ? w : w * .4, move(x) { c.style.transform = `translate3d(${(show ? x : x * .35).toFixed(1)}px,0,0) rotate(${show ? (x / w * 7).toFixed(2) : 0}deg)`; c.dataset.go = show && Math.abs(x) > w * .12 ? x > 0 ? 'y' : 'n' : ''; }, end(go) { c.dataset.go = ''; if (!go || !show) { settle([[c, px(0)]], 170, () => { if (go) ACT.show(); }); return; } settle([[c, `translate3d(${-dir * w * 1.15}px,0,0) rotate(${-dir * 9}deg)`]], 190, () => ACT.grade(dir < 0 ? 3 : 1)); } }; }
  if (S.quiz && page() === 'review') return null; const n = pageNear(dir), v = $('#view');
  if (!n && dir < 0) return { w: 200, move() {}, end(go) { S.sliding = false; if (go) openMenu(); } };
  return pull($('main'), v, dir, n ? PAGE[n[0]]() : null, { top: v.offsetTop + scrollY - (n ? S.at[n[0]] || 0 : 0), at: (f, slow) => { if (n && n[1] >= 0) mark($('#bar'), n[1] + f, slow); }, done: () => { S.slid = true; go(n[0]); nav(); } });
});

/* ---------- lesson steps, topic tabs, and closing a full page ---------- */
slider($('#ed'), (t, dir) => {
  const it = item(), n = S.tabs, b = $('#ed-b'); if (!it || t.closest('#ed-f')) return null; const i = n ? n.list.findIndex(x => x[0] === n.v) : -1, to = n && n.list[i + dir];
  if (to && !to[3]) return pull(b, $('#ed-v'), dir, OPEN[it.k](it.id, to[0]).b, { top: b.scrollTop, at: (f, slow) => { const e = $('#ed-n .tabs'); if (e) mark(e, i + f, slow); }, done: () => run(n.act, [to[0]]) });
  if (dir < 0) { if (stale) drawView(); return push($('#ed'), 'x', 1, () => back()); }
  return pull(b, $('#ed-v'), dir, null, { top: 0 });
});

/* ---------- slides in Watch ---------- */
slider($('#play'), (t, dir) => { const k = PL.f[Math.min(PL.i, PL.f.length - 1)].s + dir, s = PL.s[k], v = $('#pl-v'); return pull($('#pl-b'), v, dir, s ? `<div class="pv">${slideHtml(s)}</div>` : null, { top: 0, done: () => ACT.pl(dir) }); });

/* ---------- sheets follow the finger down, the menu follows it to the left ---------- */
slider($('#dr'), (t, dir) => dir > 0 ? push($('#dr'), 'x', -1, () => $('#dr').close()) : null);
for (const id of ['mg', 'ask', 'play']) {
  const d = document.getElementById(id); let a = null, g = null;
  d.addEventListener('touchstart', e => { const t = e.touches[0], sc = e.target.closest('.eb'); a = e.touches.length === 1 && (e.target.closest('.eh') || (id === 'mg' && !e.target.matches('input,textarea') && (!sc || sc.scrollTop <= 0))) ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null; g = null; }, { passive: true });
  d.addEventListener('touchmove', e => { if (!a) return; const t = e.touches[0], y = t.clientY - a.y, x = t.clientX - a.x; if (!g) { if (Math.abs(x) < 9 && Math.abs(y) < 9) return; if (y < Math.abs(x) * 1.2 || !e.cancelable) { a = null; return; } g = push(d, 'y', 1, () => d.close()); S.sliding = true; } e.preventDefault(); a.d = Math.max(0, y); g.move(a.d); }, { passive: false });
  const end = e => { if (g) g.end(e.type === 'touchend' && (a.d > 110 || (a.d > 30 && a.d / Math.max(1, e.timeStamp - a.t) > .45))); a = g = null; }; d.addEventListener('touchend', end, { passive: true }); d.addEventListener('touchcancel', end, { passive: true });
}
for (const d of $$('dialog')) d.addEventListener('close', () => { S.sliding = false; setTimeout(() => { if (!d.open) { d.style.transition = ''; d.style.transform = ''; } }, 230); });
