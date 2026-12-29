# Card fraud detection

Finds fraudulent card payments in a public set of 284,807 real, anonymous transactions, and shows what each extra fraud costs to catch. **[Try the live page](https://ayushr560.github.io/Ayushr560/projects/fraud-detection/)**

## Results on the newest 20% of payments

| Setting | Frauds caught (of 74) | Payments flagged | Flags that are fraud |
| --- | --- | --- | --- |
| Best for money, at €2 a check | 63 (85%) | 288 | 22% |
| High recall | 69 (93%) | 6,520 | 1% |

The model is logistic regression. It beat a random forest on the validation payments, 0.773 against 0.764 in average precision. Both settings were chosen on the validation payments, not on the test.

## Run it

```
pip install -r requirements.txt
python get_data.py    # 144 MB
python train.py       # about a minute
```

## Choices

- Repeated rows are removed first, so the same payment can't be in both training and test.
- The split follows time: oldest 60% to train, next 20% to choose, newest 20% to test.
- I look at precision and recall. Accuracy says nothing when 1 payment in 600 is fraud.

## Limits

The data covers two days in September 2013 and most columns are hidden. The test has only 74 frauds, so the figures would move with another sample.

I first did this project in 2023 and no longer have that code. This version was rebuilt with Claude in December 2026, and the results are its own. Data: Machine Learning Group, Université Libre de Bruxelles.
