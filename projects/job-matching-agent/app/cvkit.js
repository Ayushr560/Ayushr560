/* Draws a CV in the owner's own two-column layout, as a PDF of exactly one A4 page.
   cv = { name, contact: {email, phone, linkedin}, summary,
          side: [{ heading, items: [text] } | { heading, blocks: [{ title, lines: [text] }] }],
          sections: [{ heading, blocks: [{ title, sub, dates, bullets: [text] }] }] }
   **words** in a bullet are printed bold. The size is chosen so that one A4 page is full. */
window.CVKit = (() => {
  const W = 595.28, H = 841.89, SW = 169, BLUE = [42, 130, 216], MX = 180, MR = 583, BOT = 829, SX = 11, SR = 163;
  /* widths are measured once for each word and font, at size 1, because they grow evenly with the size */
  let M = null, P = null, CF = '', CZ = 1; const TW = new Map(), pick = (f, z) => { CF = f; CZ = z; }, tw = s => { const q = CF + s; let w = TW.get(q); if (w === undefined && P) { const f = '100px CV' + CF; if (P.font !== f) P.font = f; w = P.measureText(s).width / 100; TW.set(q, w); } if (w === undefined) { M.setFont(CF); M.setFontSize(100); w = M.getTextWidth(s) / 100; TW.set(q, w); } return w * CZ; };
  const arr = v => Array.isArray(v) ? v.filter(Boolean) : [], str = v => String(v ?? '').replace(/₹\s?/g, 'INR ').replace(/[\u2011\u2010]/g, '-').replace(/\u00a0/g, ' ').trim();
  const plain = s => str(s).replace(/\*\*/g, '');
  const words = s => { const out = []; let b = false, open = false; for (const part of str(s).replace(/\b(INR|top|CAT|JEE) (?=[\d])/g, '$1\u0001').replace(/(\d\+?) (?=(mn|bn|hours|percentile)\b)/g, '$1\u0001').split('**')) { let i = 0; for (const w of part.split(/\s+/)) { if (w) out.push({ w: w.replace(/\u0001/g, ' '), b, glue: i === 0 && open && !/^\s/.test(part) && out.length > 0 }); i++; } b = !b; open = part ? !/\s$/.test(part) : open; } return out; };
  /* older CVs keep contact as one line and have no side column */
  function shape(cv, base) {
    const c = typeof cv.contact === 'object' && cv.contact ? cv.contact : null, line = String(c ? '' : cv.contact || ''), find = r => (line.match(r) || [''])[0];
    const contact = c || { email: find(/[\w.+-]+@[\w.-]+\w/), phone: find(/\+?\d[\d ()-]{8,}\d/), linkedin: find(/(www\.)?linkedin[^\s|,]*/i) };
    let side = arr(cv.side); if (!side.length) side = [...arr(base?.side).filter(s => /educat/i.test(s.heading)), ...(arr(cv.skills).length ? [{ heading: 'Skills', items: arr(cv.skills) }] : []), ...arr(base?.side).filter(s => !/educat|skill/i.test(s.heading))];
    const hasEd = side.some(s => /educat/i.test(s.heading));
    return { name: str(cv.name), contact, summary: str(cv.summary), side, sections: arr(cv.sections).filter(s => !(hasEd && /^education/i.test(s.heading))) };
  }
  function layout(doc, cv, photo, k, gap, sk, sgap, dry) {
    const font = (f, z, c) => { pick(f, z); if (!dry) { doc.setFont(f); doc.setFontSize(z); doc.setTextColor(...c); } }, INK = [36, 29, 25], GREY = [115, 115, 115];
    const text = (s, x, y, o) => { if (!dry) doc.text(s, x, y, o); };
    /* a paragraph that spills one short word is set a touch smaller, so the word fits */
    function flow(s, x, right, y, z, lh, col, o = {}) {
      const count = q => { let n = 1, wd = 0; for (const t of words(s)) { font(t.b || o.bold ? 'B' : 'R', q, col); const w = tw(t.w), g = wd && !t.glue ? q * .25 : 0; if (wd && wd + g + w > right - x) { n++; wd = w; } else wd += g + w; } return n; };
      if (!o.just) for (const m of [.98, .96, .94]) if (count(z * m) < count(z)) { z *= m; break; }
      const ws = words(s); let line = [], wd = 0; font('R', z, col); const sp = tw(' ');
      const out = last => { let cx = x; const free = right - x - wd, n = line.filter((q, i) => i && !q.glue).length, ex = o.just && !last && n ? Math.min(free / n, 3) : 0; let run = '', rb = null, rx = x; const flush = () => { if (run) { font(rb ? 'B' : 'R', z, col); text(run, rx, y); } run = ''; };
        line.forEach((q, i) => { const s1 = i && !q.glue ? sp + ex : 0; if (q.b !== rb || ex) { flush(); cx += s1; rx = cx; rb = q.b; run = q.w; } else run += (s1 ? ' ' : '') + q.w, cx += s1; font(q.b ? 'B' : 'R', z, col); cx += tw(q.w); }); flush(); y += lh; line = []; wd = 0; };
      for (const q of ws) { font(q.b || o.bold ? 'B' : 'R', z, col); if (o.bold) q.b = true; const ww = tw(q.w), s1 = line.length && !q.glue ? sp : 0; if (line.length && wd + s1 + ww > right - x) { if (q.glue && line.length > 1) { const pv = line.pop(); font(pv.b ? 'B' : 'R', z, col); const pw = tw(pv.w); wd -= pw + sp; out(false); wd = pw + ww; line = [pv, q]; } else { out(false); q.glue = false; wd = ww; line = [q]; } } else { wd += s1 + ww; line.push(q); } }
      if (line.length) out(true); return y;
    }
    const rule = (x1, x2, y, c, w) => { if (!dry) { doc.setDrawColor(...c); doc.setLineWidth(w); doc.line(x1, y, x2, y); } };
    const dot = (x, y, c, r) => { if (!dry) { doc.setFillColor(...c); doc.circle(x, y, r, 'F'); } };
    /* side column */
    if (!dry) { doc.setFillColor(...BLUE); doc.rect(0, 0, SW, H, 'F'); }
    const WHITE = [255, 255, 255]; let y = 24; const pr = 58;
    if (photo) { if (!dry) { doc.setFillColor(...WHITE); doc.circle(SW / 2, 13 + pr + 2, pr + 2, 'F'); doc.addImage(photo, 'PNG', SW / 2 - pr, 15, pr * 2, pr * 2, 'ph', 'FAST'); } y = 15 + pr * 2 + 22; } else y = 44;
    font('N', 19, WHITE); let nz = 19; while (tw(cv.name) > SW - 16 && nz > 11) font('N', --nz, WHITE); text(cv.name, SW / 2, y, { align: 'center' }); y += 6;
    const sz = 8.1 * sk, sl = 12 * sk, sh = t => { y += 13 * sgap + 9; font('B', 11.6, WHITE); text(plain(t), SX, y); y += 6.5; rule(0, SW, y, WHITE, .7); y += 13.5; };
    sh('Contact'); for (const v of [cv.contact.email, cv.contact.phone, cv.contact.linkedin]) if (v) { let z = sz; font('R', z, WHITE); while (tw(str(v)) > SR - SX && z > 5.5) font('R', z -= .2, WHITE); text(str(v), SX, y); y += sl + 1.5; }
    y -= sl - 2;
    for (const s of cv.side) { sh(s.heading);
      if (arr(s.blocks).length) for (const b of s.blocks) { y = flow(plain(b.title), SX, SR, y, 9 * sk, 12.2 * sk, WHITE, { bold: true }); for (const l of arr(b.lines)) y = flow(plain(l), SX, SR, y, sz, sl, WHITE); y += 3.5; }
      else for (const i of arr(s.items)) { dot(SX + 2.5, y - sz * .33, WHITE, 1.05); y = flow(plain(i), SX + 10, SR, y, sz, sl, WHITE); }
      y -= sl - 2; }
    const sideEnd = y + sl - 9;
    /* main column */
    const z = 8 * k, lh = 11.7 * k; y = 18; let first = true;
    const mh = t => { if (!first) y += 9 * gap + 13; first = false; font('B', 14 * Math.min(1, k * .97 + .03), BLUE); text(plain(t), MX - 1, y); y += 5; rule(MX - 1, MR + 2, y, [70, 70, 70], .6); y += lh * .98; };
    if (cv.summary) { mh('Profile'); y = flow(cv.summary, MX, MR, y, z, lh, [70, 70, 70], { just: true }) - lh; }
    for (const s of cv.sections) { mh(s.heading); let n = 0; const flat = arr(s.blocks).every(b => !b.title);
      for (const b of arr(s.blocks)) { const big = !!b.sub; if (n++) y += (big ? 5 : 2) * gap; const dates = plain(b.dates);
        if (b.title) { let r = MR; if (dates) { font('R', z * .95, GREY); r = MR - tw('(' + dates + ')') - 8; text('(' + dates + ')', MR, y, { align: 'right' }); } y = flow(plain(b.title), MX, r, y, big ? z * 1.22 : z, big ? lh * 1.08 : lh, big ? [0, 0, 0] : INK, { bold: true }); }
        if (b.sub) y = flow(plain(b.sub), MX, MR, y, z * 1.08, lh * 1.06, GREY);
        const ix = flat ? MX + 13 : MX + 14; for (const t of arr(b.bullets)) { dot(ix - 7, y - z * .33, INK, 1.25); y = flow(t, ix, MR, y, z, lh, INK); } }
      y -= lh; }
    return { main: y + 2, side: sideEnd };
  }
  const meter = jsPDF => { if (!P) M ||= start(jsPDF); };
  function start(jsPDF) { const d = new jsPDF({ unit: 'pt', format: 'a4', compress: true }); for (const f of ['R', 'B', 'N']) { d.addFileToVFS(f + '.ttf', window.CVFONT[f]); d.addFont(f + '.ttf', f, 'normal'); } return d; }
  function fit(doc, cv, photo) {
    const at = (k, g, sk, sg) => layout(doc, cv, photo, k, g, sk, sg, true), seek = (lo, hi, ok) => { if (!ok(lo)) return lo; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; ok(m) ? lo = m : hi = m; } return lo; };
    const k = seek(.8, 1.085, v => at(v, .75, 1, 1).main <= BOT), over = at(k, .75, 1, 1).main > BOT + 1, g = seek(.75, 3.2, v => at(k, v, 1, 1).main <= BOT);
    const sk = seek(.85, 1.1, v => at(1, 1, v, .7).side <= BOT), sg = seek(.7, 4, v => at(1, 1, sk, v).side <= BOT), end = at(k, g, sk, sg);
    return { k, g, sk, sg, over, size: 8 * k, full: end.main / BOT, sideFull: end.side / BOT };
  }
  /* least important first: the last bullet of the longest late block goes when the page would be too small to read */
  function trim(doc, cv, photo, min = .92) { let f = fit(doc, cv, photo), cut = []; while ((f.over || f.k < min) && cut.length < 14) { let hit = null; for (const s of [...cv.sections].reverse()) { const b = [...arr(s.blocks)].reverse().find(q => arr(q.bullets).length > 1); if (b) { hit = b; break; } } if (!hit) break; cut.push(hit.bullets.pop()); f = fit(doc, cv, photo); } return { ...f, cut }; }
  const copy = o => JSON.parse(JSON.stringify(o));
  function pdf(jsPDF, cv0, photo, base, on) { meter(jsPDF); const cv = copy(shape(cv0, base)), doc = on || start(jsPDF), f = trim(doc, cv, photo); layout(doc, cv, photo, f.k, f.g, f.sk, f.sg, false); doc.setProperties({ title: cv.name + ' CV', author: cv.name }); return { doc, cv, ...f }; }

  /* the master CV: every detail, on as many pages as it needs. Page one has the blue side column, the pages after it use the full width */
  function master(jsPDF, cv0, photo, on) {
    meter(jsPDF); const cv = copy(shape(cv0)), doc = on || start(jsPDF), f = fit(doc, { ...cv, summary: '', sections: [] }, photo), INK = [36, 29, 25], GREY = [105, 105, 105], Z = 9, LH = 13.2, END = 806; layout(doc, { ...cv, summary: '', sections: [] }, photo, 1, 1, Math.min(1.05, f.sk), Math.min(1.6, f.sg), false);
    let x = MX, r = MR, y = 26, page = 1; const set = (b, z, c) => { pick(b ? 'B' : 'R', z); doc.setFont(b ? 'B' : 'R'); doc.setFontSize(z); doc.setTextColor(...c); };
    const next = () => { doc.addPage(); page++; x = 40; r = W - 40; doc.setFillColor(...BLUE); doc.rect(0, 0, W, 26, 'F'); set(true, 10, [255, 255, 255]); doc.text(cv.name, 40, 17); y = 54; };
    const wrap = (s, wd, z, bold) => { const out = [[]]; let n = 0; for (const t of words(s)) { set(t.b || bold, z, INK); const w = tw(t.w), sp = n && !t.glue ? z * .25 : 0; if (n && n + sp + w > wd) { out.push([]); n = w; out.at(-1).push({ ...t, x: 0, b: t.b || bold }); } else { out.at(-1).push({ ...t, x: n + sp, b: t.b || bold }); n += sp + w; } } return out; };
    const draw = (ls, x0, z, lh, c) => { for (const l of ls) { for (const t of l) { set(t.b, z, c); doc.text(t.w, x0 + t.x, y); } y += lh; } };
    const room = h => { if (y + h > END) next(); };
    const head = (t, h) => { room(34 + h); y += y > 60 ? 12 : 0; set(true, 14, BLUE); doc.text(plain(t), x, y); y += 5; doc.setDrawColor(70, 70, 70); doc.setLineWidth(.6); doc.line(x, y, r, y); y += 14; };
    if (cv.summary) { head('Profile', 40); draw(wrap(cv.summary, r - x, Z, false), x, Z, LH, GREY); }
    for (const s of cv.sections) { head(s.heading, 44); for (const [bi, b] of arr(s.blocks).entries()) { const big = !!b.sub, tz = big ? 10.6 : Z + .4, dates = plain(b.dates), m = () => { set(false, 8.6, GREY); const dw = dates ? tw(dates) + 12 : 0; return { t: wrap(plain(b.title), r - x - dw, tz, true), s: b.sub ? wrap(plain(b.sub), r - x, Z + .4, false) : [], f: arr(b.bullets)[0] ? wrap(b.bullets[0], r - x - 13, Z, false) : [] }; };
        let q = m(); const h = (q.t.length + q.s.length + q.f.length) * LH; if (y + h > END) { next(); q = m(); } else if (bi) y += big ? 6 : 3; if (dates) { set(false, 8.6, GREY); doc.text(dates, r, y, { align: 'right' }); } draw(q.t, x, tz, LH, big ? [0, 0, 0] : INK); draw(q.s, x, Z + .4, LH, GREY);
        for (const t of arr(b.bullets)) { let l = wrap(t, r - x - 13, Z, false); if (y + (l.length - 1) * LH > END) { next(); l = wrap(t, r - x - 13, Z, false); } doc.setFillColor(...INK); doc.circle(x + 5, y - 3, 1.2, 'F'); draw(l, x + 13, Z, LH, INK); } } }
    for (let i = 2; i <= page; i++) { doc.setPage(i); set(false, 8.6, [255, 255, 255]); doc.text(`Master CV, page ${i} of ${page}`, W - 40, 17, { align: 'right' }); } doc.setProperties({ title: cv.name + ' master CV', author: cv.name }); return { doc, cv, pages: page };
  }
  const check = (jsPDF, cv0, photo, base) => { meter(jsPDF); return trim(null, copy(shape(cv0, base)), photo).cut; };
  /* the same drawing calls, on canvases instead of a PDF */
  let faces = null;
  const fonts = () => faces ||= Promise.all(['R', 'B', 'N'].map(async f => { const x = new FontFace('CV' + f, Uint8Array.from(atob(window.CVFONT[f]), c => c.charCodeAt(0))); await x.load(); document.fonts.add(x); })).then(() => { const x = document.createElement('canvas').getContext('2d'); x.fontKerning = 'none'; x.textRendering = 'geometricPrecision'; P = x; }).catch(e => { faces = null; throw e; });
  async function show(jsPDF, cv, img, base, wide, isMaster) {
    await fonts(); const s = wide / W, out = []; let x = null, f = 'R', z = 8; const rgb = (r, g, b) => `rgb(${r},${g},${b})`, use = i => { x = out[i - 1].getContext('2d'); x.font = z + 'px CV' + f; };
    const doc = { addPage() { const c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(H * s); out.push(c); const g = c.getContext('2d'); g.scale(s, s); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fontKerning = 'none'; g.textRendering = 'geometricPrecision'; use(out.length); }, setPage: use, setProperties() {}, setFont(v) { f = v; x.font = z + 'px CV' + f; }, setFontSize(v) { z = v; x.font = z + 'px CV' + f; }, setTextColor(...c) { doc.ink = rgb(...c); }, setFillColor(...c) { doc.fill = rgb(...c); }, setDrawColor(...c) { x.strokeStyle = rgb(...c); }, setLineWidth(v) { x.lineWidth = v; }, line(a, b, c, d) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }, rect(a, b, c, d) { x.fillStyle = doc.fill; x.fillRect(a, b, c, d); }, circle(a, b, r) { x.fillStyle = doc.fill; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }, addImage(i, t, a, b, w, h) { x.drawImage(i, a, b, w, h); }, text(t, a, b, o) { x.fillStyle = doc.ink; x.textAlign = o?.align || 'left'; x.fillText(t, a, b); } };
    doc.addPage(); isMaster ? master(jsPDF, cv, img, doc) : pdf(jsPDF, cv, img, base, doc); return out;
  }
  const text = (cv0, base) => { const c = shape(cv0, base), u = t => plain(t).toUpperCase(); return [c.name, [c.contact.email, c.contact.phone, c.contact.linkedin].filter(Boolean).join(' | '), c.summary && 'PROFILE\n' + plain(c.summary), ...c.sections.map(s => u(s.heading) + '\n' + arr(s.blocks).map(b => [[b.title, b.sub, b.dates].filter(Boolean).map(plain).join(' | '), ...arr(b.bullets).map(x => '• ' + plain(x))].filter(Boolean).join('\n')).join('\n\n')), ...c.side.map(s => u(s.heading) + '\n' + (arr(s.blocks).length ? s.blocks.map(b => [b.title, ...arr(b.lines)].map(plain).join('\n')).join('\n\n') : arr(s.items).map(plain).join(', ')))].filter(Boolean).join('\n\n'); };
  return { pdf, master, show, check, fonts, text, shape };
})();
