# QR self-checkout

A 2022 design for small supermarkets: scan the shelf code, pay on the phone, show a code at the exit. The target was 30% less waiting. **[Try it, and test the target](https://ayushr560.github.io/Ayushr560/projects/self-checkout/)**

`python simulate.py` runs 300 busy evenings with 100 shoppers an hour and 3 counters:

| Shoppers who use it | Average wait |
| --- | --- |
| None | 3.0 min |
| 5% | 1.8 min |
| 10% | 1.1 min |
| 30% | 0.3 min |
| None, but one more counter | 0.3 min |

The app helps most when the counters are nearly full. One more counter does about as much, so the app fits shops with no room or staff for it. Scan and payment times are assumptions. The live page uses its own random numbers, so its results differ slightly.

Rebuilt with Claude in December 2026 from my 2022 design.
