# Cash-on-delivery decision lab

Which cash orders should a shop send, confirm, or ask an advance for? [Open the live lab](https://ayushr560.github.io/Ayushr560/projects/cod-decision-lab/) · [Product brief](PRD.md) · [Test plan](EXPERIMENT.md) · [Metric definitions in SQL](metrics.sql)

## The problem

In the year to March 2025, 76.95% of the orders Meesho shipped were cash on delivery. Of those, 22.30% never reached the buyer, against 2.72% of prepaid orders ([prospectus](https://nsearchives.nseindia.com/corporate/ADV_INE0VDM01015_09DEC2025.pdf)). Stopping cash on delivery is not an answer, because many buyers will not pay a new shop first.

## What I found, on simulated orders

| Rule for cash orders | Rupees per 1,000 orders | Delivered per 1,000 |
| --- | --- | --- |
| Send everything | 25,685 | 776 |
| Offer everyone a prepaid discount | 25,004 | 791 |
| Ask everyone for an advance | 24,483 | 774 |
| Confirm every order | 30,693 | 813 |
| **Choose by risk score** | **33,638** | **822** |
| Perfect knowledge of risk (the limit) | 35,285 | 827 |

1. **Confirm orders first, without a model.** It gives 63% of the gain of the full score.
2. **Test the advance before building around it.** If 6% of buyers leave when asked, the best rule asks 90% of orders. At 15%, it asks 16%. This number decides the product.
3. **Drop the prepaid discount.** It earns less than doing nothing, because it also goes to orders that would have arrived anyway.
4. **Leave the town out of the score.** With it, 20% of small-town orders are asked for an advance, against 13% in large towns. Without it both are 16%, and the cost is ₹56 per 1,000 orders.

## Where the numbers come from

| Starting number | Value | Source |
| --- | --- | --- |
| Share of cash orders, failure rates | 76.95%, 22.30%, 2.72% | Meesho prospectus, year to March 2025 |
| Cost of a failed delivery | ₹145 | ClickPost's [modelled cost](https://www.clickpost.ai/blog/ecommerce-rto-statistics-india) of ₹350 on a ₹1,200 order, scaled to ₹500 |
| Prepaid discount | ₹30 | Within ClickPost's ₹20 to ₹50 range |
| Buyers who take the discount | 15% | Low end of a [vendor's claim](https://base.com/en-IN/blog/cod-return-rates-by-product-category-in-india-2026-report/) of 15 to 22% |
| Failures avoided by confirming | 20% | Within the same vendor's claim of 18 to 25% for WhatsApp messages |
| Buyers lost when asked for an advance | 15% | My assumption. ClickPost estimates 4 to 7%, but for brands whose buyers may trust them more |
| Earned on a delivered order | ₹75 | My assumption: 15% of ₹500 |
| Failures avoided by an advance | 60% | My assumption |
| Later profit lost with each lost buyer | ₹150 | My assumption: two orders |
| Cost of confirming, and buyers lost by it | ₹3, 1% | My assumption |
| Share of the prepaid gap caused by paying first | 50% | My assumption |

Vendor claims have no published method, so treat them as guesses to test.

## Limits

- The orders are made up. Only the totals match Meesho's published rates, and the link between a buyer's history and failure is invented. The results show a way to decide, not what a real shop would earn.
- The risk score separates failed from delivered orders only moderately (AUC 0.68, where 0.5 is chance).
- Returns after delivery are not counted.

## Run it

```
python3 simulate.py   # makes orders.csv, results.json and data.js, in about 20 seconds
python3 check.py      # runs metrics.sql and checks the results
python3 -m http.server
```

Only the Python standard library is needed. `orders.csv` holds 10,000 of the 60,000 simulated orders.

## How it was built

I brought the problem and the finance view. Claude, an AI model, did much of the research and analysis and wrote most of the code.
