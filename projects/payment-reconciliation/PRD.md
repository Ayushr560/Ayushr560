# Product brief: payment reconciliation

## Problem

At month end, the finance team of an online shop compares three lists: orders in the ledger, payments at the gateway, and credits in the bank. They never agree. Fees are taken out, payouts arrive two days later, and some rows are simply wrong. Sorting this by hand is slow, and a missed payout is real money.

## Who it is for

A finance executive who closes the books for a shop with a few thousand orders a month.

## What it must do

1. Match each order to a payment, safest rule first.
2. Explain the whole gap between the ledger and the bank.
3. Name each problem, give the amount and say what to do next.
4. Ask a person when more than one match is possible.

## What it must never do

- Guess between two possible matches.
- Change the ledger or issue a refund by itself.
- Show a report when the steps don't add up.

## Who decides

| Case | Decision |
| --- | --- |
| Reference matches | Tool |
| No reference, exactly one payment with the same amount and day | Tool, and listed for review |
| No reference, several could fit | Person |
| Refund, claim or correction | Person |

Testing added the review list in the second row. There were 9 wrong matches in 100 months, and each one hid two mistakes.

## How I would measure it

- **Main number:** share of the gap explained at first run.
- **Speed:** hours from month end to closed books.
- **Must not get worse:** wrong matches found later. One is worse than ten questions.

## Not in the first version

Several gateways, foreign currency, part payments, and chargebacks. Each adds new rules, and one gateway in rupees is enough to learn whether finance teams trust the matches.

## Open questions

- How often do references go missing in a real shop? I assumed 2%.
- Would teams accept matches by amount and day, or want to approve each one?
- What does the auditor need to see for a match made by the tool?
