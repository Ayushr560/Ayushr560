// RBI (Digital Payments - Customer Protection) Directions, 24 December 2026, Table 1.
// days: the money must be back within T + days. T is the day of the payment.
const RULES = {
  upi_shop: { name: 'UPI payment to a shop', days: 5, wrong: 'The shop did not get a confirmation' },
  upi_person: { name: 'UPI transfer to a person', days: 1, wrong: 'The money did not reach them', transfer: true },
  card_online: { name: 'Card payment online', days: 5, wrong: 'The website did not get a confirmation' },
  card_shop: { name: 'Card payment in a shop', days: 5, wrong: 'No charge slip was printed' },
  atm: { name: 'Cash from an ATM', days: 5, wrong: 'The cash did not come out' },
  imps: { name: 'IMPS bank transfer', days: 1, wrong: 'The money did not reach them', transfer: true },
  wallet: { name: 'Payment within one wallet', days: 1, wrong: 'The payment was not confirmed' },
};
const PER_DAY = 100;
const DAY = 24 * 60 * 60 * 1000;

const toDay = s => Date.parse(s + 'T00:00:00Z') / DAY;
const toDate = n => new Date(n * DAY).toISOString().slice(0, 10);

// paid, today and returned are dates like 2026-12-29. returned is empty while the money is still missing.
function check(type, paid, today, returned = '') {
  const due = toDay(paid) + RULES[type].days;
  const end = returned ? toDay(returned) : toDay(today);
  if (end < toDay(paid)) return { error: 'That date is before the payment.' };
  const late = Math.max(0, end - due);
  return {
    due: toDate(due),
    left: Math.max(0, due - end),
    late,
    owed: late * PER_DAY,
    state: returned ? (late ? 'returned_late' : 'returned') : (late ? 'late' : 'waiting'),
  };
}

if (typeof module !== 'undefined') module.exports = { check, RULES };
