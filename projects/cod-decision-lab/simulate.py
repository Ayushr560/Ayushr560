#!/usr/bin/env python3
"""Simulate cash-on-delivery orders, train a simple risk score, and compare policies.

Every order here is made up. The simulation is tuned so that its totals match the
delivery rates that Meesho published for the year to March 2025. Standard library only.

    python3 simulate.py            # writes data.js, orders.csv and results.json
"""
import bisect, csv, json, math, random

SEED, N = 2026, 60_000
TARGET = {"cod_share": 0.7695, "cod_fail": 0.2230, "prepaid_fail": 0.0272}  # Meesho, FY2025

# Money and effects, in rupees for one order. README.md says where each number comes from.
ASSUME = {
    "margin": 75,           # contribution from a delivered order, before any failed-delivery cost
    "fail_cost": 145,       # cost of an order that never reaches the buyer
    "confirm_cost": 3, "confirm_cut": 0.20, "confirm_lost": 0.01,
    "nudge_discount": 30, "nudge_switch": 0.15, "nudge_effect": 0.50,
    "advance_cut": 0.60, "advance_lost": 0.15,
    "future_loss": 150,     # later profit lost when a buyer gives up at checkout (two orders)
}
ACTIONS = ["allow", "confirm", "nudge", "advance"]
sigmoid = lambda z: 1 / (1 + math.exp(-z))


def true_risk(o, base):
    """The hidden rule that decides how likely an order is to fail. The model never sees it."""
    z = base
    z += 1.10 * min(o["past_failed"], 3)
    z -= 0.35 * min(o["past_delivered"], 6)
    z += 0.55 * (o["address_ok"] == 0)
    z += 0.30 * (o["town"] == "small")
    z += 0.45 * (o["category"] == "fashion")
    z += 0.35 * (o["value"] > 800)
    return z + o["_noise"]


def make_orders(rng):
    rows = []
    for i in range(N):
        cod = rng.random() < TARGET["cod_share"]
        seen = rng.random() < 0.65                       # has the buyer ordered before?
        rows.append({
            "order_id": i + 1,
            "payment": "cod" if cod else "prepaid",
            "town": "small" if rng.random() < (0.68 if cod else 0.45) else "large",
            "category": rng.choices(["fashion", "home", "beauty", "electronics"], [45, 25, 18, 12])[0],
            "value": round(min(3000, max(120, rng.lognormvariate(6.1, 0.5)))),
            "address_ok": int(rng.random() < 0.85),
            "past_delivered": min(12, int(rng.expovariate(0.45))) if seen else 0,
            "past_failed": rng.choices([0, 1, 2, 3], [78, 15, 5, 2])[0] if seen else 0,
            "_noise": rng.gauss(0, 0.6),
        })
    # Shift each payment group until its average risk equals the published rate.
    for pay, goal in (("cod", TARGET["cod_fail"]), ("prepaid", TARGET["prepaid_fail"])):
        group = [o for o in rows if o["payment"] == pay]
        lo, hi = -12.0, 6.0
        for _ in range(40):
            mid = (lo + hi) / 2
            if sum(sigmoid(true_risk(o, mid)) for o in group) / len(group) < goal: lo = mid
            else: hi = mid
        for o in group:
            o["_p"] = sigmoid(true_risk(o, lo))
            o["delivered"] = int(rng.random() >= o["_p"])
    return rows


def features(o, use_town):
    f = [1.0, min(o["past_failed"], 3), min(o["past_delivered"], 6) / 6, 1 - o["address_ok"],
         float(o["category"] == "fashion"), float(o["category"] == "home"), math.log(o["value"]) - 6.1]
    return f + [float(o["town"] == "small")] if use_town else f


def train(rows, use_town, steps=300, rate=1.0):
    """Plain logistic regression by gradient descent."""
    X = [features(o, use_town) for o in rows]
    y = [1 - o["delivered"] for o in rows]
    w = [0.0] * len(X[0])
    for _ in range(steps):
        g = [0.0] * len(w)
        for x, t in zip(X, y):
            e = sigmoid(sum(a * b for a, b in zip(w, x))) - t
            for j, v in enumerate(x): g[j] += e * v
        w = [a - rate * b / len(X) for a, b in zip(w, g)]
    return w


def score(o, w, use_town):
    return sigmoid(sum(a * b for a, b in zip(w, features(o, use_town))))


def auc(scores, fails):
    """Chance that a failed order is scored riskier than a delivered one."""
    good = sorted(s for s, f in zip(scores, fails) if not f)
    bad = [s for s, f in zip(scores, fails) if f]
    wins = sum((bisect.bisect_left(good, s) + bisect.bisect_right(good, s)) / 2 for s in bad)
    return wins / (len(good) * len(bad))


def outcome(action, p, a=ASSUME):
    """Expected (rupees, delivered orders, orders lost at checkout) for one order of risk p."""
    m, c = a["margin"], a["fail_cost"]
    value = lambda q: (1 - q) * m - q * c
    if action == "allow": return value(p), 1 - p, 0.0
    if action == "confirm":
        keep, q = 1 - a["confirm_lost"], p * (1 - a["confirm_cut"])
        return keep * value(q) - a["confirm_cost"] - a["confirm_lost"] * a["future_loss"], keep * (1 - q), a["confirm_lost"]
    if action == "nudge":
        # Prepaid buyers fail less partly because careful buyers choose to prepay.
        # nudge_effect is the share of the gap that paying first really causes.
        q = p - a["nudge_effect"] * max(0.0, p - TARGET["prepaid_fail"])
        s = a["nudge_switch"]
        return ((1 - s) * value(p) + s * (value(q) - (1 - q) * a["nudge_discount"]),
                (1 - s) * (1 - p) + s * (1 - q), 0.0)
    if action == "advance":
        keep, q = 1 - a["advance_lost"], p * (1 - a["advance_cut"])
        return keep * value(q) - a["advance_lost"] * a["future_loss"], keep * (1 - q), a["advance_lost"]
    raise ValueError(action)


def best(p, a=ASSUME): return max(ACTIONS, key=lambda k: outcome(k, p, a)[0])


def evaluate(rows, choose, a=ASSUME):
    """choose(order) picks an action. Results use the true risk, which only a simulation knows."""
    n = len(rows); money = got = lost = 0.0; used = dict.fromkeys(ACTIONS, 0); hit = {"small": [0, 0], "large": [0, 0]}
    for o in rows:
        k = choose(o); r, d, l = outcome(k, o["_p"], a)
        money += r; got += d; lost += l; used[k] += 1
        hit[o["town"]][0] += k == "advance"; hit[o["town"]][1] += 1
    return {"rupees_per_1000": round(money / n * 1000), "delivered_per_1000": round(got / n * 1000, 1),
            "lost_per_1000": round(lost / n * 1000, 1), "used": {k: round(v / n, 4) for k, v in used.items()},
            "advance_small_town": round(hit["small"][0] / hit["small"][1], 4),
            "advance_large_town": round(hit["large"][0] / hit["large"][1], 4)}


def main():
    rng = random.Random(SEED)
    rows = make_orders(rng)
    cod = [o for o in rows if o["payment"] == "cod"]
    half = len(cod) // 2
    learn, test = cod[:half], cod[half:]
    result = {"orders": N, "cod_orders": len(cod), "test_orders": len(test), "assumptions": ASSUME, "models": {}, "policies": {}}
    for name, town in (("with_town", True), ("without_town", False)):
        w = train(learn, town)
        for o in test: o["_s_" + name] = score(o, w, town)
        s = [o["_s_" + name] for o in test]
        ranked = sorted(test, key=lambda o: o["_s_" + name])
        bands = [ranked[i * len(ranked) // 10:(i + 1) * len(ranked) // 10] for i in range(10)]
        result["models"][name] = {
            "auc": round(auc(s, [1 - o["delivered"] for o in test]), 3),
            "calibration": [[round(sum(o["_s_" + name] for o in b) / len(b), 3), round(sum(1 - o["delivered"] for o in b) / len(b), 3)] for b in bands]}
    P = result["policies"]
    for k in ACTIONS: P["all_" + k] = evaluate(test, lambda o, k=k: k)
    P["score_with_town"] = evaluate(test, lambda o: best(o["_s_with_town"]))
    P["score_without_town"] = evaluate(test, lambda o: best(o["_s_without_town"]))
    P["perfect"] = evaluate(test, lambda o: best(o["_p"]))
    # Lowest risk at which each action becomes the best one.
    result["switch_points"] = []
    last = None
    for i in range(1001):
        k = best(i / 1000)
        if k != last: result["switch_points"].append([i / 1000, k]); last = k
    # The least certain number: how many buyers leave when asked for an advance.
    result["checkout_loss_test"] = []
    for lost in (0.03, 0.06, 0.09, 0.12, 0.15, 0.20, 0.25):
        a = {**ASSUME, "advance_lost": lost}
        by_score = evaluate(test, lambda o: best(o["_s_without_town"], a), a)
        result["checkout_loss_test"].append({"lost": lost, "by_score": by_score["rupees_per_1000"], "advance_share": by_score["used"]["advance"],
            "all_advance": evaluate(test, lambda o: "advance", a)["rupees_per_1000"], "all_confirm": evaluate(test, lambda o: "confirm", a)["rupees_per_1000"]})
    json.dump(result, open("results.json", "w"), indent=1)

    keep = [k for k in rows[0] if not k.startswith("_")]
    with open("orders.csv", "w", newline="") as f:
        w = csv.DictWriter(f, keep, extrasaction="ignore"); w.writeheader(); w.writerows(rows[:10_000])
    pack = [[round(o["_s_without_town"] * 1000), round(o["_p"] * 1000), int(o["town"] == "small")] for o in test]
    open("data.js", "w").write("// Made by simulate.py. Each row: risk score x1000, true risk x1000, small town?\n"
        f"window.LAB={json.dumps({'assume': ASSUME, 'prepaidFail': TARGET['prepaid_fail'], 'orders': pack}, separators=(',', ':'))};\n")
    for k, v in P.items(): print(f"{k:20}", v)
    print(result["switch_points"], *result["checkout_loss_test"], {k: v["auc"] for k, v in result["models"].items()}, sep="\n")


if __name__ == "__main__": main()
