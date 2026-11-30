import { isLtcgEligible } from './holdingPeriod'
import { instrumentKey } from './instrument'
import type { Holding, TaxRules, Transaction } from './types'
import { DEFAULT_TAX_RULES } from './types'

/** Latest trade price per instrument, from the user's own ledger. */
export function latestMarkPriceByKey(transactions: Transaction[]): Map<string, number> {
  const sorted = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    return a.id.localeCompare(b.id)
  })
  const marks = new Map<string, number>()
  for (const tx of sorted) {
    if (tx.price > 0) marks.set(instrumentKey(tx.isin, tx.instrument), tx.price)
  }
  return marks
}

/** Unrealised gain on lots already long enough to be LTCG, marked to `markPrice`. */
export function unrealizedLtcg(
  holding: Holding,
  markPrice: number,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): number {
  let gain = 0
  for (const lot of holding.lots) {
    if (!isLtcgEligible(lot.buyDate, asOfDate, rules)) continue
    const unitCost = lot.buyPrice + lot.buyFeesAllocated
    gain += lot.remainingQty * (markPrice - unitCost)
  }
  return gain
}

/**
 * Tax-free slice of each holding's unrealised LTCG.
 * The column total is min(positive unrealised LTCG, exemption still left this year).
 * When the gain is larger than the exemption, holdings share it in proportion to their gain.
 */
export function taxfreeProfitByHolding(
  holdings: Holding[],
  transactions: Transaction[],
  exemptionRemaining: number,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): Map<string, number> {
  const marks = latestMarkPriceByKey(transactions)
  const gains = new Map<string, number>()
  for (const holding of holdings) {
    const mark = marks.get(holding.instrumentKey)
    gains.set(
      holding.instrumentKey,
      mark == null ? 0 : unrealizedLtcg(holding, mark, asOfDate, rules),
    )
  }

  const positiveTotal = [...gains.values()].reduce((sum, gain) => sum + Math.max(0, gain), 0)
  const pool = Math.max(0, Math.min(exemptionRemaining, positiveTotal))
  const allocated = new Map<string, number>()

  for (const [key, gain] of gains) {
    if (gain <= 0 || positiveTotal <= 0 || pool <= 0) allocated.set(key, 0)
    else allocated.set(key, (gain / positiveTotal) * pool)
  }
  return allocated
}
