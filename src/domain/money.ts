/** Round to paise (2 dp) for display / tax totals. Intermediate math may stay float. */
export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function clampMoney(n: number, min = 0): number {
  return roundMoney(Math.max(min, n))
}
