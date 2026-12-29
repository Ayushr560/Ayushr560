# Refund tracker

You paid, it failed, and the money is gone. This shows when it must come back and what is due if it is late, using the RBI rule of 24 December 2026. **[Try it](https://ayushr560.github.io/Ayushr560/projects/refund-tracker/)** or read the [spec](SPEC.md).

- [rules.js](rules.js) holds the rule and the date sums.
- `node test.js` checks the edges: the last day, the new year, a leap day.

Source: [RBI Directions, 2026](https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13807), checked on 29 December 2026. It is a design project and not legal advice. Built with Claude.
