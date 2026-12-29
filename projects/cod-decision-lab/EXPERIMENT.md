# Test plan

## Test 1: does confirming orders work?

- **Idea:** a message that asks the buyer to confirm will cut failed cash deliveries.
- **Groups:** half of buyers get the message and half do not. Split by buyer, not by order, so each person sees one rule.
- **Main measure:** rupees earned per 1,000 cash orders started.
- **Size:** 26,757 buyers in each group finds a fall in failures from 22.3% to 21.3% (80% power, 5% level, two-sided, one order each). The [live lab](https://ayushr560.github.io/Ayushr560/projects/cod-decision-lab/) works out other sizes.
- **Length:** at least 14 days of entry, then wait until the last orders are delivered or returned. Reading the result early would miss slow failures.

## Test 2: how many buyers leave when asked for an advance?

- **Idea:** asking for an advance on risky orders saves more than it loses.
- **Groups:** only orders in the riskiest 16% enter. Half are asked for an advance and half get a message.
- **Main measure:** the same.
- **Also read:** checkout completion, and whether buyers who left return within 60 days.

## What we will do with each result

| Result | Decision |
| --- | --- |
| Confirming earns more, new-buyer orders hold | Ship it to everyone |
| Confirming cuts failures but new-buyer orders fall | Do not ship. Try a softer message |
| No clear difference | Do not ship. Keep the simpler flow |
| Fewer than about 9% leave when asked for an advance | Widen the advance to more orders |
| About 9% to 20% leave | Keep it for the riskiest orders |
| More than about 20% leave | The gain is too small to be worth the effort. Rely on confirming |

The 9% and 20% lines come from the simulation, so set them again with real costs before the test starts.

## Rules that keep the test honest

1. Write down the main measure and the end date before starting.
2. Check that the two groups are the same size. If they differ by more than chance, stop and find the fault.
3. Do not stop early because the result looks good.
4. Stop early only for harm: new-buyer orders down by 5% or more, or a rise in complaints.
