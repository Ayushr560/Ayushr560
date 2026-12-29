/* Stands in for the private back end, so that the real app code runs in any browser with made-up data.
   Nothing is sent anywhere. Everything resets when the page is reloaded. */
{
  const DEMO = window.DEMO; for (const k of Object.keys(localStorage)) if (DEMO.keys.some(p => k.startsWith(p))) localStorage.removeItem(k);
  const T = new Map(Object.entries(DEMO.docs || {})), subs = new Set(), copy = x => JSON.parse(JSON.stringify(x));
  const snap = p => { const d = T.get(p); return { id: p.split('/').pop(), exists: !!d, data: () => d && copy(d), metadata: { fromCache: false } }; };
  const tell = () => { for (const f of subs) f(); };
  const watch = (read, cb) => { let was = ''; const f = () => { const s = read(), k = JSON.stringify(s.docs ? s.docs.map(d => [d.id, d.data()]) : s.data() ?? null); if (k !== was) { was = k; cb(s); } }; subs.add(f); setTimeout(f, 0); return () => subs.delete(f); };
  const query = (col, w = [], o = null, n = 1e9) => {
    const read = () => { let l = [...T.keys()].filter(k => k.startsWith(col + '/')).map(snap); const v = (d, f) => d.data()[f];
      for (const [f, op, x] of w) l = l.filter(d => op === '==' ? v(d, f) === x : op === '>' ? v(d, f) > x : op === '<' ? v(d, f) < x : op === '>=' ? v(d, f) >= x : op === '<=' ? v(d, f) <= x : true);
      if (o) l.sort((a, b) => (v(a, o[0]) > v(b, o[0]) ? 1 : -1) * (o[1] === 'desc' ? -1 : 1)); return { docs: l.slice(0, n), metadata: { fromCache: false } }; };
    return { where: (...a) => query(col, [...w, a], o, n), orderBy: (f, d) => query(col, w, [f, d], n), limit: x => query(col, w, o, x), get: async () => read(), onSnapshot: cb => watch(read, cb) };
  };
  const db = { collection: c => query(c), doc: p => ({ get: async () => snap(p), set: async d => { T.set(p, copy(d)); tell(); }, update: async d => { T.set(p, { ...(T.get(p) || {}), ...copy(d) }); tell(); }, delete: async () => { T.delete(p); tell(); }, onSnapshot: cb => watch(() => snap(p), cb) }) };
  const mcp = { callTool: async (s, t, a) => { const r = DEMO.sql ? DEMO.sql(a.query || '') : []; return { payload: { result: `<untrusted-data-demo>\n${JSON.stringify(r)}\n</untrusted-data-demo>` } }; } };
  const has = { db: DEMO.docs ? db : null, mcp: DEMO.sql ? mcp : null };
  window.claude = { use: async n => has[n] ?? null };
  addEventListener('DOMContentLoaded', () => { const b = document.createElement('div'); b.id = 'demo-bar'; b.innerHTML = '<span>Demo with made-up data. AI features are off here.</span><a href="../../index.html#' + DEMO.id + '">About this project</a>'; b.style.cssText = 'display:flex;gap:4px 14px;flex-wrap:wrap;justify-content:center;padding:7px 14px;background:#101a2b;color:#fff;font:13px/1.4 system-ui,sans-serif;position:relative;z-index:1'; b.lastChild.style.cssText = 'color:#8ad0ff;text-decoration:underline'; document.body.prepend(b); });
}
