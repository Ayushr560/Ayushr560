# One month of payments for a made-up online shop, with mistakes put in on purpose.
# All money is in paise, so nothing is lost to rounding.
import csv
import random
import sys
from datetime import datetime, timedelta
from pathlib import Path

random.seed(int(sys.argv[1]) if len(sys.argv) > 1 else 21)

PRICES = [19900, 29900, 34900, 49900, 59900, 79900, 99900, 129900, 149900, 199900, 249900, 349900]
START = datetime(2026, 11, 1)
key = []  # the answers: what was broken, and where


def fee(amount):
    return (amount * 2 + 50) // 100


def tax(f):
    return (f * 18 + 50) // 100


ledger, gateway = [], []
for i in range(1, 3001):
    when = START + timedelta(minutes=random.randint(0, 30 * 24 * 60 - 1))
    amount = random.choice(PRICES) * random.choice([1, 1, 1, 2])
    ref = f"pay_{i:05d}"
    ledger.append({"order_id": f"ORD{i:05d}", "day": when.date(), "amount": amount, "refund": 0, "payment_ref": ref})
    gateway.append({"payment_ref": ref, "kind": "payment", "customer": f"C{random.randint(1, 1400):04d}", "paid_at": when, "amount": amount, "fee": fee(amount)})

pick = random.sample(range(3000), 300)
take = lambda n: [pick.pop() for _ in range(n)]
drop_ledger, drop_gateway = set(), set()

for i in take(14):  # order marked as paid, but the money never came
    drop_gateway.add(i)
    key.append([ledger[i]["order_id"], "not_received"])
for i in take(11):  # paid, but nobody recorded the order
    drop_ledger.add(i)
    key.append([gateway[i]["payment_ref"], "not_in_ledger"])
for i in take(9):  # customer charged twice
    g = dict(gateway[i], payment_ref=f"pay_9{i:04d}", paid_at=gateway[i]["paid_at"] + timedelta(minutes=random.randint(1, 6)))
    gateway.append(g)
    key.append([g["payment_ref"], "charged_twice"])
for i in take(12):  # wrong amount typed into the ledger
    ledger[i]["amount"] += random.choice([-10000, -5000, 5000, 10000, 9000])
    key.append([ledger[i]["order_id"], "amount_differs"])
for i in take(16):  # gateway took too much
    gateway[i]["fee"] = (gateway[i]["amount"] * 3 + 50) // 100
    key.append([gateway[i]["payment_ref"], "fee_too_high"])
for n, i in enumerate(take(40)):  # refunds, some never recorded
    g = gateway[i]
    gateway.append(dict(g, payment_ref=g["payment_ref"] + "_r", kind="refund", paid_at=g["paid_at"] + timedelta(days=random.randint(1, 5)), amount=-g["amount"], fee=0))
    if n < 13:
        key.append([g["payment_ref"] + "_r", "refund_not_recorded"])
    else:
        ledger[i]["refund"] = g["amount"]
for n, i in enumerate(take(60)):  # reference lost, which is not an error by itself
    ledger[i]["payment_ref"] = ""
    if n < 5:
        # reference lost and the money never came: the hard ones
        drop_gateway.add(i)
        key.append([ledger[i]["order_id"], "not_received"])

ledger = [r for i, r in enumerate(ledger) if i not in drop_ledger]
gateway = [r for i, r in enumerate(gateway) if i not in drop_gateway]

# the gateway pays out two days later, one bank credit for each day
batches = {}
for g in gateway:
    g["tax"] = tax(g["fee"])
    g["net"] = g["amount"] - g["fee"] - g["tax"]
    g["settled_on"] = g["paid_at"].date() + timedelta(days=2)
    g["settlement_id"] = "SET" + g["settled_on"].strftime("%m%d")
    batches[g["settlement_id"]] = batches.get(g["settlement_id"], 0) + g["net"]
    g["paid_at"] = g["paid_at"].strftime("%Y-%m-%d %H:%M")

bank = []
for sid in sorted(batches):
    if not sid.startswith("SET11"):
        continue
    amount = batches[sid]
    if sid == "SET1117":  # one payout never reached the bank
        key.append([sid, "payout_missing"])
        continue
    if sid == "SET1124":  # and one came in short
        amount -= 185000
        key.append([sid, "payout_short"])
    bank.append({"day": f"2026-11-{sid[-2:]}", "text": f"NEFT CR PAYGATE {sid} SHOP", "amount": amount})


def save(name, rows):
    with open(f"data/{name}.csv", "w", newline="") as f:
        w = csv.DictWriter(f, rows[0].keys())
        w.writeheader()
        w.writerows(rows)


Path("data").mkdir(exist_ok=True)
save("ledger", sorted(ledger, key=lambda r: r["order_id"]))
save("gateway", sorted(gateway, key=lambda r: r["payment_ref"]))
save("bank", bank)
save("answers", [{"id": a, "problem": b} for a, b in key])
print(len(ledger), "orders,", len(gateway), "gateway rows,", len(bank), "bank credits,", len(key), "mistakes")
