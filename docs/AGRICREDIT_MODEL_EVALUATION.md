# Experimental maize yield-class evaluation

Reproduce the evaluation with:

```bash
python3 scripts/evaluate_yield_model.py
```

The script writes `frontend/src/lib/intelligence/yield-evaluation.json`.

## Target

The model estimates whether recorded maize yield is at least 1.0 ton per hectare. That output is not a repayment probability.

## Sample

- File: `sample_data.csv`
- Rows with yield: 500
- High-yield share: 30.2%
- Majority-class baseline accuracy on the holdout split: 70.0%

## Holdout random forest

- Accuracy: 60.0%
- Precision: 32.1%
- Recall: 30.0%
- ROC AUC: 0.558
- Brier score: 0.245
- Confusion matrix: 51 true negatives, 19 false positives, 21 false negatives, 9 true positives

Five-fold stratified cross-validation accuracy remains 61.6%.

## Leakage check

Training features are agricultural year, reported area, GPS coordinates, and geographic identifiers. Recorded yield and production totals are excluded from the feature set.

## Alternatives

Logistic regression, gradient boosting, and a balanced random forest were compared on the same split. None beat the majority-class baseline on both holdout accuracy and cross-validation accuracy. The exported model was not replaced.

## Calibration

The holdout probabilities are poorly calibrated: higher predicted probabilities did not consistently match the observed high-yield rate. The score should be shown as an experimental indicator for human review.

## Feature importance

Importance ranks features used by this experimental yield-class model. It is not a credit score and it is not a repayment factor.

- ReportedArea_ha_: 20.2%
- GPS_lat: 19.5%
- GPS_lon: 19.4%
- L3_GID: 15.7%
- L2_GID: 11.7%
- AgYearStart: 7.8%
- L1_GID: 5.8%


## Reproducibility

The evaluation uses random state 42, a 20% stratified holdout, and five-fold stratified cross-validation. Re-run `python3 scripts/evaluate_yield_model.py` to regenerate `frontend/src/lib/intelligence/yield-evaluation.json`.

## Decision rule

Do not approve or reject a loan from this model alone.
