export const DEFAULT_CROPS = [
  "Maize",
  "Rice",
  "Beans",
  "Sunflower",
  "Cassava",
  "Coffee",
  "Cotton",
] as const;

export function normaliseCropName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function isKnownCrop(value: string, extraCrops: string[] = []) {
  const needle = normaliseCropName(value).toLowerCase();
  return [...DEFAULT_CROPS, ...extraCrops].some(
    (crop) => crop.toLowerCase() === needle,
  );
}
