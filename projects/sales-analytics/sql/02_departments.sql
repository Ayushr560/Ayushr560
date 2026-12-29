-- which departments bring in the money, and how much of it is the shop's own brand
SELECT
    p.department,
    ROUND(SUM(t.sales_value)) AS sales,
    ROUND(100.0 * SUM(t.sales_value) / SUM(SUM(t.sales_value)) OVER (), 1) AS share_pct,
    ROUND(100.0 * SUM(CASE WHEN p.brand = 'Private' THEN t.sales_value ELSE 0 END)
          / SUM(t.sales_value), 1) AS own_brand_pct
FROM transactions t
JOIN products p ON p.product_id = t.product_id
WHERE t.transaction_timestamp < '2018-01-01'
GROUP BY p.department
HAVING SUM(t.sales_value) > 0
ORDER BY sales DESC
LIMIT 10;
