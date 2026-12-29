# Payment reconciliation

Matches an online shop's orders with its payment gateway and its bank, and explains the gap between them. **[Open the live page](https://ayushr560.github.io/Ayushr560/projects/payment-reconciliation/)** or read the [product brief](PRD.md).

```
python make_data.py    # one month of made-up payments, with 82 mistakes
python reconcile.py    # finds them and writes data.js
python stress.py       # repeats the test on 100 other months
```

It needs only Python. The rules are in [checks.sql](checks.sql).

## Results

| 100 made-up months | Mistakes |
| --- | --- |
| Put in | 8,200 |
| Found | 8,031 (98%) |
| Sent to a person | 151 |
| Missed | 18 |
| False alarms | 0 |

In every month, the steps from the ledger to the bank add up with nothing left over.

The 18 misses come from 9 wrong matches. An order that was never paid had the same amount and day as a payment that was never recorded, so the tool paired them. That is why the work list now shows every match made without a reference, for a person to check.

I made both the mistakes and the rules, so real data would be harder. Built with Claude in December 2026.
