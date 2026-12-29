import json
import sys

import pandas as pd

KEYS = ["month", "product"]


def check(budget, actual, fixed):
    """Stop early on bad input instead of giving a wrong answer."""
    errors = []
    for name, df in [("budget", budget), ("actual", actual)]:
        if df.duplicated(KEYS).any():
            errors.append(f"{name}: the same product appears twice in a month")
        if df[["units", "price", "unit_cost"]].isna().any().any():
            errors.append(f"{name}: some numbers are missing")
        if (df[["units", "price", "unit_cost"]] < 0).any().any():
            errors.append(f"{name}: some numbers are negative")
    if set(map(tuple, budget[KEYS].values)) != set(map(tuple, actual[KEYS].values)):
        errors.append("budget and actual do not have the same months and products")
    if set(fixed.month) != set(budget.month):
        errors.append("fixed costs do not cover the same months")
    return errors


def analyse(b, a, fixed_budget, fixed_actual):
    """b and a are one month of budget and actual, with products in the same order."""
    margin = b.price - b.unit_cost
    share = b.units / b.units.sum()
    avg_margin = (margin * share).sum()

    price = (a.price - b.price) * a.units
    cost = (b.unit_cost - a.unit_cost) * a.units
    volume = (a.units.sum() - b.units.sum()) * avg_margin
    mix = ((a.units - a.units.sum() * share) * margin).sum()

    before = (margin * b.units).sum() - fixed_budget
    after = ((a.price - a.unit_cost) * a.units).sum() - fixed_actual
    steps = {
        "Volume": volume,
        "Mix": mix,
        "Price": price.sum(),
        "Unit cost": cost.sum(),
        "Fixed cost": fixed_budget - fixed_actual,
    }
    # the steps must add up to the whole change
    assert abs(before + sum(steps.values()) - after) < 1
    return before, after, steps, price, cost


def lakh(x):
    return f"₹{abs(x) / 1e5:.1f} lakh"


def comment(before, after, steps, price, cost):
    way = "above" if after > before else "below"
    text = f"EBITDA was {lakh(after - before)} {way} budget. "
    gap = after - before
    # look for the main cause among the steps that moved the same way as the gap
    same_way = {k: v for k, v in steps.items() if v * gap > 0}
    if same_way:
        big = max(same_way, key=lambda k: abs(same_way[k]))
        text += f"The biggest reason was {big.lower()}, which {'added' if gap > 0 else 'took away'} {lakh(steps[big])}. "
    other_way = {k: v for k, v in steps.items() if v * gap < 0}
    if other_way:
        help_ = max(other_way, key=lambda k: abs(other_way[k]))
        text += f"{help_} went the other way, by {lakh(steps[help_])}. "
    for label, s in [("price", price), ("unit cost", cost)]:
        worst = s.idxmin()
        if s[worst] < 0:
            text += f"The weakest {label} result was {worst.lower()}, at {lakh(s[worst])} against budget. "
    return text.strip()


def main():
    budget = pd.read_csv("budget.csv")
    actual = pd.read_csv("actual.csv")
    fixed = pd.read_csv("fixed_costs.csv")

    errors = check(budget, actual, fixed)
    if errors:
        sys.exit("\n".join(errors))

    out = []
    for row in fixed.itertuples():
        b = budget[budget.month == row.month].set_index("product")
        a = actual[actual.month == row.month].set_index("product").loc[b.index]
        before, after, steps, price, cost = analyse(b, a, row.budget, row.actual)
        out.append({
            "month": row.month,
            "budget": round(before),
            "actual": round(after),
            "steps": {k: round(v) for k, v in steps.items()},
            "comment": comment(before, after, steps, price, cost),
        })

    table = pd.DataFrame([{"Month": o["month"], "Budget": o["budget"], **o["steps"], "Actual": o["actual"], "Comment": o["comment"]} for o in out])
    table.to_excel("report.xlsx", index=False)
    with open("data.js", "w") as f:
        f.write("const MONTHS = " + json.dumps(out, ensure_ascii=False) + ";\n")
    print(table.drop(columns="Comment").to_string(index=False))
    print()
    print(out[0]["comment"])


if __name__ == "__main__":
    main()
