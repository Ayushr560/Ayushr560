-- split households into five equal groups by yearly spend
-- group 1 spends the most
WITH spend AS (
    SELECT
        household_id,
        SUM(sales_value) AS sales,
        COUNT(DISTINCT basket_id) AS visits
    FROM transactions
    WHERE transaction_timestamp < '2018-01-01'
    GROUP BY household_id
),
ranked AS (
    SELECT *, NTILE(5) OVER (ORDER BY sales DESC, household_id) AS spend_group
    FROM spend
)
SELECT
    spend_group,
    COUNT(*) AS households,
    ROUND(100.0 * SUM(sales) / SUM(SUM(sales)) OVER (), 1) AS share_pct,
    ROUND(AVG(sales)) AS avg_yearly_spend,
    ROUND(AVG(visits)) AS avg_visits,
    ROUND(SUM(sales) / SUM(visits), 2) AS avg_basket
FROM ranked
GROUP BY spend_group
ORDER BY spend_group;
