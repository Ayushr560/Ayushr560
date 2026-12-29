#!/usr/bin/env python3
"""Rebuilds the report's equity valuation and gold-store case, then changes one step at a time.
Amounts are in millions of rupees. Standard library only."""
from math import erf, exp, log, sqrt

KE, G, SHARES, PRICE = 0.1061, 0.07, 2855.99, 241.55
FCFE = [-1794, 9181]                 # FY26, FY27
SALES_FY27, MULTIPLE = 129_246, 5.48  # FY27 sales = EBITDA 11,761 / 9.1% margin; Nykaa's own market cap / sales


def per_share(terminal, ke=KE):
    return (FCFE[0] / (1 + ke) + (FCFE[1] + terminal) / (1 + ke) ** 2) / SHARES

def growth_terminal(g=G, ke=KE): return FCFE[1] * (1 + g) / (ke - g)

def implied_growth(target, ke=KE):
    """Growth for ever that makes the cash flows worth `target` a share."""
    t = (target * SHARES - FCFE[0] / (1 + ke)) * (1 + ke) ** 2 - FCFE[1]
    return (t * ke - FCFE[1]) / (t + FCFE[1])

def npv(flows, k): return sum(f / (1 + k) ** i for i, f in enumerate(flows))

# Gold jewellery pilot: 5 stores. Cost of equity 13.9%, growth 7%.
GK, PILOT = 0.139, [-2132.50, -135.04, -157.66, -183.80, -213.98, 60.50]
REPORT_TERMINAL = 4900.54            # (after-tax profit + depreciation) x 1.07 / (cost of equity - 7%)
with_terminal = lambda t: npv(PILOT[:5] + [PILOT[5] + t], GK)

def call(s, x, t, r, v):
    n = lambda z: (1 + erf(z / sqrt(2))) / 2
    d1 = (log(s / x) + (r + v * v / 2) * t) / (v * sqrt(t))
    return s * n(d1) - x * exp(-r * t) * n(d1 - v * sqrt(t))

if __name__ == "__main__":
    report = per_share(MULTIPLE * SALES_FY27)
    print(f"Report's method, sales multiple at the end : {report:7.2f} a share (report: 204.77)")
    print(f"Same cash flows, 7% growth for ever        : {per_share(growth_terminal()):7.2f}")
    t = MULTIPLE * SALES_FY27
    print(f"Share of value that comes after FY27       : {t / (1 + KE) ** 2 / (report * SHARES):.1%}")
    print(f"Growth for ever that gives 204.77          : {implied_growth(204.77):.2%}")
    print(f"Growth for ever that gives the price 241.55: {implied_growth(PRICE):.2%}")
    print(f"Pilot NPV, report's end value              : {with_terminal(REPORT_TERMINAL):9.1f} (report: -34)")
    print(f"Pilot NPV, end value from year-5 cash flow : {with_terminal(PILOT[5] * (1 + G) / (GK - G)):9.1f}")
    print(f"Option value                               : {call(11777.55, 19051.29, 2, .0642, .162):9.1f} (report: 85.0)")
    for ke in (.10, .1061, .12, .13): print(ke, [round(per_share(growth_terminal(g, ke), ke)) for g in (.04, .05, .06, .07, .08)])
