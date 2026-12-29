# Product brief: the right step for each cash order

**Decision needed:** approve a two-week test of order confirmation, and a smaller test of asking for an advance.

## Problem

About one in five cash orders never reaches the buyer. The shop pays for shipping both ways and earns nothing. Treating every buyer as a risk would push away the good ones.

## Who it is for

- **A first-time buyer in a small town**, who wants to see the product before paying.
- **The seller**, whose stock is stuck in transit when an order fails.
- **The operations team**, who need one clear rule and a way to change it.

## Goal and measures

| | Measure | Definition |
| --- | --- | --- |
| Main | Rupees earned per 1,000 cash orders started | Includes buyers who leave when asked to do more |
| Supporting | Delivery success rate | Delivered orders / shipped orders |
| Must not get worse | Orders placed by new buyers | Compared with the control group |
| Must not get worse | Gap in advance requests between small and large towns | No more than 2 percentage points |

The main measure is money, not delivery rate. Asking everyone for an advance lowers failures, but in the simulation it earns less than doing nothing.

## What it does

1. Score each cash order when it is placed, using the buyer's order history, address quality, category and value.
2. Choose one step: send it, confirm it, or ask for a small advance.
3. Show the buyer a plain reason and the refund rule before asking for money.
4. Fall back to "send it" if the score is late or missing. A checkout must never wait for it.
5. Record the score, the step and the result, so that each rule can be checked later.

## Left out on purpose

- **Blocking buyers from cash on delivery.** A wrong score would shut out a good buyer, who cannot prove it wrong.
- **Town or PIN code in the score.** It adds almost nothing and treats small towns worse.
- **Prepaid discounts.** The simulation shows a loss.

## Order of work

| Stage | What ships | Move on when |
| --- | --- | --- |
| 1 | Confirm every cash order by message | Failures fall and new-buyer orders hold |
| 2 | Test the advance on the riskiest orders only | We know how many buyers leave |
| 3 | Risk score chooses the step | It beats confirming everyone in a test |

## Risks

| Risk | What we do |
| --- | --- |
| A new buyer has no history, so the score is weak | Confirm, do not ask for money |
| Buyers think the advance is a scam | Ask inside the app, never by phone, and show the refund rule |
| Old scores drift as buyers change | Compare predicted and real failure each week |

## Open questions

- What does a failed order really cost, by category?
- How many buyers come back after they are asked for an advance?
