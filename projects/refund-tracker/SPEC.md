# Spec: where is my money?

One screen in a payments app for a payment that failed after the money left the account.

## Problem

The customer sees "failed", the balance is lower, and nobody says when the money comes back. They pay again, call support, or give up. The rule already gives a date and a daily payment for delay. The app can simply show both.

## The rule

RBI (Digital Payments – Customer Protection) Directions, 2026, dated 24 December 2026. Checked on 29 December 2026.

- UPI to a shop, cards and ATMs: money back within 5 days of the payment.
- UPI and IMPS transfers, and payments within one wallet: within 1 day.
- After that, ₹100 for each day of delay.
- It is paid without the customer asking.
- The first day is the calendar date of the payment.
- If the deadline is missed, the customer can complain to the RBI Ombudsman.

## What the screen shows

| State | Main line | Action |
| --- | --- | --- |
| Waiting | Your money will be back by *date* | None needed. Remind me on that day |
| Late | *n* days late. ₹*x* is due so far | Raise a complaint, with the details filled in |
| Back on time | Your money came back on *date* | Pay again |
| Back late | Your money came back *n* days late. ₹*x* is due | Report it if the ₹*x* is missing |

## Decisions

1. **Show a date, not "5 to 7 working days".** The rule counts calendar days, and a date needs no counting.
2. **Say "you don't need to do anything" while there is time.** I expect this to be the main question in support calls, and it needs checking.
3. **Do not offer "pay again" at the top while the first payment is unresolved.** It invites paying twice.
4. **Count the ₹100 in public.** It is a cost to the bank or the app, and showing it builds trust.

## Hard cases

- **Transfers.** Under paragraph 4.4, the compensation for a transfer that was debited and never credited is for the person who should have received it. The screen must say so, or both sides will expect it.
- **The shop did get the money.** Then it is a normal refund from the shop and this rule does not apply.
- **The customer's own mistake**, such as a wrong UPI ID that belongs to someone. Not covered.
- **Payments abroad.** Not covered.
- **The bank says it was credited and the customer can't see it.** Show the reference number and a way to dispute.

## How to measure it

- **Main number:** support contacts for each 1,000 failed payments.
- **Also:** share of failed payments returned by the date shown.
- **Must not get worse:** people paying twice for the same thing.

## Before building

I have not tested this with users yet. First, ask five people about their last failed payment: what they saw, what they did, and who they called.
