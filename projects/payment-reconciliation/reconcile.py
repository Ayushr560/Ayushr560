import csv
import json
import sqlite3
from collections import Counter

WHAT_TO_DO = {
    "not_received": "Order is marked as paid but no payment arrived. Do not ship it. Ask the customer for proof of payment.",
    "not_in_ledger": "Payment arrived with no order. Find the order, or refund the customer.",
    "charged_twice": "Same customer paid the same amount twice within minutes. Refund the second payment.",
    "amount_differs": "Ledger and gateway show different amounts. Correct the ledger after checking the invoice.",
    "fee_too_high": "Gateway took more than the agreed 2%. Claim the difference back.",
    "refund_not_recorded": "Money went back to the customer. Record the refund.",
    "payout_missing": "This payout never reached the bank. Raise it with the gateway today.",
    "payout_short": "The bank received less than the gateway says it sent. Ask for the payout statement.",
    "person_decides": "The order has no payment reference and more than one match is possible. A person has to choose.",
}


def load(con, name):
    with open(f"data/{name}.csv", newline="") as f:
        rows = list(csv.reader(f))
    money = {"amount", "refund", "fee", "tax", "net"}
    cols = ", ".join(f"{c} {'INTEGER' if c in money else 'TEXT'}" for c in rows[0])
    con.execute(f"CREATE TABLE {name} ({cols})")
    con.executemany(f"INSERT INTO {name} VALUES ({', '.join('?' * len(rows[0]))})", rows[1:])


def bridge(con):
    """Walk from the ledger total to the bank total. Nothing may be left over."""
    one = lambda sql: con.execute(sql).fetchone()[0] or 0
    ledger = one("SELECT SUM(amount - refund) FROM ledger")
    bank = one("SELECT SUM(amount) FROM bank")
    b = dict(con.execute("SELECT problem, SUM(amount) FROM breaks GROUP BY problem"))
    waiting = one("""SELECT SUM(amount) FROM gateway_left
                     WHERE payment_ref NOT IN (SELECT id FROM breaks)""") - b.get("person_decides", 0)
    steps = [
        ["Orders with no payment", -b["not_received"]],
        ["Payments with no order", b["not_in_ledger"]],
        ["Customers charged twice", b["charged_twice"]],
        ["Wrong amounts in the ledger", b["amount_differs"]],
        ["Refunds not recorded", -b["refund_not_recorded"]],
        ["Waiting for a person", waiting],
        ["Gateway fees and tax", -one("SELECT SUM(fee + tax) FROM gateway")],
        ["Paid out in December", -one("SELECT SUM(net) FROM payouts WHERE settled_on > '2026-11-30'")],
        ["Payout that never arrived", -b["payout_missing"]],
        ["Payout that came in short", -b["payout_short"]],
    ]
    left = ledger + sum(s[1] for s in steps) - bank
    return {"ledger": ledger, "bank": bank, "steps": steps, "unexplained": left}


def score(con):
    with open("data/answers.csv", newline="") as f:
        truth = {(r["id"], r["problem"]) for r in csv.DictReader(f)}
    found = set(con.execute("SELECT id, problem FROM breaks WHERE problem <> 'person_decides'"))
    questions = con.execute("SELECT id, related FROM breaks WHERE problem = 'person_decides'").fetchall()
    # a mistake counts as sent to a person if its order or its payment is part of a question
    asked = set()
    for order, payments in questions:
        asked.add(order)
        asked.update(payments.split(" or "))
    missed = truth - found
    return {
        "mistakes": len(truth),
        "found": len(truth & found),
        "false_alarms": sorted(map(list, found - truth)),
        "sent_to_person": sorted(map(list, (m for m in missed if m[0] in asked))),
        "missed": sorted(map(list, (m for m in missed if m[0] not in asked))),
        "questions": len(questions),
    }


con = sqlite3.connect(":memory:")
for name in ["ledger", "gateway", "bank"]:
    load(con, name)
con.executescript(open("checks.sql").read())

wrong = 0
with open("data/answers.csv", newline="") as f:
    never_paid = {r["id"] for r in csv.DictReader(f) if r["problem"] == "not_received"}
for order, how in con.execute("SELECT order_id, how FROM matched"):
    wrong += order in never_paid

breaks = [dict(zip(["id", "problem", "amount", "related"], r)) for r in con.execute("SELECT * FROM breaks ORDER BY problem, ABS(amount) DESC")]
out = {
    "orders": con.execute("SELECT COUNT(*) FROM ledger").fetchone()[0],
    "matched": dict(con.execute("SELECT how, COUNT(*) FROM matched GROUP BY how")),
    "wrong_matches": wrong,
    "breaks": breaks,
    # these are probably right, but nobody has proved it, so a person looks through them
    "to_review": [dict(zip(["id", "amount", "related"], r)) for r in con.execute("""
        SELECT m.order_id, l.amount, m.payment_ref FROM matched m
        JOIN ledger l ON l.order_id = m.order_id
        WHERE m.how = 'amount and day' ORDER BY l.amount DESC""")],
    "what_to_do": WHAT_TO_DO,
    "bridge": bridge(con),
    "score": score(con),
}
with open("data.js", "w") as f:
    f.write("const R = " + json.dumps(out) + ";\n")

print(out["orders"], "orders, matched by", out["matched"])
for problem, n in Counter(b["problem"] for b in breaks).most_common():
    print(f"  {n:3} {problem}")
print("bridge", json.dumps(out["bridge"]))
print("score", json.dumps(out["score"]), "wrong matches", wrong)
