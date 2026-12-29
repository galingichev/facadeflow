// NUMERIC(12,2): validate the entire input before converting it.
export function parseMoney(value: string): number | null {
  const raw = value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw.replace(',', '.'));
  return amount < 1e10 ? amount : null;
}

export function parseExpense(value: string): number | null {
  const amount = parseMoney(value);
  return amount != null && amount > 0 ? amount : null;
}
