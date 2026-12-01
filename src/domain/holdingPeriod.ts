import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { GainKind, TaxRules } from './types'
import { DEFAULT_TAX_RULES } from './types'

export function holdingDays(buyDate: string, sellDate: string): number {
  return differenceInCalendarDays(parseISO(sellDate), parseISO(buyDate))
}

export function isLtcgEligible(
  buyDate: string,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): boolean {
  return holdingDays(buyDate, asOfDate) >= rules.ltcgHoldingDays
}

/** First calendar date on which a lot bought on `buyDate` is LTCG-eligible. */
export function ltcgEligibleFromDate(
  buyDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): string {
  return format(addDays(parseISO(buyDate), rules.ltcgHoldingDays), 'yyyy-MM-dd')
}

/**
 * Remaining qty that is still short-term as of `asOfDate`, grouped by the date
 * each tranche becomes LTCG-eligible (soonest first).
 */
export function upcomingLtcgByDate(
  lots: Array<{ buyDate: string; remainingQty: number }>,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): Array<{ eligibleFrom: string; quantity: number }> {
  const byDate = new Map<string, number>()
  for (const lot of lots) {
    if (lot.remainingQty <= 0) continue
    if (isLtcgEligible(lot.buyDate, asOfDate, rules)) continue
    const eligibleFrom = ltcgEligibleFromDate(lot.buyDate, rules)
    byDate.set(eligibleFrom, (byDate.get(eligibleFrom) ?? 0) + lot.remainingQty)
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([eligibleFrom, quantity]) => ({ eligibleFrom, quantity }))
}

export function classifyGain(
  buyDate: string,
  sellDate: string,
  gainAmount: number,
  rules: TaxRules = DEFAULT_TAX_RULES,
): GainKind {
  const days = holdingDays(buyDate, sellDate)
  const isLong = days >= rules.ltcgHoldingDays
  if (gainAmount >= 0) {
    return isLong ? 'LTCG' : 'STCG'
  }
  return isLong ? 'LTCL' : 'STCL'
}
