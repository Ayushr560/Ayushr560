-- monthly sales for the filter on the dashboard
SELECT
    p.department,
    strftime(t.transaction_timestamp, '%Y-%m') AS month,
    ROUND(SUM(t.sales_value)) AS sales
FROM transactions t
JOIN products p ON p.product_id = t.product_id
WHERE t.transaction_timestamp < '2018-01-01'
GROUP BY p.department, month
ORDER BY p.department, month;
