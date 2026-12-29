# Grocery sales in SQL

Six queries on 1.47 million sales lines, and a [dashboard](https://ayushr560.github.io/Ayushr560/projects/sales-analytics/) that asks who a shop should look after first.

| File | Question |
| --- | --- |
| [01_monthly_sales.sql](sql/01_monthly_sales.sql) | How do sales, visits and basket size move over the year? |
| [02_departments.sql](sql/02_departments.sql) | Where does the money come from, and how much is own brand? |
| [03_customer_groups.sql](sql/03_customer_groups.sql) | How much do the best customers bring in? |
| [04_discounts.sql](sql/04_discounts.sql) | How much is sold on discount, and how deep is it? |
| [05_coupon_campaigns.sql](sql/05_coupon_campaigns.sql) | Which campaigns get used? |
| [06_department_by_month.sql](sql/06_department_by_month.sql) | Numbers for the dashboard filter |

**Main finding.** The top fifth of households bring in 54.6% of sales. They spend 2.3 times as much on each trip as the bottom fifth, but they come 13 times as often.

```
pip install -r requirements.txt
python run.py
```

The data is The Complete Journey, a teaching dataset from 84.51°. Its publishers say it is simulated, so the findings are about the dataset and not a real shop.

My 2023 version used MySQL and Tableau on another dataset, and I no longer have it. This one was rebuilt with Claude in December 2026.
