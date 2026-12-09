/** Backend monetary values are decimal strings; API adapters normalize to number. */
export function formatAmount(value: number): string {
  return value.toFixed(2)
}
