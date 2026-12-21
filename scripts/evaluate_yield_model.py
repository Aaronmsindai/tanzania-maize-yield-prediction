#!/usr/bin/env python3
"""Evaluate the experimental maize high-yield classifier on sample_data.csv.

The target is high yield (at least 1.0 ton/ha). These metrics are not a
repayment forecast and are not a production accuracy claim.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_yield_model import (
    CATEGORICAL_FEATURES,
    FEATURES,
    NUMERIC_FEATURES,
    TARGET_SOURCE,
    build_model,
)

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "sample_data.csv"
OUTPUT = ROOT / "frontend" / "src" / "lib" / "intelligence" / "yield-evaluation.json"
LEAKAGE_COLUMNS = [
    "Prod_kg_",
    "ProdEst2_kg_",
    "Yield_ton_ha_",
    "YieldUsingGPS_ton_ha_",
    "YieldEst2_ton_ha_",
    "YieldEst2UsingGPS_ton_ha_",
]


def metric_block(y_true, prediction, probability) -> dict:
    matrix = confusion_matrix(y_true, prediction, labels=[0, 1])
    return {
        "accuracy": float(accuracy_score(y_true, prediction)),
        "precision": float(precision_score(y_true, prediction, zero_division=0)),
        "recall": float(recall_score(y_true, prediction, zero_division=0)),
        "f1": float(f1_score(y_true, prediction, zero_division=0)),
        "rocAuc": float(roc_auc_score(y_true, probability)),
        "brier": float(brier_score_loss(y_true, probability)),
        "confusionMatrix": {
            "trueNegative": int(matrix[0, 0]),
            "falsePositive": int(matrix[0, 1]),
            "falseNegative": int(matrix[1, 0]),
            "truePositive": int(matrix[1, 1]),
        },
    }


def calibration_bins(y_true, probability) -> list[dict]:
    observed, predicted = calibration_curve(
        y_true, probability, n_bins=5, strategy="quantile"
    )
    return [
        {"predicted": float(pred), "observed": float(obs)}
        for pred, obs in zip(predicted, observed)
    ]


def alternative_models() -> dict:
    return {
        "logisticRegression": Pipeline(
            steps=[
                ("scale", StandardScaler()),
                (
                    "classifier",
                    LogisticRegression(
                        max_iter=500,
                        class_weight="balanced",
                        random_state=42,
                    ),
                ),
            ]
        ),
        "gradientBoosting": GradientBoostingClassifier(random_state=42),
        "balancedRandomForest": RandomForestClassifier(
            n_estimators=250,
            random_state=42,
            class_weight="balanced",
        ),
    }


def encoded_frame(frame: pd.DataFrame) -> pd.DataFrame:
    encoded = frame[FEATURES].copy()
    for column in ["L1_GID", "L2_GID", "L3_GID"]:
        encoded[column] = encoded[column].astype("category").cat.codes
    return encoded.fillna(encoded.median(numeric_only=True))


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

    leakage_present = [column for column in LEAKAGE_COLUMNS if column in FEATURES]
    encoded = encoded_frame(frame)
    correlations = {
        column: float(encoded[column].corr(target))
        for column in encoded.columns
    }

    alternatives = {}
    encoded_all = encoded_frame(frame)
    train_encoded, test_encoded, _, _ = train_test_split(
        encoded_all,
        target,
        test_size=0.2,
        random_state=42,
        stratify=target,
    )
    for name, model in alternative_models().items():
        model.fit(train_encoded, train_y)
        probability = model.predict_proba(test_encoded)[:, 1]
        prediction = (probability >= 0.5).astype(int)
        cv_scores = cross_val_score(model, encoded_all, target, cv=folds, scoring="accuracy")
        alternatives[name] = {
            **metric_block(test_y, prediction, probability),
            "crossValidationAccuracyMean": float(cv_scores.mean()),
        }

    forest_metrics = metric_block(test_y, forest_prediction, forest_probability)
    importance_names = NUMERIC_FEATURES + CATEGORICAL_FEATURES
    feature_importance = [
        {"feature": name, "importance": float(value)}
        for name, value in zip(
            importance_names,
            forest.named_steps["classifier"].feature_importances_,
        )
    ]
    feature_importance.sort(key=lambda item: item["importance"], reverse=True)
    majority_accuracy = float(accuracy_score(test_y, majority_prediction))
    better_than_baseline = [
        name
        for name, metrics in alternatives.items()
        if metrics["accuracy"] > majority_accuracy
        and metrics["crossValidationAccuracyMean"] > float(target.mean() if target.mean() > 0.5 else 1 - target.mean())
    ]

    payload = {
        "modelVersion": "rf-high-yield-sample-v2",
        "trainingSource": "sample_data.csv",
        "rows": int(len(frame)),
        "missingYieldRows": missing_yield,
        "highYieldShare": float(target.mean()),
        "holdoutRows": int(len(test_x)),
        "classBalance": {
            "highYield": int(target.sum()),
            "notHighYield": int((target == 0).sum()),
        },
        "randomForest": forest_metrics,
        "majorityBaseline": {
            "accuracy": majority_accuracy,
            "rocAuc": float(roc_auc_score(test_y, majority_probability)),
        },
        "crossValidation": {
            "folds": 5,
            "accuracyMean": float(cv_accuracy.mean()),
            "accuracyStd": float(cv_accuracy.std()),
            "rocAucMean": float(cv_auc.mean()),
            "rocAucStd": float(cv_auc.std()),
        },
        "calibration": {
            "brier": forest_metrics["brier"],
            "bins": calibration_bins(test_y, forest_probability),
        },
        "leakageCheck": {
            "featureColumns": FEATURES,
            "excludedOutcomeColumnsPresentInFeatures": leakage_present,
            "featureTargetCorrelations": correlations,
            "note": (
                "Training features exclude recorded yield and production totals. "
                "A correlation is not proof of leakage, but yield columns are kept out of the feature set."
            ),
        },
        "featureImportance": {
            "method": "mean decrease in impurity from the holdout random forest",
            "note": (
                "Importance ranks features used by this experimental yield-class model. "
                "It is not a credit score and it is not a repayment factor."
            ),
            "features": feature_importance,
        },
        "reproducibility": {
            "randomState": 42,
            "holdoutShare": 0.2,
            "crossValidationFolds": 5,
            "command": "python3 scripts/evaluate_yield_model.py",
        },
        "alternativeModels": alternatives,
        "modelReplacement": {
            "replaced": False,
            "reason": (
                "No alternative is adopted unless it beats the majority-class baseline "
                "on both the holdout split and cross-validation. The exported model stays "
                "the existing random forest."
                if not better_than_baseline
                else "An alternative beat the baseline, but replacement still requires a separate review."
            ),
            "candidatesBeatingBaseline": better_than_baseline,
        },
        "notRepaymentProbability": True,
        "limitations": [
            "The sample has 500 Tanzania maize observations and is not a national credit dataset.",
            "The high-yield class is the minority class.",
            "Holdout and cross-validation accuracy remain below the majority-class baseline.",
            "The probability estimates the high-yield class. It is not a repayment probability.",
            "A lending decision still requires human review.",
        ],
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
