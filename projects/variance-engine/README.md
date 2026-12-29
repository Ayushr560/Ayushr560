# Budget variance engine

Compares budget and actual results, splits the profit gap into volume, mix, price, unit cost and fixed cost, and drafts a comment for each month. **[Try the live page](https://ayushr560.github.io/Ayushr560/projects/variance-engine/)**

```
pip install -r requirements.txt
python make_data.py    # makes a fictional company
python variance.py     # writes report.xlsx
pytest
```

- Bad input stops the run: repeated rows, missing or negative numbers, months that don't match.
- The five causes must add up to the whole gap, or there is no report.
- Volume uses the budget's average margin. Mix is what is left once total units are fixed.

The company and its numbers are made up. This was written with Claude in December 2026 and holds no code, data or methods from any employer.
