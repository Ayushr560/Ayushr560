import json
from pathlib import Path

import completejourney_py
import duckdb

data = Path(completejourney_py.__file__).parent / "data"
con = duckdb.connect()

for name in ["transactions", "products", "campaigns", "campaign_descriptions", "coupon_redemptions"]:
    con.execute(f"CREATE VIEW {name} AS SELECT * FROM '{data / name}.parquet'")

out = {}
for file in sorted(Path("sql").glob("*.sql")):
    df = con.execute(file.read_text()).df()
    key = file.stem[3:]
    out[key] = json.loads(df.to_json(orient="records"))
    if key != "department_by_month":
        print(file.name)
        print(df.to_string(index=False), "\n")

rows, households, visits, sales = con.execute("""
    SELECT COUNT(*), COUNT(DISTINCT household_id), COUNT(DISTINCT basket_id), SUM(sales_value)
    FROM transactions WHERE transaction_timestamp < '2018-01-01'
""").fetchone()
out["total"] = {"rows": rows, "households": households, "visits": visits, "sales": round(sales)}
print(out["total"])

# keep only the ten biggest departments for the filter
top = [d["department"] for d in out["departments"]]
out["department_by_month"] = [r for r in out["department_by_month"] if r["department"] in top]
Path("data.js").write_text("const DATA = " + json.dumps(out) + ";\n")
