const assert = require('assert');
const { check } = require('./rules.js');

// a shop payment has until T+5, and the fifth day itself is still on time
assert.deepStrictEqual(check('upi_shop', '2026-12-20', '2026-12-25'), { due: '2026-12-25', left: 0, late: 0, owed: 0, state: 'waiting' });
assert.strictEqual(check('upi_shop', '2026-12-20', '2026-12-26').owed, 100);

// a transfer has until the next day, also across the new year
assert.strictEqual(check('upi_person', '2026-12-31', '2026-12-31').due, '2027-01-01');
assert.strictEqual(check('upi_person', '2026-12-31', '2027-01-04').owed, 300);

// the count stops when the money is back
const done = check('imps', '2026-12-01', '2026-12-29', '2026-12-05');
assert.strictEqual(done.owed, 300);
assert.strictEqual(done.state, 'returned_late');

// leap day
assert.strictEqual(check('atm', '2028-02-27', '2028-02-28').due, '2028-03-03');
assert.ok(check('atm', '2026-12-10', '2026-12-09').error);
console.log('all good');
