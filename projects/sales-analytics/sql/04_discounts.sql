-- how much of what people buy is on a loyalty-card discount
SELECT
    p.department,
    ROUND(100.0 * SUM(CASE WHEN t.retail_disc > 0 THEN t.sales_value ELSE 0 END)
          / SUM(t.sales_value), 1) AS sold_on_discount_pct,
    ROUND(100.0 * SUM(t.retail_disc) / SUM(t.sales_value + t.retail_disc), 1) AS discount_depth_pct
FROM transactions t
JOIN products p ON p.product_id = t.product_id
WHERE t.transaction_timestamp < '2018-01-01'
GROUP BY p.department
HAVING SUM(t.sales_value) > 100000
ORDER BY sold_on_discount_pct DESC;
