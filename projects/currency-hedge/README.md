# Currency hedge

An importer owes dollars in a few months. This compares four choices: do nothing, cover part of it, lock the full amount with a forward, or buy an option. **[Try it](https://ayushr560.github.io/Ayushr560/projects/currency-hedge/)**

- [hedge.js](hedge.js) has the sums: the forward from the gap in interest rates, and the option from the Garman-Kohlhagen formula.
- `node test.js` checks them against a sum done by hand and a textbook option price.

The starting rates are examples, not market quotes. A bank adds its own margin, which is not included. This is a learning tool and not advice. Built with Claude in December 2026.
