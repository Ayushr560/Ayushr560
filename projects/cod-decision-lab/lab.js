'use strict';
// Same rules as outcome() in simulate.py. With the default numbers they give the results in results.json.
const { assume: BASE, prepaidFail: PRE, orders: ORDERS } = window.LAB;
const A = { ...BASE };
const NAME = { allow: 'Send as it is', confirm: 'Confirm first', nudge: 'Offer a prepaid discount', advance: 'Ask for an advance' };
const KEYS = Object.keys(NAME);
function value(k, p, a = A) {
  const v = q => (1 - q) * a.margin - q * a.fail_cost;
  if (k === 'allow') return v(p);
  if (k === 'confirm') return (1 - a.confirm_lost) * v(p * (1 - a.confirm_cut)) - a.confirm_cost - a.confirm_lost * a.future_loss;
  if (k === 'nudge') { const q = p - a.nudge_effect * Math.max(0, p - PRE), s = a.nudge_switch; return (1 - s) * v(p) + s * (v(q) - (1 - q) * a.nudge_discount); }
  return (1 - a.advance_lost) * v(p * (1 - a.advance_cut)) - a.advance_lost * a.future_loss;
}
const best = p => KEYS.reduce((b, k) => value(k, p) > value(b, p) ? k : b);
function evaluate(choose) {
  let sum = 0; const used = { allow: 0, confirm: 0, nudge: 0, advance: 0 };
  for (const [s, p] of ORDERS) { const k = choose(s / 1000); sum += value(k, p / 1000); used[k]++; }
  return { rupees: Math.round(sum / ORDERS.length * 1000), used };
}
function ranges() {
  const out = [];
  for (let i = 0; i <= 1000; i++) { const k = best(i / 1000); if (!out.length || out.at(-1).k !== k) out.push({ k, from: i / 1000, to: 1 }); if (out.length > 1) out.at(-2).to = out.at(-1).from; }
  return out;
}
function groupSize(base, points, power = 0.8) { // customers per group, two-sided 5% test
  const p1 = base / 100, p2 = p1 - points / 100, z = 1.959964 + (power === 0.9 ? 1.281552 : 0.841621);
  return Math.ceil(z * z * (p1 * (1 - p1) + p2 * (1 - p2)) / (p1 - p2) ** 2);
}

const $ = id => document.getElementById(id), S = 'http://www.w3.org/2000/svg';
const el = (t, props = {}, ...kids) => { const e = document.createElement(t); Object.assign(e, props); e.append(...kids); return e; };
const svg = (t, at, text) => { const e = document.createElementNS(S, t); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; return e; };
const rs = n => (n < 0 ? '−₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN');
const pc = n => (n * 100).toFixed(n * 100 % 1 && n < 0.1 ? 1 : 0) + '%';

const INPUTS = [
  ['margin', 'Earned on a delivered order', '₹', 10, 300, 5], ['fail_cost', 'Cost of a failed delivery', '₹', 20, 500, 5],
  ['confirm_cut', 'Failures avoided by confirming', '%', 0, 60, 1], ['advance_cut', 'Failures avoided by an advance', '%', 0, 95, 5],
  ['advance_lost', 'Buyers lost when asked for an advance', '%', 0, 40, 1], ['future_loss', 'Later profit lost with each of them', '₹', 0, 600, 10],
  ['nudge_switch', 'Buyers who take the prepaid discount', '%', 0, 60, 1], ['nudge_discount', 'Size of that discount', '₹', 0, 100, 5]];
function buildInputs() {
  for (const [k, label, unit, min, max, step] of INPUTS) {
    const f = unit === '%' ? 100 : 1, out = el('output'), inp = el('input', { type: 'range', min, max, step, id: 'in-' + k });
    const show = () => { out.textContent = unit === '%' ? inp.value + '%' : '₹' + inp.value; };
    inp.value = Math.round(A[k] * f); show();
    inp.addEventListener('input', () => { A[k] = inp.value / f; show(); draw(); });
    inp.reset = () => { A[k] = BASE[k]; inp.value = Math.round(BASE[k] * f); show(); };
    $('inputs').append(el('div', { className: 'in' }, el('label', { htmlFor: 'in-' + k, textContent: label }), out, inp));
  }
  $('reset').addEventListener('click', () => { for (const [k] of INPUTS) $('in-' + k).reset(); draw(); });
}

function draw() {
  const rows = [...KEYS.map(k => ({ name: NAME[k] + ', every order', ...evaluate(() => k) })), { name: 'Choose by risk score', pick: true, ...evaluate(best) }];
  const now = rows[0].rupees, score = rows[4], win = rows.reduce((a, b) => b.rupees > a.rupees ? b : a), R = ranges();
  // The answer, in words.
  const words = R.filter(r => r.to > r.from).map((r, i, all) => {
    const t = { allow: 'send the order as it is', confirm: 'confirm it with the buyer first', nudge: 'offer a discount for paying now', advance: 'ask for a small advance' }[r.k];
    return all.length === 1 ? `at any risk, ${t}` : i === 0 ? `below ${pc(r.to)} risk, ${t}` : i === all.length - 1 ? `above ${pc(r.from)}, ${t}` : `from ${pc(r.from)} to ${pc(r.to)}, ${t}`;
  }).join('; ');
  $('rule').textContent = words[0].toUpperCase() + words.slice(1) + '.';
  const gap = score.rupees - now;
  $('gain').textContent = win.pick || win.rupees === score.rupees
    ? `Choosing by risk score earns ${rs(gap)} more per 1,000 cash orders than sending everything.`
    : `With these numbers the score does not pay: “${win.name}” earns ${rs(win.rupees - score.rupees)} more per 1,000 orders.`;
  // Bars, from a shared zero line.
  const lo = Math.min(0, ...rows.map(r => r.rupees)), hi = Math.max(1, ...rows.map(r => r.rupees)), W = hi - lo, box = $('bars'); box.replaceChildren();
  for (const r of rows) {
    const bar = el('i'); bar.style.left = (Math.min(0, r.rupees) - lo) / W * 100 + '%'; bar.style.width = Math.abs(r.rupees) / W * 100 + '%'; if (r.rupees < 0) bar.className = 'neg';
    const mix = KEYS.filter(k => r.used[k]).map(k => `${NAME[k]} ${pc(r.used[k] / ORDERS.length)}`).join(', ');
    box.append(el('li', { className: r.pick ? 'pick' : '', title: mix }, el('span', { textContent: r.name }), el('b', { textContent: rs(r.rupees) }), el('div', {}, bar)));
  }
  $('mix').textContent = 'With the risk score: ' + KEYS.filter(k => score.used[k]).map(k => `${NAME[k].toLowerCase()} ${pc(score.used[k] / ORDERS.length)}`).join(', ') + ' of orders.';
  lines();
}

const PMAX = 0.6; let geo;
function lines() {
  const host = $('lines'), w = Math.max(280, host.clientWidth), h = 300, m = { l: 48, r: 14, t: 12, b: 42 };
  const xs = Array.from({ length: 61 }, (_, i) => i / 60 * PMAX), all = KEYS.flatMap(k => xs.map(p => value(k, p)));
  const step = [10, 20, 25, 50, 100, 200].find(s => (Math.max(...all) - Math.min(...all)) / s <= 7) || 400;
  const lo = Math.floor(Math.min(...all) / step) * step, hi = Math.ceil(Math.max(...all) / step) * step;
  const X = p => m.l + p / PMAX * (w - m.l - m.r), Y = v => m.t + (hi - v) / (hi - lo) * (h - m.t - m.b);
  const g = svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', 'aria-label': 'Rupees earned per order for each choice, by the chance that the order fails. The table below has the same values.' });
  for (let v = lo; v <= hi; v += step) { g.append(svg('line', { x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'zero' : 'grid' }), svg('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, rs(v))); }
  for (let p = 0; p <= 0.601; p += 0.1) g.append(svg('text', { x: X(p), y: h - m.b + 18, 'text-anchor': 'middle' }, pc(p)));
  g.append(svg('text', { x: (m.l + w - m.r) / 2, y: h - 6, 'text-anchor': 'middle' }, 'Chance that the order fails'));
  KEYS.forEach(k => g.append(svg('path', { d: 'M' + xs.map(p => X(p).toFixed(1) + ' ' + Y(value(k, p)).toFixed(1)).join('L'), class: 'ln c-' + k })));
  const hair = svg('line', { y1: m.t, y2: h - m.b, class: 'hair', visibility: 'hidden' }); g.append(hair);
  host.replaceChildren(g); geo = { X, hair, w, m };
  const t = $('tbl'); t.replaceChildren(el('tr', {}, el('th', { textContent: 'Chance of failing' }), ...KEYS.map(k => el('th', { textContent: NAME[k] }))));
  for (const p of [0.05, 0.1, 0.2, 0.3, 0.4, 0.6]) t.append(el('tr', {}, el('td', { textContent: pc(p) }), ...KEYS.map(k => el('td', { textContent: rs(value(k, p)), className: best(p) === k ? 'top' : '' }))));
}
function hover(p) {
  p = Math.round(Math.min(PMAX, Math.max(0, p)) * 100) / 100; const tip = $('tip');
  geo.hair.setAttribute('x1', geo.X(p)); geo.hair.setAttribute('x2', geo.X(p)); geo.hair.setAttribute('visibility', 'visible');
  tip.replaceChildren(el('strong', { textContent: pc(p) + ' chance of failing' }), ...[...KEYS].sort((a, b) => value(b, p) - value(a, p)).map(k => el('div', {}, el('i', { className: 'k c-' + k }), el('b', { textContent: rs(value(k, p)) }), ' ' + NAME[k])));
  tip.hidden = false; tip.style.left = Math.max(0, Math.min(geo.w - tip.offsetWidth, geo.X(p) + (p > PMAX / 2 ? -tip.offsetWidth - 12 : 12))) + 'px';
}
const unhover = () => { $('tip').hidden = true; geo.hair.setAttribute('visibility', 'hidden'); };

function size() {
  const b = +$('base').value, d = +$('points').value, day = +$('daily').value, ok = b > 0 && b < 100 && d > 0 && d < b && day > 0;
  if (!ok) { $('size').textContent = 'Enter a change smaller than the present failure rate.'; $('days').textContent = ''; return; }
  const n = groupSize(b, d); $('size').textContent = n.toLocaleString('en-IN') + ' buyers in each group';
  const days = Math.ceil(2 * n / day); $('days').textContent = `At ${day.toLocaleString('en-IN')} new buyers a day, that is ${days.toLocaleString('en-IN')} ${days === 1 ? 'day' : 'days'} of entry${days < 14 ? '. Run it for at least 14, so every weekday counts twice' : ''}. Then wait for the last orders to be delivered or returned.`;
}

buildInputs(); draw(); size();
for (const id of ['base', 'points', 'daily']) $(id).addEventListener('input', size);
const L = $('lines'); let kp = 0.2;
L.addEventListener('pointermove', e => { const r = L.getBoundingClientRect(); hover((e.clientX - r.left - geo.m.l) / (geo.w - geo.m.l - geo.m.r) * PMAX); });
L.addEventListener('pointerleave', unhover); L.addEventListener('blur', unhover); L.addEventListener('focus', () => hover(kp));
L.addEventListener('keydown', e => { const d = { ArrowRight: 0.01, ArrowLeft: -0.01 }[e.key]; if (d) { e.preventDefault(); kp = Math.min(PMAX, Math.max(0, kp + d)); hover(kp); } });
new ResizeObserver(() => { if (geo && Math.abs(L.clientWidth - geo.w) > 1) lines(); }).observe(L);
