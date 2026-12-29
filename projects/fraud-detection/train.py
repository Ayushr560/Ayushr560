import json

import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

REVIEW_COST = 2  # euros to check one payment, my assumption


def load():
    df = pd.read_csv("data/creditcard.csv")
    print(len(df), "payments,", df.Class.sum(), "frauds")
    df = df.drop_duplicates()
    print(len(df), "after removing repeats,", df.Class.sum(), "frauds")
    return df.sort_values("Time", kind="stable").reset_index(drop=True)


def split(df):
    # oldest 60% to train, next 20% to choose, newest 20% to test
    a, b = int(len(df) * 0.6), int(len(df) * 0.8)
    return df[:a], df[a:b], df[b:]


def features(df):
    return df.drop(columns=["Class", "Time"])


def at_threshold(df, score, t):
    flagged = score >= t
    fraud = df.Class == 1
    caught = flagged & fraud
    return {
        "threshold": round(float(t), 4),
        "flagged": int(flagged.sum()),
        "caught": int(caught.sum()),
        "recall": round(caught.sum() / fraud.sum(), 3),
        "precision": round(caught.sum() / max(flagged.sum(), 1), 3),
        "money_saved": round(df.Amount[caught].sum()),
    }


def best_threshold(df, score):
    # the threshold that saves the most after paying for the checks
    best, best_gain = 1, 0
    for i in range(1, 1000):
        r = at_threshold(df, score, i / 1000)
        gain = r["money_saved"] - r["flagged"] * REVIEW_COST
        if gain > best_gain:
            best, best_gain = i / 1000, gain
    return best


train, val, test = split(load())
print("frauds in train, val, test:", train.Class.sum(), val.Class.sum(), test.Class.sum())

models = {
    "logistic regression": make_pipeline(
        StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=1000)
    ),
    "random forest": RandomForestClassifier(
        n_estimators=300, min_samples_leaf=2, class_weight="balanced_subsample",
        n_jobs=-1, random_state=1,
    ),
}

scores = {}
for name, model in models.items():
    model.fit(features(train), train.Class)
    p = model.predict_proba(features(val))[:, 1]
    scores[name] = round(average_precision_score(val.Class, p), 3)
    print(name, "validation average precision", scores[name])

winner = max(scores, key=scores.get)
model = models[winner]
val_score = pd.Series(model.predict_proba(features(val))[:, 1], index=val.index)
test_score = pd.Series(model.predict_proba(features(test))[:, 1], index=test.index)

money = best_threshold(val, val_score)
frauds = val_score[val.Class == 1].sort_values()
high_recall = frauds.iloc[int(len(frauds) * 0.1)]  # keeps 90% of validation frauds

results = {
    "model": winner,
    "validation": scores,
    "test_average_precision": round(average_precision_score(test.Class, test_score), 3),
    "test_payments": len(test),
    "test_frauds": int(test.Class.sum()),
    "test_fraud_amount": round(test.Amount[test.Class == 1].sum()),
    "review_cost": REVIEW_COST,
    "best_for_money": at_threshold(test, test_score, money),
    "high_recall": at_threshold(test, test_score, high_recall),
}
print(json.dumps(results, indent=2))
json.dump(results, open("results.json", "w"), indent=2)

# points for the chart on the web page: check the n riskiest payments
order = test_score.sort_values(ascending=False).index
ranked = test.loc[order]
curve = []
for n in [25, 50, 75, 100, 125, 150, 200, 300, 500, 750, 1000, 2000, 3000, 4000, 5000, 6500, 8000, 10000]:
    top = ranked[:n]
    hit = top[top.Class == 1]
    curve.append([n, len(hit), round(hit.Amount.sum())])
with open("curve.js", "w") as f:
    f.write("const CURVE = " + json.dumps(curve) + ";\n")
    f.write("const TEST = " + json.dumps([len(test), int(test.Class.sum()), results["test_fraud_amount"]]) + ";\n")
