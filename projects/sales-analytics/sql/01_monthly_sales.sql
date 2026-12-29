-- sales, visits and average basket for each month
SELECT
    strftime(transaction_timestamp, '%Y-%m') AS month,
    ROUND(SUM(sales_value)) AS sales,
    COUNT(DISTINCT basket_id) AS visits,
    COUNT(DISTINCT household_id) AS households,
    ROUND(SUM(sales_value) / COUNT(DISTINCT basket_id), 2) AS avg_basket
FROM transactions
WHERE transaction_timestamp < '2018-01-01'
GROUP BY month
ORDER BY month;
