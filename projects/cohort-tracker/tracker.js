// Every name, course and timetable below is made up.
const NAMES = ['Aditi', 'Bharat', 'Charu', 'Deepak', 'Esha', 'Farhan', 'Gauri', 'Harish', 'Indu', 'Jatin', 'Kavita', 'Lokesh', 'Meera', 'Nikhil', 'Omkar', 'Pooja', 'Rohan', 'Tanvi'];
const COURSES = ['Pricing', 'Brand Strategy', 'Derivatives', 'Game Theory', 'Supply Chain', 'Negotiation', 'Data Mining', 'Private Equity', 'Service Design', 'Retail', 'Risk', 'Consulting', 'Econometrics', 'Mergers', 'Logistics', 'Analytics', 'Leadership', 'Macroeconomics', 'Tax', 'Operations', 'Digital Marketing', 'Banking', 'Ethics', 'Sales'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const SLOTS = ['09:15 to 10:30', '10:45 to 12:00', '14:30 to 15:45', '16:00 to 17:15', '17:30 to 18:45', '19:00 to 20:15'];
const MISSED_CLASS = 4;

// Repeatable random numbers, so everyone sees the same week.
let seed = 9;
const rand = n => (seed = (seed * 48271) % 2147483647) % n;
const sample = (list, k) => { const a = [...list], out = []; while (out.length < k) out.push(a.splice(rand(a.length), 1)[0]); return out; };

const timetable = DAYS.map(() => SLOTS.map(() => sample(COURSES, 3)));
const start = NAMES.map(name => ({ name, courses: sample(COURSES, 5), points: [0, 1, 1, 4, 4, 5, 5, 6, 8, 9][rand(10)] }));

// Free students first, then the lowest score. Names break a tie.
function rank(students, day, slot) {
  return students
    .map(s => ({ ...s, clash: s.courses.find(c => timetable[day][slot].includes(c)) }))
    .sort((a, b) => !!a.clash - !!b.clash || a.points - b.points || a.name.localeCompare(b.name));
}

if (typeof document === 'undefined') module.exports = { rank, start, timetable };
else {
  const $ = id => document.getElementById(id);
  const fill = (el, items) => items.forEach((t, i) => el.add(new Option(t, i)));
  fill($('day'), DAYS); fill($('slot'), SLOTS);
  for (let i = 1; i <= 12; i++) $('need').add(new Option(i, i));
  let students = start.map(s => ({ ...s }));
  const reset = () => { students = start.map(s => ({ ...s })); $('day').value = 1; $('slot').value = 3; $('mode').value = 4; $('need').value = 4; draw(); };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

  function draw() {
    const need = +$('need').value, order = rank(students, +$('day').value, +$('slot').value), go = order.slice(0, need);
    const missing = go.filter(s => s.clash).length;
    $('ans').textContent = `Send ${list(go.map(s => s.name))}.` + (missing ? ` Only ${need - missing} ${need - missing === 1 ? 'person is' : 'people are'} free, so ${missing} would miss a class and earn extra points.` : '');
    $('who').tBodies[0].replaceChildren(...order.map((s, i) => {
      const tr = document.createElement('tr'); if (i < need) tr.className = 'on';
      for (const t of [s.name, s.clash ? 'In ' + s.clash : 'Free', s.points]) tr.insertCell().textContent = t;
      return tr;
    }));
  }
  $('send').onclick = () => {
    const chosen = rank(students, +$('day').value, +$('slot').value).slice(0, +$('need').value);
    for (const c of chosen) students.find(s => s.name === c.name).points += +$('mode').value + (c.clash ? MISSED_CLASS : 0);
    draw();
  };
  $('reset').onclick = reset;
  for (const id of ['day', 'slot', 'mode', 'need']) $(id).onchange = draw;
  reset();
}
