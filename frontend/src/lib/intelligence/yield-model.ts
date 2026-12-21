import "server-only";
import model from "./yield-model.json";
import evaluation from "./yield-evaluation.json";

export type YieldAssessmentInput = {
  AgYearStart: number | null;
  ReportedArea_ha_: number | null;
  GPS_lat: number | null;
  GPS_lon: number | null;
  L1_GID: string | null;
  L2_GID: string | null;
  L3_GID: string | null;
};

type YieldModel = {
  modelVersion: string;
  trainingSource: string;
  originalModelFilePresent: boolean;
  targetDefinition: string;
  notRepaymentProbability: boolean;
  features: string[];
  numericFeatures: string[];
  categoricalFeatures: string[];
  numericMedians: Record<string, number>;
  categoricalModes: Record<string, string>;
  categories: Record<string, string[]>;
  trainingRows: number;
  holdout: {
    rows: number;
    accuracy: number;
    rocAuc: number;
    note: string;
  };
  trees: Array<{
    feature: number[];
    threshold: number[];
    left: number[];
    right: number[];
    positiveProbability: number[];
  }>;
};

const yieldModel = model as YieldModel;

function encodeInput(input: YieldAssessmentInput) {
  const numeric = yieldModel.numericFeatures.map((name) => {
    const value = input[name as keyof YieldAssessmentInput];
    if (typeof value !== "number" || Number.isNaN(value)) {
      return yieldModel.numericMedians[name];
    }
    return value;
  });

  const categorical = yieldModel.categoricalFeatures.map((name) => {
    const raw = input[name as keyof YieldAssessmentInput];
    const value =
      typeof raw === "string" && raw.trim()
        ? raw.trim()
        : yieldModel.categoricalModes[name];
    const index = yieldModel.categories[name].indexOf(value);
    return index === -1 ? -1 : index;
  });

  return [...numeric, ...categorical];
}

function predictTree(
  tree: YieldModel["trees"][number],
  features: number[],
) {
  let node = 0;
  while (tree.left[node] !== -1) {
    const feature = tree.feature[node];
    node =
      features[feature] <= tree.threshold[node]
        ? tree.left[node]
        : tree.right[node];
  }
  return tree.positiveProbability[node];
}

export function getYieldModelStatus() {
  return {
    available: yieldModel.trees.length > 0,
    modelVersion: yieldModel.modelVersion,
    trainingSource: yieldModel.trainingSource,
    originalModelFilePresent: yieldModel.originalModelFilePresent,
    targetDefinition: yieldModel.targetDefinition,
    trainingRows: yieldModel.trainingRows,
    holdout: yieldModel.holdout,
    majorityBaselineAccuracy: evaluation.majorityBaseline.accuracy,
    crossValidation: evaluation.crossValidation,
    holdoutPrecision: evaluation.randomForest.precision,
    holdoutRecall: evaluation.randomForest.recall,
    holdoutBrier: evaluation.randomForest.brier,
    modelReplaced: evaluation.modelReplacement.replaced,
    featureImportance: evaluation.featureImportance.features,
    featureImportanceNote: evaluation.featureImportance.note,
  };
}

export function predictHighYieldProbability(input: YieldAssessmentInput) {
  if (yieldModel.trees.length === 0) {
    return null;
  }

  const features = encodeInput(input);
  const total = yieldModel.trees.reduce(
    (sum, tree) => sum + predictTree(tree, features),
    0,
  );
  return total / yieldModel.trees.length;
}
