#!/usr/bin/env python3
"""Evaluate the experimental maize high-yield classifier on sample_data.csv.

The target is high yield (at least 1.0 ton/ha). These metrics are not a
repayment forecast and are not a production accuracy claim.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_yield_model import FEATURES, TARGET_SOURCE, build_model

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "sample_data.csv"
OUTPUT = ROOT / "frontend" / "src" / "lib" / "intelligence" / "yield-evaluation.json"


def main() -> None:
    data = pd.read_csv(DATA_FILE)
    frame = data[FEATURES + [TARGET_SOURCE]].copy()
    frame[TARGET_SOURCE] = pd.to_numeric(frame[TARGET_SOURCE], errors="coerce")
    missing_yield = int(frame[TARGET_SOURCE].isna().sum())
    frame = frame.dropna(subset=[TARGET_SOURCE])
    frame["high_yield"] = (frame[TARGET_SOURCE] >= 1.0).astype(int)

    features = frame[FEATURES]
    target = frame["high_yield"]
    train_x, test_x, train_y, test_y = train_test_split(
        features,
        target,
        test_size=0.2,
        random_state=42,
        stratify=target,
    )

    forest = build_model()
    forest.fit(train_x, train_y)
    forest_probability = forest.predict_proba(test_x)[:, 1]
    forest_prediction = (forest_probability >= 0.5).astype(int)

    majority = DummyClassifier(strategy="most_frequent", random_state=42)
    majority.fit(train_x, train_y)
    majority_prediction = majority.predict(test_x)
    majority_probability = majority.predict_proba(test_x)[:, 1]

    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_accuracy = cross_val_score(build_model(), features, target, cv=folds, scoring="accuracy")
    cv_auc = cross_val_score(build_model(), features, target, cv=folds, scoring="roc_auc")

    payload = {
        "modelVersion": "rf-high-yield-sample-v2",
        "trainingSource": "sample_data.csv",
        "rows": int(len(frame)),
        "missingYieldRows": missing_yield,
        "highYieldShare": float(target.mean()),
        "holdoutRows": int(len(test_x)),
        "randomForest": {
            "accuracy": float(accuracy_score(test_y, forest_prediction)),
            "rocAuc": float(roc_auc_score(test_y, forest_probability)),
        },
        "majorityBaseline": {
            "accuracy": float(accuracy_score(test_y, majority_prediction)),
            "rocAuc": float(roc_auc_score(test_y, majority_probability)),
        },
        "crossValidation": {
            "folds": 5,
            "accuracyMean": float(cv_accuracy.mean()),
            "accuracyStd": float(cv_accuracy.std()),
            "rocAucMean": float(cv_auc.mean()),
            "rocAucStd": float(cv_auc.std()),
        },
        "notRepaymentProbability": True,
        "note": (
            "Holdout metrics describe a stratified split of sample_data.csv. "
            "They are experimental, weaker than a production credit model, "
            "and they are not a repayment forecast."
        ),
    }
    OUTPUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
