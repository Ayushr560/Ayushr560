{
const D0 = new Date(), ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, on = n => { const d = new Date(D0); d.setDate(d.getDate() + n); return ymd(d); }, at = (n, h = 8) => { const d = new Date(D0); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
{ let n = 0; const items = [], log = [];
  const it = (kind, title, p = {}, ago = 5) => { const x = { id: 'd' + ++n, kind, title, body: '', status: kind === 'goal' ? 'doing' : 'todo', category: '', tags: [], priority: 0, starred: false, due_date: null, due_time: '', repeat: '', subtasks: [], links: [], files: [], data: {}, completed_on: null, created_on: on(-ago), created_at: at(-ago), deleted_at: null, ...p }; items.push(x); return x; };
  const sub = (...l) => l.map((t, i) => ({ id: 's' + n + i, t, done: i === 0 }));
  it('task', 'Send the quarterly review deck', { due_date: on(0), due_time: '17:30', category: 'Work', subtasks: sub('Collect numbers', 'Draft slides', 'Share for comments') });
  it('task', 'Pay the electricity bill', { due_date: on(0), category: 'Personal', repeat: 'monthly' });
  it('task', 'Call the bank about the card', { due_date: on(-1), category: 'Personal' });
  it('task', 'Book train tickets', { due_date: on(2), category: 'Personal' });
  it('task', 'Prepare for the team meeting', { due_date: on(4), due_time: '10:00', category: 'Work' });
  it('task', 'Gym', { due_date: on(1), due_time: '07:00', repeat: 'weekday', category: 'Personal' });
  it('learn', 'How does a sum-of-the-parts valuation work?', { body: 'Value each business on its own, add them up, then take off net debt.' }, 9);
  it('learn', 'Why do central banks raise interest rates?', { body: 'To slow spending and bring inflation down.' }, 16);
  it('learn', 'What is retrieval practice?', {}, 2);
  it('goal', 'Run a half marathon', { due_date: on(120), body: 'To feel fit and finish one long thing.', subtasks: sub('Run 5 km without stopping', 'Run 10 km', 'Run 16 km') }, 30);
  it('goal', 'Read 12 books this year', { subtasks: sub('First three', 'Six', 'Nine', 'Twelve') }, 60);
  it('desire', 'See the northern lights', {}, 40); it('desire', 'Learn to play the guitar', {}, 22);
  it('thought', 'Meetings with a written agenda finish on time. The ones without never do.', {}, 3); it('thought', 'A small step today is better than a plan for next month.', {}, 11);
  it('quote', 'Well begun is half done.', { data: { author: 'Proverb' } }, 12);
  it('record', 'Car insurance', { due_date: on(24), body: 'Sample policy' }, 90); it('record', 'Laptop warranty', { due_date: on(210) }, 150);
  it('inbox', 'Idea: a shared list for the weekend trip', {}, 1);
  for (let i = 1; i < 70; i++) if (i % 5 && i % 7) for (let k = 0; k <= i % 3; k++) { const x = it('task', ['Clear the inbox', 'Update the budget sheet', 'Evening walk', 'Buy groceries', 'Review notes', 'Water the plants'][(i + k) % 6], { status: 'done', completed_on: on(-i), due_date: on(-i) }, i + 1); log.push({ id: 'l' + n, item_id: x.id, kind: 'task', action: 'done', title: x.title, day: on(-i) }); }
  window.DEMO = { id: 'space', keys: ['myspace'], sql: q => [{ r: /load_all/.test(q) ? { items, log, settings: { mode: 'light' } } : { ok: true } }] }; }

}
