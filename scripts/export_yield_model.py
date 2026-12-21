#!/usr/bin/env python3
"""Train the maize high-yield classifier from sample_data.csv and export JSON.

The original rf_credit_risk_model_v2.pkl is not in this repository. This script
uses the same features, target, and RandomForest settings as app.py. The target
is high yield (at least 1.0 ton/ha). The probability is not a repayment
probability.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "sample_data.csv"
OUTPUT = ROOT / "frontend" / "src" / "lib" / "intelligence" / "yield-model.json"

FEATURES = [
    "AgYearStart",
    "ReportedArea_ha_",
    "GPS_lat",
    "GPS_lon",
    "L1_GID",
    "L2_GID",
    "L3_GID",
]
TARGET_SOURCE = "Yield_ton_ha_"
NUMERIC_FEATURES = ["AgYearStart", "ReportedArea_ha_", "GPS_lat", "GPS_lon"]
CATEGORICAL_FEATURES = ["L1_GID", "L2_GID", "L3_GID"]


def build_model() -> Pipeline:
    numeric_pipeline = Pipeline(steps=[("imputer", SimpleImputer(strategy="median"))])
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            (
                "encoder",
                OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1),
            ),
        ]
    )
    preprocessor = ColumnTransformer(
        transformers=[
            ("numeric", numeric_pipeline, NUMERIC_FEATURES),
            ("categorical", categorical_pipeline, CATEGORICAL_FEATURES),
        ]
    )
    classifier = RandomForestClassifier(
        n_estimators=250,
        random_state=42,
        class_weight="balanced",
    )
    return Pipeline(steps=[("preprocessor", preprocessor), ("classifier", classifier)])


def export_tree(tree) -> dict:
    values = []
    for node in tree.value:
        counts = node[0]
        total = float(counts.sum())
        positive = float(counts[1]) if len(counts) > 1 else 0.0
        values.append(0.0 if total == 0 else positive / total)
    return {
        "feature": [int(value) for value in tree.feature],
        "threshold": [float(value) for value in tree.threshold],
        "left": [int(value) for value in tree.children_left],
        "right": [int(value) for value in tree.children_right],
        "positiveProbability": values,
    }


def main() -> None:
    data = pd.read_csv(DATA_FILE)
    missing = [column for column in FEATURES + [TARGET_SOURCE] if column not in data.columns]
    if missing:
        raise SystemExit(f"sample_data.csv is missing columns: {', '.join(missing)}")

    frame = data[FEATURES + [TARGET_SOURCE]].copy()
    frame[TARGET_SOURCE] = pd.to_numeric(frame[TARGET_SOURCE], errors="coerce")
    frame = frame.dropna(subset=[TARGET_SOURCE])
    frame["high_yield"] = (frame[TARGET_SOURCE] >= 1.0).astype(int)
    if len(frame) < 5 or frame["high_yield"].nunique() < 2:
        raise SystemExit("Training data needs both yield classes.")

    features = frame[FEATURES]
    target = frame["high_yield"]

    holdout_model = build_model()
    train_x, test_x, train_y, test_y = train_test_split(
        features,
        target,
        test_size=0.2,
        random_state=42,
        stratify=target,
    )
    holdout_model.fit(train_x, train_y)
    holdout_probability = holdout_model.predict_proba(test_x)[:, 1]
    holdout_prediction = (holdout_probability >= 0.5).astype(int)

    model = build_model()
    model.fit(features, target)

    preprocessor = model.named_steps["preprocessor"]
    numeric_imputer = preprocessor.named_transformers_["numeric"].named_steps["imputer"]
    categorical_pipeline = preprocessor.named_transformers_["categorical"]
    categorical_imputer = categorical_pipeline.named_steps["imputer"]
    encoder = categorical_pipeline.named_steps["encoder"]
    classifier = model.named_steps["classifier"]

    payload = {
        "modelVersion": "rf-high-yield-sample-v2",
        "trainingSource": "sample_data.csv",
        "originalModelFilePresent": False,
        "target": "high_yield",
        "targetDefinition": "Yield_ton_ha_ >= 1.0",
        "notRepaymentProbability": True,
        "features": FEATURES,
        "numericFeatures": NUMERIC_FEATURES,
        "categoricalFeatures": CATEGORICAL_FEATURES,
        "numericMedians": {
            name: float(numeric_imputer.statistics_[index])
            for index, name in enumerate(NUMERIC_FEATURES)
        },
        "categoricalModes": {
            name: str(categorical_imputer.statistics_[index])
            for index, name in enumerate(CATEGORICAL_FEATURES)
        },
        "categories": {
            name: [str(value) for value in encoder.categories_[index]]
            for index, name in enumerate(CATEGORICAL_FEATURES)
        },
        "classes": [int(value) for value in classifier.classes_],
        "trainingRows": int(len(frame)),
        "holdout": {
            "rows": int(len(test_x)),
            "accuracy": float(accuracy_score(test_y, holdout_prediction)),
            "rocAuc": float(roc_auc_score(test_y, holdout_probability)),
            "note": "Holdout metrics describe a separate evaluation split of sample_data.csv. They are not a production accuracy claim, and they are not a repayment forecast.",
        },
        "trees": [export_tree(estimator.tree_) for estimator in classifier.estimators_],
    }

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUTPUT} rows={payload['trainingRows']} trees={len(payload['trees'])}")
    print(
        "holdout accuracy={accuracy:.4f} roc_auc={roc:.4f}".format(
            accuracy=payload["holdout"]["accuracy"],
            roc=payload["holdout"]["rocAuc"],
        )
    )


if __name__ == "__main__":
    main()
