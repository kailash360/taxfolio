import { differenceInCalendarDays, parseISO } from 'date-fns'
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
