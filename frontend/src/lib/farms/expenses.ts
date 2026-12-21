export type ExpenseBreakdown = {
  seeds: number | null;
  fertilizer: number | null;
  pesticide: number | null;
  labour: number | null;
  machinery: number | null;
  irrigation: number | null;
  transport: number | null;
  other: number | null;
};

export function sumExpenseBreakdown(costs: ExpenseBreakdown) {
  const values = Object.values(costs);
  if (values.every((value) => value === null)) {
    return null;
  }

  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}
