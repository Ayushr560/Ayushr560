const HOURS = 4;

// same queue as simulate.py
function evening(perHour, counters, share, seed) {
  let s = seed * 7919 + 1;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) rnd();
  const freeAt = Array(counters).fill(0);
  let guard = 0, t = 0, total = 0, n = 0;
  while (true) {
    t += -Math.log(rnd()) / (perHour / 60);
    if (t > HOURS * 60) break;
    const items = 3 + Math.floor(rnd() * 23);
    let start;
    if (rnd() < share) {
      start = Math.max(t, guard);
      guard = start + (rnd() < 0.15 ? 1.5 : 0.2);
    } else {
      const i = freeAt.indexOf(Math.min(...freeAt));
      start = Math.max(t, freeAt[i]);
      freeAt[i] = start + items * 4 / 60 + 0.75;
    }
    total += start - t;
    n++;
  }
  return total / n;
}

function averageWait(perHour, counters, share, evenings = 200) {
  let sum = 0;
  for (let i = 0; i < evenings; i++) sum += evening(perHour, counters, share, i + 1);
  return sum / evenings;
}

if (typeof document === 'undefined') module.exports = { averageWait };
else {
  const $ = id => document.getElementById(id);
  const mins = w => w < 1 ? Math.round(w * 60) + ' seconds' : w.toFixed(1) + ' minutes';

  const ITEMS = [['Rice, 1 kg', 72], ['Milk, 1 litre', 66], ['Soap', 38], ['Biscuits', 30]];
  const basket = ITEMS.map(() => 0);
  const total = () => basket.reduce((s, n, i) => s + n * ITEMS[i][1], 0);
  function drawBasket() {
    $('tot').textContent = `Total ₹${total()}`;
    $('pay').disabled = !total();
    ITEMS.forEach((_, i) => $('b' + i).textContent = basket[i] ? `Scan (${basket[i]})` : 'Scan');
  }
  $('shop').innerHTML = ITEMS.map(([t, p], i) => `<li><span>${t}<br>₹${p}</span><button id="b${i}" aria-label="Scan ${t}"></button></li>`).join('');
  ITEMS.forEach((_, i) => $('b' + i).onclick = () => { basket[i]++; $('pass').textContent = ''; drawBasket(); });
  $('pay').onclick = () => {
    const n = basket.reduce((a, b) => a + b, 0);
    $('pass').textContent = `Paid ₹${total()} for ${n} item${n > 1 ? 's' : ''}. Show exit code ${1000 + (total() * 37) % 9000} at the door.`;
    basket.fill(0); drawBasket();
  };
  drawBasket();

  function draw() {
    const share = +$('q').value / 100, perHour = +$('h').value, k = +$('k').value;
    $('qo').textContent = $('q').value + '%'; $('ho').textContent = perHour; $('ko').textContent = k;
    const base = averageWait(perHour, k, 0), now = averageWait(perHour, k, share), extra = averageWait(perHour, k + 1, 0);
    const cut = Math.round(100 * (1 - now / base));
    $('w').textContent = base < 0.1 && now < 0.1 ? 'No queue to cut' : cut > 0 ? cut + '% less waiting' : now - base < 0.05 ? 'No change' : 'A longer wait';
    $('wt').textContent = `The average wait goes from ${mins(base)} to ${mins(now)}.` + (now - base >= 0.05 ? ' The queue has moved to the exit check, so the shop needs a second person there.' : '');
    const rows = [['Counters only', base], ['With the app', now], ['One more counter, no app', extra]], max = Math.max(...rows.map(r => r[1]), .01);
    $('cmp').innerHTML = rows.map(([t, v]) => `<li><span>${t}</span><b>${mins(v)}</b><div><i style="left:0;width:${100 * v / max}%"></i></div></li>`).join('');
  }
  $('q').oninput = $('h').oninput = $('k').oninput = draw;
  draw();
}
