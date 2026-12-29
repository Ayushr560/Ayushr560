# makes a fictional appliance company, so the engine has something to read
import csv
import random

random.seed(4)

PRODUCTS = {  # name: units a month, price, unit cost, in rupees
    "Mixer": (5200, 2400, 1550),
    "Kettle": (8800, 900, 610),
    "Air cooler": (1500, 7200, 5100),
    "Iron": (6400, 1100, 780),
}
SUMMER = {"Air cooler": [0.3, 0.6, 1.5, 2.4, 2.6, 1.8, 0.9, 0.5, 0.4, 0.3, 0.3, 0.4]}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

budget, actual, fixed = [], [], []
for m, month in enumerate(MONTHS):
    for name, (units, price, cost) in PRODUCTS.items():
        season = SUMMER.get(name, [1] * 12)[m]
        b = round(units * season)
        budget.append([month, name, b, price, cost])
        a = round(b * random.uniform(0.86, 1.12))
        ap = round(price * random.uniform(0.95, 1.03))
        ac = round(cost * random.uniform(0.98, 1.07))
        actual.append([month, name, a, ap, ac])
    plan = 5200000
    fixed.append([month, plan, round(plan * random.uniform(0.95, 1.06), -3)])


def save(path, header, rows):
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


cols = ["month", "product", "units", "price", "unit_cost"]
save("budget.csv", cols, budget)
save("actual.csv", cols, actual)
save("fixed_costs.csv", ["month", "budget", "actual"], fixed)
