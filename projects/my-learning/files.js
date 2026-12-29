/* My Learning, file reader: opens a file on the phone itself and turns it into plain text in short parts. Loaded only when a file is added. */
const stop = say => Object.assign(new Error(say), { say });
const clean = t => String(t || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/\u00ad/g, '').replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ').replace(/[ \t]+/g, ' ').trim();
const base = n => String(n || 'File').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'File';
const MAX = 3e6; /* characters kept from one file: about 1,500 book pages */

/* ---------- zip: Word, PowerPoint, Excel and EPUB files are all zip files inside ---------- */
async function unzip(buf) {
  const v = new DataView(buf), n = buf.byteLength, files = new Map(); let e = n - 22; const lo = Math.max(0, n - 65558);
  while (e >= lo && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < lo) throw stop('This file is damaged or did not download fully. Download it again and try once more.');
  let at = v.getUint32(e + 16, true); const count = v.getUint16(e + 10, true);
  for (let i = 0; i < count && at + 46 <= n && v.getUint32(at, true) === 0x02014b50; i++) {
    const nl = v.getUint16(at + 28, true), f = { flag: v.getUint16(at + 8, true), way: v.getUint16(at + 10, true), size: v.getUint32(at + 20, true), raw: v.getUint32(at + 24, true), off: v.getUint32(at + 42, true) };
    files.set(new TextDecoder().decode(new Uint8Array(buf, at + 46, nl)).replace(/\\/g, '/'), f); at += 46 + nl + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  const bytes = async name => {
    const f = files.get(name); if (!f) return null; if (f.flag & 1) throw stop('This file has a password. Save a copy without it and add that.'); if (f.raw > 2e8) throw stop('This file is too large to open on a phone.');
    const s = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true), d = new Uint8Array(buf, s, f.size); if (f.way === 0) return d;
    if (f.way !== 8 || !self.DecompressionStream) throw stop('This browser cannot open this kind of file. Update the Claude app or Chrome and try again.');
    return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  };
  const text = async name => { const b = await bytes(name); return b ? decode(b) : ''; };
  return { names: [...files.keys()], has: x => files.has(x), size: x => files.get(x)?.raw || 0, bytes, text, xml: async name => { const t = await text(name); return t ? xml(t) : null; } };
}
function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
const xml = t => new DOMParser().parseFromString(t, 'application/xml');
const all = (n, name) => n ? [...n.getElementsByTagNameNS('*', name)] : [], one = (n, name) => n ? n.getElementsByTagNameNS('*', name)[0] : undefined;
const at = (n, name) => { if (!n) return ''; for (const a of n.attributes) if (a.localName === name) return a.value; return ''; };
/* where a file inside the zip points to */
function join(from, to) { if (to.startsWith('/')) return to.slice(1); const a = from.split('/').slice(0, -1); for (const p of to.split('/')) p === '..' ? a.pop() : p !== '.' && a.push(p); return a.join('/'); }
async function rels(z, part) { const p = part.split('/'), d = await z.xml([...p.slice(0, -1), '_rels', p.at(-1) + '.rels'].join('/')), m = new Map(); for (const r of all(d, 'Relationship')) m.set(at(r, 'Id'), { type: at(r, 'Type').split('/').pop(), to: at(r, 'TargetMode') === 'External' ? '' : join(part, at(r, 'Target')) }); return m; }
const about = async z => { const d = await z.xml('docProps/core.xml'), t = clean(one(d, 'title')?.textContent), by = clean(one(d, 'creator')?.textContent); return { t: /^(untitled|document\d*|presentation\d*|powerpoint presentation|title|book\d*|microsoft word.*|slide 1)$/i.test(t) || t.length < 4 ? '' : t.slice(0, 140), by: /^(user|admin|administrator|owner|hp|dell|lenovo|windows user|unknown|python-docx|openpyxl|python-pptx|steve canny|author|\S*@\S*)$/i.test(by) ? '' : by.slice(0, 80) }; };

/* ---------- parts: a long text is cut where its own headings are, into sittings of about 10 to 15 minutes ---------- */
const SIT = 11000, BIG = 17000, SMALL = 2200;
const isH = s => /^(#{1,6})\s/.exec(s)?.[1].length || 0, unH = s => s.replace(/^#{1,6}\s+/, '').trim();
const size = l => l.reduce((a, b) => a + b.s.length + 2, 0);
const short = t => t.length > 96 ? t.slice(0, 94).replace(/\s\S*$/, '') + '…' : t;
/* blocks: [{ s: 'text or # heading', p: page }]; given: sections already known, such as the chapters of an e-book */
export function cut(blocks, name, given) {
  let secs = given;
  if (!secs) {
    const total = size(blocks); if (total < 9000) secs = [{ t: '', l: blocks }];
    else {
      let lv = 0; for (let L = 1; L <= 4; L++) { const n = blocks.filter(b => { const h = isH(b.s); return h && h <= L; }).length; if (n >= 2) { lv = L; if (total / n <= 24000) break; } }
      secs = []; let c = { t: '', l: [] }; for (const b of blocks) { const h = isH(b.s); if (h && h <= lv) { if (c.l.length) secs.push(c); c = { t: unH(b.s), l: [b] }; } else c.l.push(b); } if (c.l.length) secs.push(c);
    }
  }
  /* very short sections join the next one */
  const m = []; for (const s of secs) { const p = m.at(-1); if (p && p.open && size(p.l) + size(s.l) < BIG) { p.l = [...p.l, ...s.l]; if (s.t) p.ts.push(s.t); } else m.push({ l: s.l, ts: s.t ? [s.t] : [], given: !!given }); const q = m.at(-1); q.open = size(q.l) < (given ? 700 : SMALL); }
  if (m.length > 1 && m.at(-1).open) { const z = m.pop(), q = m.at(-1); q.l = [...q.l, ...z.l]; q.ts.push(...z.ts); }
  const out = [];
  for (const s of m) {
    const T = s.ts.length > 2 ? `${s.ts[0]} to ${s.ts.at(-1)}` : s.ts.join(', '), len = size(s.l), k = len > BIG ? Math.round(len / SIT) : 1, want = len / k; let c = [], n = 0, i = 1;
    const flush = () => { if (!c.length) return; const pg = c.filter(b => b.p); out.push({ t: T ? short(T) : '', k, i, x: c.map(b => b.s).join('\n\n'), ...(pg.length ? { p: [pg[0].p, pg.at(-1).p] } : {}) }); i++; c = []; n = 0; };
    for (const b of s.l.flatMap(b => b.s.length > BIG ? pieces(b.s, 5000).map(s => ({ ...b, s })) : [b])) { if (n && i < k && (n + b.s.length / 2 > want || (n > want * .8 && isH(b.s)))) flush(); c.push(b); n += b.s.length + 2; } flush();
  }
  const bare = out.filter(p => !p.t).length;
  return out.map((p, i) => { const own = p.t || (out.length === 1 ? name || 'The text' : p.p ? (p.p[0] === p.p[1] ? `Page ${p.p[0]}` : `Pages ${p.p[0]} to ${p.p[1]}`) : bare === out.length || p.k > 1 ? `Part ${i + 1}` : 'Beginning'); return { t: p.t && p.k > 1 ? `${own} (${p.i} of ${p.k})` : own, x: p.x, ...(p.p ? { p: p.p } : {}) }; });
}
const pieces = (s, n) => { const o = []; while (s.length > n * 1.3) { let i = s.lastIndexOf('. ', n); if (i < n * .5) i = s.lastIndexOf(' ', n); if (i < n * .5) i = n; o.push(s.slice(0, i + 1).trim()); s = s.slice(i + 1); } if (s.trim()) o.push(s.trim()); return o; };
function limit(blocks) { let n = 0; for (let i = 0; i < blocks.length; i++) if ((n += blocks[i].s.length) > MAX) return { l: blocks.slice(0, i), cut: true }; return { l: blocks, cut: false }; }
const cell = t => clean(t).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '/');

/* ---------- Word ---------- */
async function word(z, name) {
  const st = await z.xml('word/styles.xml'), lv = {}; for (const s of all(st, 'style')) { const id = at(s, 'styleId'), nm = at(one(s, 'name'), 'val').toLowerCase(), m = /^heading\s*(\d)/.exec(nm), o = one(s, 'outlineLvl'); lv[id] = m ? +m[1] : nm === 'title' ? 1 : o && +at(o, 'val') < 6 ? +at(o, 'val') + 1 : 0; }
  const d = await z.xml('word/document.xml'), body = one(d, 'body'); if (!body) throw stop('This Word file could not be read. Save it again and retry.'); const out = [];
  const words = p => { let s = ''; const w = n => { for (const c of n.childNodes) { if (c.nodeType !== 1) continue; const k = c.localName; if (k === 't') s += c.textContent; else if (k === 'tab') s += ' '; else if (k === 'br' || k === 'cr') s += '\n'; else if (k !== 'Fallback' && k !== 'del' && k !== 'pPr' && k !== 'rPr' && k !== 'instrText' && !(k === 'p' && c !== p && n.localName !== 'txbxContent')) w(c); } }; w(p); return s; };
  const para = p => {
    const t = clean(words(p).replace(/\n{2,}/g, '\n')); if (!t) return; const pr = [...p.children].find(c => c.localName === 'pPr'), h = lv[at(one(pr, 'pStyle'), 'val')] || (one(pr, 'outlineLvl') ? +at(one(pr, 'outlineLvl'), 'val') + 1 : 0);
    if (h && h < 7 && t.length < 200) { out.push({ s: '#'.repeat(Math.min(h, 4)) + ' ' + t.replace(/\n/g, ' ') }); return; }
    if (one(pr, 'numPr')) { out.push({ s: '- ' + t.replace(/\n/g, ' ') }); return; }
    const rs = all(p, 'r').filter(r => clean(r.textContent)); if (t.length < 90 && !/[.,;:]$/.test(t) && rs.length && rs.every(r => { const b = one(one(r, 'rPr'), 'b'); return b && !/^(0|false)$/.test(at(b, 'val')); })) { out.push({ s: '### ' + t.replace(/\n/g, ' ') }); return; }
    out.push(...t.split('\n').filter(x => x.trim()).map(s => ({ s: s.trim() })));
  };
  const walk = n => { for (const c of n.children) { const k = c.localName; if (k === 'p') para(c); else if (k === 'tbl') { const R = [...c.children].filter(x => x.localName === 'tr').map(r => [...r.children].filter(x => x.localName === 'tc').map(x => cell(all(x, 't').map(y => y.textContent).join(' ')))).filter(r => r.some(Boolean)); if (R.length) out.push({ s: R.map(r => r.join(' | ')).join('\n') }); } else if (k === 'sdt') { const s = one(c, 'sdtContent'); if (s) walk(s); } else if (k === 'ins' || k === 'customXml') walk(c); } }; walk(body);
  const a = await about(z), head = out.find(b => isH(b.s) === 1), b = limit(out), T = a.t || (head ? unH(head.s) : '') || base(name), n = size(b.l), pics = n < 200 ? await media(z, 'word/media/') : [];
  if (n < 40 && !pics.length) throw stop('There is no text in this Word file.'); return { kind: 'doc', t: T.slice(0, 140), by: a.by, parts: n < 40 ? [] : cut(b.l, 'The text'), pics, cut: b.cut };
}
const PIC = /\.(png|jpe?g|webp|gif|bmp)$/i;
async function media(z, dir, max = 8) { const l = z.names.filter(x => x.startsWith(dir) && PIC.test(x) && z.size(x) > 8000).sort((a, b) => z.size(b) - z.size(a)).slice(0, max), o = []; for (const n of l) o.push(new Blob([await z.bytes(n)], { type: 'image/' + n.split('.').pop().toLowerCase().replace('jpg', 'jpeg') })); return o; }

/* ---------- PowerPoint: every slide with its notes, tables and charts ---------- */
async function slides(z, name, step) {
  const P = 'ppt/presentation.xml', d = await z.xml(P), R = await rels(z, P), ids = all(one(d, 'sldIdLst'), 'sldId').map(s => { for (const a of s.attributes) if (a.localName === 'id' && a.prefix) return R.get(a.value)?.to; }).filter(x => x && z.has(x)); if (!ids.length) throw stop('No slides were found in this file.');
  const line = p => clean([...p.childNodes].map(r => r.localName === 'br' ? ' ' : r.localName === 'r' || r.localName === 'fld' ? one(r, 't')?.textContent || '' : '').join('')), S = [];
  for (let i = 0; i < ids.length; i++) {
    if (i % 5 === 0) step(`Slide ${i + 1} of ${ids.length}`); const x = await z.xml(ids[i]), r = await rels(z, ids[i]), body = []; let title = '';
    for (const sp of all(x, 'sp')) { const tb = one(sp, 'txBody'); if (!tb) continue; const ph = at(one(sp, 'ph'), 'type'); if (/^(sldNum|dt|ftr)$/.test(ph)) continue; const L = all(tb, 'p').map(line).filter(Boolean); if (/^(title|ctrTitle)$/.test(ph) && !title) title = L.join(' '); else body.push(...L.map(t => t.length > 180 ? t : '- ' + t)); }
    for (const t of all(x, 'tbl')) { const q = all(t, 'tr').map(tr => all(tr, 'tc').map(c => cell(all(c, 't').map(y => y.textContent).join(' ')))); if (q.length) body.push(q.map(a => a.join(' | ')).join('\n')); }
    let pic = null, note = '';
    for (const { type, to } of r.values()) {
      if (!to || !z.has(to)) continue;
      if (type === 'diagramData') body.push(...all(await z.xml(to), 'pt').map(n => clean(all(n, 't').map(y => y.textContent).join(' '))).filter(Boolean).map(t => '- ' + t));
      else if (type === 'chart') { const c = await z.xml(to), q = all(c, 'ser').slice(0, 6).map(s => { const v = n => all(one(s, n), 'v').map(y => clean(y.textContent)), nm = v('tx')[0] || 'Values', cat = v('cat'), val = v('val'); return val.length ? `Chart, ${nm}: ` + val.slice(0, 24).map((y, k) => `${cat[k] || k + 1} = ${+y ? +(+y).toFixed(2) : y}`).join('; ') : ''; }).filter(Boolean); body.push(...q); }
      else if (type === 'notesSlide') { for (const sp of all(await z.xml(to), 'sp')) if (at(one(sp, 'ph'), 'type') === 'body') note = all(one(sp, 'txBody'), 'p').map(line).filter(Boolean).join(' '); }
      else if (type === 'image' && PIC.test(to) && z.size(to) > 12000 && (!pic || z.size(to) > z.size(pic))) pic = to;
    }
    if (!title && body.length && /^- /.test(body[0]) && body[0].length < 90) title = body.shift().slice(2); const n = (title + body.join(' ') + note).split(/\s+/).filter(Boolean).length;
    S.push({ t: title, s: `## Slide ${i + 1}${title ? ': ' + title : ''}`, l: [...body, ...(note ? ['> ' + note] : [])], pic: n < 14 ? pic : null, n });
  }
  const parts = [], L = []; let c = []; const flush = () => { if (!c.length) return; const a = c[0], b = c.at(-1), nm = c.map(s => s.t).find(t => t && t.length > 3); parts.push({ t: short(`Slide${c.length > 1 ? `s ${a.i} to ${b.i}` : ' ' + a.i}${nm ? ': ' + nm : ''}`), x: c.flatMap(s => [s.s, ...s.l]).join('\n\n') }); c = []; };
  if (S.length <= 14) c = S.map((s, i) => ({ ...s, i: i + 1 })), flush(); else { const per = Math.ceil(S.length / Math.round(S.length / 9)); S.forEach((s, i) => { c.push({ ...s, i: i + 1 }); if (c.length >= per || c.reduce((a, x) => a + x.l.join('').length, 0) > SIT) flush(); }); flush(); }
  for (const s of S.filter(s => s.pic).slice(0, 8)) L.push(new Blob([await z.bytes(s.pic)], { type: 'image/' + s.pic.split('.').pop().toLowerCase().replace('jpg', 'jpeg') }));
  if (parts.length === 1) parts[0].t = 'All slides'; const words = S.reduce((a, s) => a + s.n, 0), a = await about(z); if (words < 8 && !L.length) throw stop('There is no text on these slides.');
  return { kind: 'ppt', t: (a.t || S[0].t || base(name)).slice(0, 140), by: a.by, pages: S.length, parts, pics: L };
}

/* ---------- Excel and CSV: the sums are worked out here, not guessed by Claude ---------- */
const colNo = r => { let n = 0; for (const c of r) { const k = c.charCodeAt(0); if (k < 65) break; n = n * 26 + (k & 31); } return n - 1; }, colAZ = i => (i >= 26 ? colAZ(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
const unx = s => s.replace(/&(lt|gt|quot|apos|amp|#x?[0-9a-f]+);/gi, (m, a) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[a] ?? String.fromCodePoint(/^#x/i.test(a) ? parseInt(a.slice(2), 16) : +a.slice(1))).replace(/_x000D_/g, '');
const iso = (n, d1904) => { const d = new Date(Math.round((n - 25569 + (d1904 ? 1462 : 0)) * 864e5)); return isNaN(d) ? null : d.toISOString().slice(0, 10); };
async function excel(z, name, step) {
  const W = 'xl/workbook.xml', d = await z.xml(W), R = await rels(z, W), old = /^(1|true)$/.test(at(one(d, 'workbookPr'), 'date1904')), strs = [];
  const bare = t => /<\w+:(worksheet|sst|styleSheet)/.test(t.slice(0, 600)) ? t.replace(/<(\/?)\w+:/g, '<$1') : t;
  const ss = bare(await z.text([...R.values()].find(r => r.type === 'sharedStrings')?.to || 'xl/sharedStrings.xml')); for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)) strs.push(unx([...(m[1] || '').replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const sx = await z.xml('xl/styles.xml'), fm = {}; for (const f of all(sx, 'numFmt')) fm[at(f, 'numFmtId')] = at(f, 'formatCode').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); const kinds = all(one(sx, 'cellXfs'), 'xf').map(x => { const n = +at(x, 'numFmtId'); return (n >= 14 && n <= 22) || /[ymd]/i.test(fm[n] || '') && !/^general$/i.test(fm[n] || '') ? 'd' : n === 9 || n === 10 || /%/.test(fm[n] || '') ? '%' : ''; });
  const out = [], list = all(one(d, 'sheets'), 'sheet').filter(s => !/hidden/i.test(at(s, 'state')));
  for (const s of list.slice(0, 20)) {
    let id = ''; for (const a of s.attributes) if (a.localName === 'id' && a.prefix) id = a.value; const to = R.get(id)?.to; if (!to || !z.has(to) || !/worksheet$/.test(R.get(id).type)) continue; step(`Sheet “${at(s, 'name')}”`);
    const t = bare(await z.text(to)), rows = [], fx = new Map(); let n = 0;
    for (const m of t.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      if (++n > 50000) break; const row = []; let next = 0;
      for (const c of (m[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = c[1], ref = /\br="([A-Z]+)\d+"/.exec(a)?.[1], i = ref ? colNo(ref) : next, ty = /\bt="(\w+)"/.exec(a)?.[1], st = +(/\bs="(\d+)"/.exec(a)?.[1] ?? -1), b = c[2] || '', raw = /<v[^>]*>([\s\S]*?)<\/v>/.exec(b)?.[1]; next = i + 1; if (i > 200) continue;
        const f = /<f[^>]*>([\s\S]+?)<\/f>/.exec(b)?.[1]; if (f) { const k = f.replace(/\$?\b([A-Z]{1,3})\$?\d+/g, '$1#'); if (fx.size < 40 && !fx.has(k)) fx.set(k, `${ref || colAZ(i)}${/\br="(\d+)"/.exec(m[1])?.[1] || ''} = ${unx(f).slice(0, 300)}`); }
        let x = null; if (ty === 's') x = strs[+raw] ?? ''; else if (ty === 'inlineStr') x = unx([...b.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(q => q[1]).join('')); else if (ty === 'str') x = unx(raw || ''); else if (ty === 'b') x = raw === '1' ? 'Yes' : 'No'; else if (ty === 'e') x = raw ? unx(raw) : ''; else if (raw !== undefined && raw !== '') { const v = +raw; x = kinds[st] === 'd' && v > 366 && v < 80000 ? { d: iso(v, old) } : kinds[st] === '%' ? { q: +(v * 100).toFixed(4) } : v; }
        if (typeof x === 'string') x = clean(x) || null; row[i] = x;
      }
      if (row.some(x => x != null)) rows.push(Array.from(row, x => x ?? null));
    }
    if (rows.length) out.push({ name: unx(at(s, 'name')).slice(0, 60), rows, fx: [...fx.values()], cut: n > 50000 });
  }
  if (!out.length) throw stop('This workbook is empty, or its sheets are hidden.'); const a = await about(z); return tables(out, a.t || base(name), a.by);
}
const numOf = s => { const t = s.replace(/^(₹|rs\.?|inr|\$|€|£|usd)\s*/i, '').replace(/\s+/g, ''), m = /^([-(]?)((?:\d{1,3}(?:,\d{2,3})+|\d+)?(?:\.\d+)?)(%?)\)?$/.exec(t); if (!m || !m[2] || m[2] === '.' || /^0\d/.test(m[2]) || m[2].replace(/\D/g, '').length > 15) return null; const v = +m[2].replace(/,/g, '') * (m[1] ? -1 : 1); return isFinite(v) ? m[3] ? { q: v } : v : null; };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }, p2 = n => String(n).padStart(2, '0');
const dateOf = s => { let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/.exec(s), y, o, d; if (m) [, y, o, d] = m.map(Number); else if (m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ ,].*)?$/.exec(s)) { [, d, o, y] = m.map(Number); if (o > 12 && d <= 12) [d, o] = [o, d]; } else if (m = /^(\d{1,2})[- ]([a-z]{3})[a-z]*[-, ]+(\d{2,4})$/i.exec(s)) { d = +m[1]; o = MON[m[2].toLowerCase()]; y = +m[3]; } if (!m || !o || o > 12 || d < 1 || d > 31) return null; if (y < 100) y += y < 70 ? 2000 : 1900; return { d: `${y}-${p2(o)}-${p2(d)}` }; };
function csv(t, name) {
  t = t.replace(/^\ufeff/, '').replace(/^sep=(.)\r?\n/i, ''); const head = t.split(/\r?\n/, 12).filter(Boolean), score = c => { const n = head.map(l => l.replace(/"[^"]*"/g, '').split(c).length - 1); return Math.min(...n) * 10 + n.reduce((a, b) => a + b, 0) / n.length; }, sep = [',', ';', '\t', '|'].map(c => [score(c), c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = []; let row = [], f = '', q = false; const end = () => { row.push(f); f = ''; }, line = () => { end(); if (row.some(x => x.trim())) rows.push(row.map(x => { x = clean(x); return x === '' ? null : numOf(x) ?? dateOf(x) ?? x; })); row = []; };
  for (let i = 0; i < t.length && rows.length < 50000; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"' && !f.trim()) { f = ''; q = true; } else if (c === sep) end(); else if (c === '\n') line(); else if (c !== '\r') f += c; } if (f || row.length) line();
  if (!rows.length) throw stop('This table is empty.'); return tables([{ name: 'Table', rows, fx: [], cut: rows.length >= 50000 }], base(name), '');
}
const show = x => x == null ? '' : typeof x === 'object' ? x.d ?? x.q + '%' : typeof x === 'number' ? String(+x.toPrecision(12)) : x, nice = n => Number.isInteger(n) ? n.toLocaleString('en-IN') : (+n.toFixed(Math.abs(n) < 10 ? 3 : 2)).toLocaleString('en-IN', { maximumFractionDigits: 3 });
function tables(L, t, by) {
  const parts = [], sheets = [];
  for (const s of L) {
    const wide = Math.max(...s.rows.slice(0, 60).map(r => r.filter(x => x != null).length)); let h = s.rows.slice(0, 15).findIndex(r => { const f = r.filter(x => x != null); return f.length >= Math.max(2, wide * .6) && f.filter(x => typeof x === 'string').length >= f.length * .7; }); if (wide < 2) h = -1;
    const W = Math.max(...s.rows.map(r => r.length)), head = h < 0 ? [] : s.rows[h], above = h > 0 ? s.rows.slice(0, h).map(r => r.filter(x => x != null).map(show).join(' ')).join('. ') : '', names = Array.from({ length: Math.min(W, 60) }, (_, i) => clean(show(head[i])).slice(0, 50) || 'Column ' + colAZ(i));
    const every = s.rows.slice(h + 1), isTot = r => r.some(x => typeof x === 'string' && /^(grand\s+|sub-?\s*)?total\b/i.test(x)), data = every.filter(r => !isTot(r));
    const cols = names.map((n, i) => { const v = data.map(r => r[i]).filter(x => x != null); if (!v.length) return null; const N = v.map(x => typeof x === 'number' ? x : x?.q).filter(x => typeof x === 'number'), D = v.map(x => x?.d).filter(Boolean); if (N.length >= v.length * .8) { const a = [...N].sort((x, y) => x - y), sum = N.reduce((p, q) => p + q, 0), pc = v.filter(x => x?.q !== undefined).length > v.length / 2; return { i, n, k: 'n', pc, c: N.length, min: a[0], max: a.at(-1), sum, mean: sum / N.length, mid: a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2, id: /^(s\.?\s*no|sr\.?|no\.?|id|#|year|pin|phone|mobile|code)\b/i.test(n) || N.every((x, j) => x === j + 1) }; } if (D.length >= v.length * .8) { D.sort(); return { i, n, k: 'd', c: D.length, min: D[0], max: D.at(-1) }; } const m = new Map(); for (const x of v) { const q = show(x); m.set(q, (m.get(q) || 0) + 1); } return { i, n, k: 't', c: v.length, u: m.size, top: [...m].sort((a, b) => b[1] - a[1]).slice(0, 6) }; }).filter(Boolean);
    const nums = cols.filter(c => c.k === 'n' && !c.id).slice(0, 4), cats = cols.filter(c => c.k === 't' && c.u >= 2 && c.u <= 25 && c.u <= c.c * .7).slice(0, 2), dt = cols.find(c => c.k === 'd'), G = []; let vis = null;
    const val = x => typeof x === 'number' ? x : x?.q, group = (key, c) => { const m = new Map(); for (const r of data) { const k = key(r), v = val(r[c.i]); if (k == null || typeof v !== 'number') continue; const o = m.get(k) || { s: 0, c: 0 }; o.s += v; o.c++; m.set(k, o); } return m; }, avg = c => c.pc || /rate|price|avg|average|per |%|percent|margin|ratio|temp|age\b/i.test(c.n);
    for (const a of cats) for (const c of nums) { const m = [...group(r => r[a.i] == null ? null : show(r[a.i]), c)].map(([k, o]) => [k, avg(c) ? o.s / o.c : o.s]).sort((x, y) => y[1] - x[1]); if (m.length < 2) continue; G.push(`${avg(c) ? 'Average' : 'Total'} ${c.n} by ${a.n}: ${m.map(([k, v]) => `${k} = ${nice(v)}${c.pc ? '%' : ''}`).join('; ')}`); if (!vis && m.length <= 12 && m.every(x => x[1] >= 0)) vis = { k: 'bars', t: `${avg(c) ? 'Average' : 'Total'} ${c.n} by ${a.n}`.slice(0, 90), u: c.pc ? '%' : '', items: m.slice(0, 7).map(([k, v]) => [k.slice(0, 40), +v.toFixed(2)]) }; }
    if (dt) for (const c of nums.slice(0, 3)) { const m = [...group(r => r[dt.i]?.d?.slice(0, 7), c)].sort((x, y) => x[0] < y[0] ? -1 : 1); if (m.length > 1 && m.length <= 48) { const q = m.map(([k, o]) => [k, avg(c) ? o.s / o.c : o.s]); G.push(`${avg(c) ? 'Average' : 'Total'} ${c.n} by month: ${q.map(([k, v]) => `${k} = ${nice(v)}${c.pc ? '%' : ''}`).join('; ')}`); if (!vis && q.length <= 7 && q.every(x => x[1] >= 0)) vis = { k: 'bars', t: `${avg(c) ? 'Average' : 'Total'} ${c.n} by month`.slice(0, 90), u: '', items: q.map(([k, v]) => [k, +v.toFixed(2)]) }; } }
    if (!vis && cats[0]) vis = { k: 'bars', t: `Rows by ${cats[0].n}`.slice(0, 90), u: '', items: cats[0].top.map(([k, v]) => [k.slice(0, 40), v]) };
    const say = c => c.k === 'n' ? `${c.n}: ${c.c} numbers, from ${nice(c.min)}${c.pc ? '%' : ''} to ${nice(c.max)}${c.pc ? '%' : ''}${c.id ? '' : `, average ${nice(c.mean)}, middle ${nice(c.mid)}${avg(c) ? '' : `, total ${nice(c.sum)}`}`}` : c.k === 'd' ? `${c.n}: dates from ${c.min} to ${c.max}` : `${c.n}: ${c.u} different values${c.u < c.c ? ', most often ' + c.top.map(([k, n]) => `${k.slice(0, 40)} (${n})`).join(', ') : ''}`;
    const esc1 = x => cell(show(x)), keep = []; let n = 0; for (const r of every) { const l = names.map((_, i) => esc1(r[i])).join(' | '); if ((n += l.length) > 60000 || keep.length > 1500) break; keep.push(l); }
    parts.push({ t: L.length > 1 ? s.name : s.name === 'Table' ? 'The table' : s.name, x: [`# ${s.name}`, ...(above ? [above] : []), `${data.length} rows and ${cols.length} columns.`, '## What each column holds', ...cols.map(c => '- ' + say(c)), ...(G.length ? ['## Worked out from the table', ...G.map(g => '- ' + g)] : []), ...(s.fx.length ? ['## Formulas used', ...s.fx.map(f => '- ' + f)] : []), `## Rows${keep.length < every.length ? ` (first ${keep.length} of ${every.length})` : ''}`, [names.join(' | '), ...keep].join('\n')].join('\n\n') });
    sheets.push({ n: s.name, rows: data.length, cols: cols.length, head: names.slice(0, 12), top: every.slice(0, 5).map(r => names.slice(0, 12).map((_, i) => esc1(r[i]).slice(0, 60))), facts: cols.slice(0, 14).map(say), fx: s.fx.slice(0, 12), ...(vis ? { vis } : {}) });
  }
  return { kind: 'sheet', t: t.slice(0, 140), by, parts, sheets: sheets.slice(0, 8), cut: L.some(s => s.cut) };
}

/* ---------- web pages and e-books ---------- */
const SKIP = new Set('SCRIPT STYLE NOSCRIPT SVG NAV FOOTER ASIDE FORM BUTTON TEMPLATE IFRAME HEAD SELECT'.split(' ')), DEEP = 'p,div,li,h1,h2,h3,h4,h5,h6,table,ul,ol,blockquote,section,article,pre';
function html(root) {
  const out = []; const walk = (el, o) => {
    let b = ''; const flush = () => { const t = clean(b.replace(/\s*\n\s*/g, ' ')); if (t) o.push(t); b = ''; };
    for (const n of el.childNodes) {
      if (n.nodeType === 3 || n.nodeType === 4) { b += n.data; continue; } if (n.nodeType !== 1) continue; const T = n.tagName.toUpperCase(); if (SKIP.has(T) || n.getAttribute('aria-hidden') === 'true' || n.hidden) continue;
      if (T === 'BR') flush(); else if (/^H[1-6]$/.test(T)) { flush(); const t = clean(n.textContent.replace(/\s+/g, ' ')); if (t) o.push('#'.repeat(Math.min(4, +T[1])) + ' ' + t); }
      else if (T === 'LI') { flush(); const s = []; walk(n, s); s.forEach((x, i) => o.push(i || /^- /.test(x) ? x : '- ' + x)); } else if (T === 'BLOCKQUOTE') { flush(); const s = []; walk(n, s); s.forEach(x => o.push('> ' + x)); }
      else if (T === 'TABLE' && !n.querySelector('table')) { flush(); const R = [...n.rows || n.querySelectorAll('tr')].map(r => [...r.children].map(c => cell(c.textContent)).join(' | ')).filter(x => x.replace(/[| ]/g, '')); if (R.length) o.push(R.join('\n')); } else if (T === 'PRE') { flush(); const t = n.textContent.trim(); if (t) o.push(t); }
      else if (n.matches(DEEP) || n.querySelector(DEEP)) { flush(); walk(n, o); } else b += n.textContent;
    } flush();
  }; walk(root, out); return out;
}
function page(t, name) {
  const d = new DOMParser().parseFromString(t, 'text/html'), m = q => clean(d.querySelector(q)?.content), T = m('meta[property="og:title"]') || clean(d.title) || base(name), len = e => clean(e?.textContent).length, body = len(d.body);
  const pick = [...d.querySelectorAll('article,main,[role=main]')].sort((a, b) => len(b) - len(a))[0], l = html(pick && len(pick) > Math.max(500, body * .25) ? pick : d.body).map(s => ({ s })), b = limit(l); if (size(b.l) < 60) throw stop('No text was found in this page.');
  return { kind: 'doc', t: T.slice(0, 140), by: m('meta[name=author]').slice(0, 80), url: /^https?:/.test(m('meta[property="og:url"]')) ? m('meta[property="og:url"]') : '', parts: cut(b.l, 'The page'), cut: b.cut };
}
/* the kind of file Chrome on Android writes when you download a page */
function saved(t, name) {
  const bd = /boundary="?([^"\r\n;]+)/i.exec(t)?.[1]; if (!bd) throw stop('This saved page could not be read.'); const url = /Snapshot-Content-Location:\s*(\S+)/i.exec(t)?.[1] || '';
  for (const p of t.split('--' + bd)) { const i = p.search(/\r?\n\r?\n/), h = p.slice(0, i), b = p.slice(i).trim(); if (!/content-type:\s*text\/html/i.test(h)) continue; let u; if (/quoted-printable/i.test(h)) { const s = b.replace(/=\r?\n/g, ''), a = []; for (let k = 0; k < s.length; k++) if (s[k] === '=' && /^[0-9a-f]{2}$/i.test(s.slice(k + 1, k + 3))) { a.push(parseInt(s.slice(k + 1, k + 3), 16)); k += 2; } else a.push(s.charCodeAt(k) & 255); u = new Uint8Array(a); } else if (/base64/i.test(h)) u = Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)); const r = page(u ? decode(u) : b, name); return { ...r, url: r.url || (/^https?:/.test(url) ? url : '') }; }
  throw stop('This saved page holds no text.');
}
async function ebook(z, name, step) {
  if (z.has('META-INF/rights.xml') || /adept|fairplay|lcp/i.test(await z.text('META-INF/encryption.xml'))) throw stop('This e-book is locked by the shop it came from, so no other app can read it. Add it as a Book instead and note what you read.');
  const opf = at(one(await z.xml('META-INF/container.xml'), 'rootfile'), 'full-path'), d = await z.xml(opf); if (!d) throw stop('This e-book could not be opened.'); const man = new Map(all(d, 'item').map(i => [at(i, 'id'), { to: join(opf, decodeURIComponent(at(i, 'href'))), type: at(i, 'media-type'), p: at(i, 'properties') }]));
  const names = new Map(), add = (from, h, t) => { const k = join(from, decodeURIComponent(h.split('#')[0])); t = clean(t.replace(/\s+/g, ' ')); if (t && !names.has(k)) names.set(k, t); }, nav = [...man.values()].find(i => /\bnav\b/.test(i.p)), ncx = [...man.values()].find(i => /ncx/.test(i.type));
  if (nav && z.has(nav.to)) { const n = new DOMParser().parseFromString(await z.text(nav.to), 'text/html'); for (const a of (n.querySelector('nav[epub\\:type~=toc],nav') || n).querySelectorAll('a[href]')) add(nav.to, a.getAttribute('href'), a.textContent); } else if (ncx) for (const p of all(await z.xml(ncx.to), 'navPoint')) add(ncx.to, at(one(p, 'content'), 'src'), one(p, 'text')?.textContent || '');
  const secs = [], sp = all(one(d, 'spine'), 'itemref').map(i => man.get(at(i, 'idref'))).filter(i => i && z.has(i.to) && !/\bnav\b/.test(i.p)); let n = 0, over = false;
  for (let i = 0; i < sp.length; i++) { if (i % 6 === 0) step(`Chapter ${i + 1} of ${sp.length}`); const l = html(new DOMParser().parseFromString(await z.text(sp[i].to), 'text/html').body).map(s => ({ s })), t = names.get(sp[i].to) || (names.size ? '' : unH(l.find(b => isH(b.s))?.s || '')); if (!l.length) continue; if ((n += size(l)) > MAX) { over = true; break; } if (t || !secs.length) secs.push({ t, l }); else secs.at(-1).l.push(...l); }
  if (n < 200) throw stop('No text was found in this e-book. It may be made of pictures.'); const md = one(d, 'metadata'); return { kind: 'book', t: (clean(one(md, 'title')?.textContent) || base(name)).slice(0, 140), by: clean(one(md, 'creator')?.textContent).slice(0, 80), parts: cut(null, 'The text', secs), cut: over };
}

/* ---------- PDF ---------- */
async function pdf(buf, name, step) {
  let P, d; try { P = await import('./pdf.js'); P.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.js', import.meta.url).href; } catch { throw stop('The PDF reader did not load. Check the internet connection and try again.'); }
  try { d = await P.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, verbosity: 0 }).promise; } catch (e) { throw stop(e?.name === 'PasswordException' ? 'This PDF has a password. Open it, print it to a new PDF without the password, and add that one.' : 'This PDF could not be opened. It may be damaged. Download it again and retry.'); }
  const N = d.numPages, L = [], read = Math.min(N, 1500); let empty = 0;
  for (let i = 1; i <= read; i++) {
    if (i % 5 === 1) step(`Page ${i} of ${N}`); const p = await d.getPage(i), H = p.view[3] - p.view[1], c = await p.getTextContent(); let l = null, n = 0; const done = () => { if (l) { l.s = clean(l.s); if (l.s) { L.push(l); n += l.s.length; } } l = null; };
    for (const t of c.items) { if (t.str === undefined) continue; const h = Math.hypot(t.transform[2], t.transform[3]) || t.height || 10, y = t.transform[5], x = t.transform[4]; if (l && Math.abs(y - l.y) > Math.max(l.h, h) * .55) done(); if (t.str.trim()) { if (!l) l = { p: i, y, x, h, s: '', H, e: x }; else if (x - l.e > h * .28 && !/\s$/.test(l.s) && !/^\s/.test(t.str)) l.s += ' '; l.s += t.str; l.e = x + t.width; if (h > l.h && t.str.trim().length > 2) l.h = h; } else if (l && t.str) l.s += ' '; if (t.hasEOL) done(); } done(); if (n < 25) empty++; p.cleanup();
  }
  const chars = L.reduce((a, l) => a + l.s.length, 0), info = (await d.getMetadata().catch(() => null))?.info || {}, bad = t => !t || t.length < 4 || /^(microsoft|untitled|document|slide)|\.(docx?|pptx?|indd|qxd|pdf|dvi|tex)$/i.test(t) || !/[\p{L}]{3}/u.test(t);
  const meta = { by: /^(user|admin|\S*@\S*|unknown)?$/i.test(clean(info.Author)) ? '' : clean(info.Author).slice(0, 80), pages: N };
  if (chars < Math.max(60, read * 25)) return { kind: 'pdf', t: bad(clean(info.Title)) ? base(name) : clean(info.Title).slice(0, 140), ...meta, scan: true, parts: [], shots: await shots(d, step) };
  /* lines that repeat at the top or foot of the pages are headers, footers and page numbers */
  const key = l => l.s.replace(/\d+/g, '#').toLowerCase(), edge = l => l.y > l.H * .9 || l.y < l.H * .09, seen = new Map(); for (const l of L) if (edge(l)) seen.set(key(l), (seen.get(key(l)) || 0) + 1); const lines = L.filter(l => !(edge(l) && (seen.get(key(l)) >= Math.max(3, read * .25) || /^(page\s*)?[\divxl]{1,5}(\s*(of|\/)\s*\d+)?$/i.test(l.s))));
  const tally = new Map(); for (const l of lines) { const h = Math.round(l.h * 2) / 2; tally.set(h, (tally.get(h) || 0) + l.s.length); } const body = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] || 10, gaps = []; for (let i = 1; i < lines.length && gaps.length < 4000; i++) { const g = lines[i - 1].y - lines[i].y; if (lines[i].p === lines[i - 1].p && g > 0 && g < body * 3) gaps.push(g); } gaps.sort((a, b) => a - b); const gap = gaps[gaps.length >> 1] || body * 1.3;
  const heads = [...new Set(lines.filter(l => l.h >= body * 1.17 && l.s.length < 120).map(l => Math.round(l.h)))].sort((a, b) => b - a), lv = h => Math.min(4, heads.findIndex(x => x <= Math.round(h)) + 1 || 4), B = []; let c = null, last = null;
  for (const l of lines) {
    const big = l.h >= body * 1.17 && l.s.length < 120 && /\p{L}{2}/u.test(l.s), dot = /^([•●▪■◦○‣–—*-]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+/.exec(l.s), same = last && last.p === l.p, d1 = same ? last.y - l.y : 0;
    if (big) { if (c?.h && Math.abs(c.h - l.h) < 1 && same && d1 > 0 && d1 < l.h * 2 && c.s.length + l.s.length < 160 && !/^(\d+(\.\d+)*[.)]?\s|chapter\b|section\b|part\b)/i.test(l.s)) c.s += ' ' + l.s; else B.push(c = { s: l.s, p: l.p, h: l.h }); }
    else if (dot && !/^\d/.test(dot[1])) B.push(c = { s: '- ' + l.s.slice(dot[0].length), p: l.p }); else if (dot) B.push(c = { s: l.s, p: l.p });
    else if (!c || c.h || (same ? d1 > gap * 1.45 || d1 < -body : /[.!?:”"]$/.test(c.s) || /^\p{Lu}/u.test(l.s) && c.s.length > 60 && /[.!?:”")]$/.test(c.s))) B.push(c = { s: l.s, p: l.p });
    else c.s = /\p{Ll}-$/u.test(c.s) && /^\p{Ll}/u.test(l.s) ? c.s.slice(0, -1) + l.s : c.s + ' ' + l.s; last = l;
  }
  const blocks = B.map(b => ({ s: (b.h ? '#'.repeat(lv(b.h)) + ' ' : '') + b.s, p: b.p })).filter(b => clean(b.s)), title = bad(clean(info.Title)) ? '' : clean(info.Title), first = B.filter(b => b.h && b.p <= 2).sort((a, b) => b.h - a.h)[0]?.s, k = limit(blocks);
  const given = await chapters(d, k.l).catch(() => null);
  return { kind: 'pdf', t: (title || (first && first.length < 140 ? first : '') || base(name)).slice(0, 140), ...meta, parts: cut(k.l, 'The text', given), cut: k.cut || read < N, gaps: empty > 2 || empty > N * .2 ? empty : 0 };
}
/* the PDF's own table of contents, when it has a useful one */
async function chapters(d, blocks) {
  let o = await d.getOutline(); if (!o) return null; while (o.length < 3 && o.some(x => x.items?.length)) o = o.flatMap(x => x.items?.length ? x.items : [x]); if (o.length < 3 || o.length > 150) return null; const at1 = [];
  for (const x of o) { let t = x.dest; if (typeof t === 'string') t = await d.getDestination(t); if (!Array.isArray(t)) continue; const p = typeof t[0] === 'number' ? t[0] + 1 : await d.getPageIndex(t[0]) + 1; if (p >= (at1.at(-1)?.p || 1)) at1.push({ t: clean(x.title).slice(0, 120), p }); } if (at1.length < 3) return null;
  const low = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), idx = at1.map(a => { const w = low(a.t).slice(0, 40); let i = blocks.findIndex(b => b.p === a.p && w.length > 3 && low(b.s).startsWith(w.replace(/^\d+/, '')) || b.p === a.p && w.length > 3 && low(b.s).startsWith(w)); if (i < 0) i = blocks.findIndex(b => b.p >= a.p); return i < 0 ? blocks.length : i; }), secs = [];
  if (idx[0] > 0) secs.push({ t: 'Before the first chapter', l: blocks.slice(0, idx[0]) }); at1.forEach((a, i) => { const l = blocks.slice(idx[i], idx[i + 1] ?? blocks.length); if (l.length) secs.push({ t: a.t, l }); }); return secs.length > 2 ? secs : null;
}
/* a scanned PDF has no text: its pages are kept as pictures that Claude can read */
async function shots(d, step) {
  const N = Math.min(d.numPages, 48), out = []; for (let i = 1; i <= N; i++) { step(`This PDF is a scan. Taking a picture of page ${i} of ${N}`); const p = await d.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(3, 1150 / Math.max(v0.width, v0.height * .72)) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .78)); if (b) out.push(b); c.width = c.height = 0; p.cleanup(); } return out;
}

/* ---------- plain text, subtitles and Kindle highlights ---------- */
function plainText(t, name, ext) {
  t = t.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'); if (!t.trim()) throw stop('This file is empty.');
  if (/^={10}\s*$/m.test(t) && /Highlight|Note|Bookmark|subrayado|Markierung/i.test(t)) { const by = new Map(); for (const e of t.split(/^={10}\s*$/m)) { const [h, , ...r] = e.trim().split('\n'), x = clean(r.join(' ')); if (h && x) { const k = clean(h); if (!by.has(k)) by.set(k, []); if (!by.get(k).includes(x)) by.get(k).push(x); } } if (by.size) { const secs = [...by].map(([k, l]) => ({ t: k, l: l.map(s => ({ s: '> ' + s })) })); return { kind: 'doc', t: 'Kindle highlights', parts: secs.map(s => ({ t: short(s.t), x: s.l.map(b => b.s).join('\n\n') })) }; } }
  if (ext === 'srt' || ext === 'vtt' || /^WEBVTT/.test(t) || /^\d+\n\d\d:\d\d:\d\d,\d+ --> /.test(t.trim())) { const o = []; let at0 = -99, s = '', prev = ''; for (const b of t.split(/\n{2,}/)) { const m = /(?:(\d+):)?(\d\d):(\d\d)[.,]\d+ --> /.exec(b); if (!m) continue; const sec = (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3], x = clean(b.slice(b.indexOf('\n', m.index)).replace(/<[^>]+>/g, ' ').replace(/\n/g, ' ')); if (!x || x === prev) continue; prev = x; if (sec - at0 > 25 || !s) { if (s) o.push(s); at0 = sec; s = `[${Math.floor(sec / 60)}:${p2(sec % 60)}] ${x}`; } else s += ' ' + x; } if (s) o.push(s); if (!o.length) throw stop('No words were found in this subtitle file.'); return { kind: 'talk', t: base(name), parts: cut(limit(o.map(s => ({ s }))).l, 'What is said') }; }
  const para = t.split(/\n{2,}/), hard = para.length < 3 && t.length > 1500, l = (hard ? t.split('\n') : para).map(s => s.trim()).filter(Boolean).flatMap(s => { const m = /^(#{1,6} .*)\n([\s\S]+)$/.exec(s); return m ? [m[1], m[2]] : [s]; }).map(s => ({ s: /^(#|[-*•>] |\d+[.)] )/m.test(s) || s.includes(' | ') || /^\[?\d{1,2}[/:.]/m.test(s) ? s : s.replace(/\n/g, ' ') })), k = limit(l), h = l.find(b => isH(b.s) === 1);
  return { kind: 'doc', t: (h ? unH(h.s) : base(name)).slice(0, 140), parts: cut(k.l, 'The text'), cut: k.cut };
}
export const readText = t => plainText(String(t || ''), 'Text', '').parts;

/* ---------- which kind of file is it? The content decides, not the name ---------- */
export async function readFile(file, step = () => {}) {
  const name = file.name || 'File', ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase(), type = file.type || '';
  if (!file.size) throw stop('This file is empty. If it is in Google Drive, download it to the phone first.');
  if (/^(audio|video)\//.test(type) || /^(mp3|m4a|wav|ogg|opus|aac|mp4|mov|mkv|3gp|webm|amr)$/.test(ext)) throw stop('Claude cannot listen to a recording here. Open it in the Recorder app or another app that writes out speech, copy the text, and add it as a Talk or as Pasted text.');
  if (file.size > 12e7) throw stop('This file is over 120 MB, too large to open on a phone. Split it and add the part you need.'); step('Opening');
  let buf; try { buf = await file.arrayBuffer(); } catch { throw stop('The phone could not open this file. If it is in Google Drive, download it first.'); }
  const u = new Uint8Array(buf), s4 = String.fromCharCode(...u.slice(0, 1024));
  if (s4.includes('%PDF-')) return pdf(buf, name, step);
  if (s4.startsWith('PK')) { const z = await unzip(buf); if (z.has('word/document.xml')) return word(z, name); if (z.has('ppt/presentation.xml')) return slides(z, name, step); if (z.has('xl/workbook.xml')) return excel(z, name, step); if (z.has('META-INF/container.xml')) return ebook(z, name, step); throw stop('This kind of file cannot be read here. Save it as PDF, Word, PowerPoint, Excel, EPUB or text.'); }
  if (u[0] === 0xd0 && u[1] === 0xcf) throw stop(/^(docx|pptx|xlsx)$/.test(ext) ? 'This file has a password. Save a copy without it and add that.' : `This is the old Office format${ext ? ` (.${ext})` : ''}. Open it in Google ${/xls/.test(ext) ? 'Sheets' : /ppt|pps/.test(ext) ? 'Slides' : 'Docs'} or Office, save it as ${/xls/.test(ext) ? '.xlsx' : /ppt|pps/.test(ext) ? '.pptx' : '.docx'}, and add that.`);
  if (s4.startsWith('{\\rtf')) throw stop('Open this file in Google Docs or Word, save it as .docx, and add that.');
  const zero = u.slice(0, 4000).filter(b => b === 0).length, wide = (u[0] === 0xff && u[1] === 0xfe) || (u[0] === 0xfe && u[1] === 0xff); if (zero > 3 && !wide) throw stop('This kind of file cannot be read here. Save it as PDF, Word, PowerPoint, Excel, EPUB or text.');
  const t = decode(u); if (/^mht(ml)?$/.test(ext) || /^(From:|MIME-Version:)[\s\S]{0,2000}multipart\/related/i.test(t.slice(0, 3000))) return saved(new TextDecoder('latin1').decode(u), name);
  if (/^x?html?$/.test(ext) || /^\s*(<!doctype html|<html)/i.test(t)) return page(t, name); if (/^(csv|tsv)$/.test(ext) || /csv|tab-separated/.test(type)) return csv(t, name); return plainText(t, name, ext);
}
