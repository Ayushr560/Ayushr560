-- Metric definitions for cash on delivery. One definition each, used by every report.
-- Table: orders(order_id, payment, town, category, value, address_ok, past_delivered, past_failed, delivered)
-- Rupee values come from the assumptions in simulate.py: 75 earned per delivered order, 145 lost per failed one.

-- 1. Delivery success rate, by payment type.
--    Same definition as Meesho's prospectus: delivered shipped orders / all shipped orders.
SELECT payment,
       COUNT(*)                                      AS shipped_orders,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS share_of_orders_pct,
       ROUND(100.0 * AVG(delivered), 1)              AS delivery_success_pct
FROM orders GROUP BY payment ORDER BY payment;

-- 2. Contribution per 1,000 cash orders. The main measure: it counts the failed orders too.
SELECT ROUND(1000.0 * AVG(CASE WHEN delivered = 1 THEN 75 ELSE -145 END)) AS rupees_per_1000_cod_orders
FROM orders WHERE payment = 'cod';

-- 3. Where failures come from: a buyer's own history.
SELECT CASE WHEN past_failed > 0 THEN 'has failed before'
            WHEN past_delivered > 0 THEN 'only delivered before'
            ELSE 'new buyer' END                     AS buyer,
       COUNT(*)                                      AS cod_orders,
       ROUND(100.0 * AVG(1 - delivered), 1)          AS failed_pct,
       ROUND(100.0 * SUM(1 - delivered) / SUM(SUM(1 - delivered)) OVER (), 1) AS share_of_failures_pct
FROM orders WHERE payment = 'cod' GROUP BY buyer ORDER BY failed_pct DESC;

-- 4. Guardrail: is one kind of town failing, or being treated, very differently?
SELECT town, COUNT(*) AS cod_orders, ROUND(100.0 * AVG(1 - delivered), 1) AS failed_pct
FROM orders WHERE payment = 'cod' GROUP BY town ORDER BY town;
