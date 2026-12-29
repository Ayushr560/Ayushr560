-- 1. match on the payment reference
CREATE TABLE matched AS
SELECT l.order_id, g.payment_ref, 'reference' AS how
FROM ledger l
JOIN gateway g ON g.payment_ref = l.payment_ref AND g.kind = 'payment';

-- what is left on each side
CREATE VIEW ledger_left AS
SELECT * FROM ledger WHERE order_id NOT IN (SELECT order_id FROM matched);

CREATE VIEW gateway_left AS
SELECT * FROM gateway
WHERE kind = 'payment' AND payment_ref NOT IN (SELECT payment_ref FROM matched);

-- 2. charged twice: same customer and amount within 10 minutes of a matched payment
CREATE TABLE breaks AS
SELECT g.payment_ref AS id, 'charged_twice' AS problem, g.amount AS amount, m.order_id AS related
FROM gateway_left g
JOIN gateway first ON first.customer = g.customer
    AND first.amount = g.amount
    AND first.payment_ref <> g.payment_ref
    AND ABS(julianday(g.paid_at) - julianday(first.paid_at)) * 24 * 60 <= 10
JOIN matched m ON m.payment_ref = first.payment_ref;

-- 3. the order has no reference: look for the same amount on the same day
CREATE TABLE candidates AS
SELECT l.order_id, g.payment_ref,
    COUNT(*) OVER (PARTITION BY l.order_id) AS payments_that_fit,
    COUNT(*) OVER (PARTITION BY g.payment_ref) AS orders_that_fit
FROM ledger_left l
JOIN gateway_left g ON g.amount = l.amount AND date(g.paid_at) = l.day
WHERE l.payment_ref = ''
  AND g.payment_ref NOT IN (SELECT id FROM breaks);

-- one order and one payment fit each other: match them
INSERT INTO matched
SELECT order_id, payment_ref, 'amount and day'
FROM candidates
WHERE payments_that_fit = 1 AND orders_that_fit = 1;

-- more than one fits: a person decides
INSERT INTO breaks
SELECT DISTINCT c.order_id, 'person_decides', l.amount,
    (SELECT group_concat(payment_ref, ' or ') FROM candidates x WHERE x.order_id = c.order_id)
FROM candidates c
JOIN ledger l ON l.order_id = c.order_id
WHERE c.payments_that_fit > 1 OR c.orders_that_fit > 1;

-- 4. nothing fits at all
INSERT INTO breaks
SELECT order_id, 'not_received', amount, payment_ref
FROM ledger_left
WHERE order_id NOT IN (SELECT order_id FROM candidates);

INSERT INTO breaks
SELECT payment_ref, 'not_in_ledger', amount, customer
FROM gateway_left
WHERE payment_ref NOT IN (SELECT id FROM breaks)
  AND payment_ref NOT IN (SELECT payment_ref FROM candidates);

-- 5. matched, but the numbers differ
INSERT INTO breaks
SELECT l.order_id, 'amount_differs', g.amount - l.amount, g.payment_ref
FROM matched m
JOIN ledger l ON l.order_id = m.order_id
JOIN gateway g ON g.payment_ref = m.payment_ref
WHERE l.amount <> g.amount;

-- 6. the contract says a 2% fee
INSERT INTO breaks
SELECT payment_ref, 'fee_too_high', fee - (amount * 2 + 50) / 100, settlement_id
FROM gateway
WHERE kind = 'payment' AND fee > (amount * 2 + 50) / 100;

-- 7. money went back to the customer, but the ledger does not know
INSERT INTO breaks
SELECT r.payment_ref, 'refund_not_recorded', -r.amount, l.order_id
FROM gateway r
JOIN matched m ON m.payment_ref || '_r' = r.payment_ref
JOIN ledger l ON l.order_id = m.order_id
WHERE r.kind = 'refund' AND l.refund = 0;

-- 8. each payout against the bank
CREATE VIEW payouts AS
SELECT settlement_id, settled_on, SUM(net) AS net FROM gateway GROUP BY settlement_id, settled_on;

INSERT INTO breaks
SELECT p.settlement_id,
    CASE WHEN b.amount IS NULL THEN 'payout_missing' ELSE 'payout_short' END,
    p.net - COALESCE(b.amount, 0), p.settled_on
FROM payouts p
LEFT JOIN bank b ON b.text LIKE '%' || p.settlement_id || '%'
WHERE p.settled_on <= '2026-11-30'
  AND p.net <> COALESCE(b.amount, 0);
