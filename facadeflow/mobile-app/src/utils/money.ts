export function parseExpense(value: string): number | null {
  const raw = value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw.replace(',', '.'));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}
