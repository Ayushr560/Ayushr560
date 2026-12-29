#!/usr/bin/env python3
"""Checks the simulation, runs metrics.sql on orders.csv, and prints the tables. Run simulate.py first."""
import csv, json, re, sqlite3
import simulate as s

rows = list(csv.DictReader(open("orders.csv")))
db = sqlite3.connect(":memory:")
cols = list(rows[0])
db.execute(f"CREATE TABLE orders ({', '.join(c + (' TEXT' if c in ('payment', 'town', 'category') else ' INTEGER') for c in cols)})")
db.executemany(f"INSERT INTO orders VALUES ({','.join('?' * len(cols))})", [[r[c] for c in cols] for r in rows])
tables = []
for q in re.sub(r"--.*", "", open("metrics.sql").read()).split(";"):
    if not q.strip(): continue
    cur = db.execute(q); got = cur.fetchall(); tables.append(got)
    print(" | ".join(d[0] for d in cur.description))
    for r in got: print(" | ".join(map(str, r)))
    print()

# Totals agree with Meesho's published rates (within the noise of 10,000 orders).
rate = {p: (share, ok) for p, _, share, ok in tables[0]}
assert abs(rate["cod"][0] - 76.95) < 1.5 and abs(rate["cod"][1] - 77.70) < 1.5
assert abs(rate["prepaid"][1] - 97.28) < 1.5
# SQL and Python give the same contribution.
cod = [r for r in rows if r["payment"] == "cod"]
assert tables[1][0][0] == round(1000 * sum(75 if r["delivered"] == "1" else -145 for r in cod) / len(cod))
# Every order in the results has one action, and a perfect score is never beaten.
res = json.load(open("results.json")); P = res["policies"]
for p in P.values(): assert abs(sum(p["used"].values()) - 1) < 0.001
assert all(P["perfect"]["rupees_per_1000"] >= p["rupees_per_1000"] for p in P.values())
# At zero risk no step can help; a certain failure should never be sent as it is.
assert s.best(0) == "allow" and s.best(1) != "allow"
print("All checks passed.")
