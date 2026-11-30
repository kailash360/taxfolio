import { isLtcgEligible } from './holdingPeriod'
import { instrumentKey } from './instrument'
import type { Holding, TaxRules, Transaction } from './types'
import { DEFAULT_TAX_RULES } from './types'

export interface TaxfreeLotLine {
  lotId: string
  buyDate: string
  remainingQty: number
  buyPrice: number
  feesPerUnit: number
  eligible: boolean
  /** remainingQty × (mark − unit cost). Zero when the lot is still short-term. */
  gain: number
}

export interface TaxfreeProfitExplanation {
  instrumentKey: string
  /** Latest trade price in the ledger, used as the mark. */
  markPrice: number | null
  markDate: string | null
  /** Unrealised gain on LTCG-eligible lots only. Can be negative. */
  unrealizedLtcg: number
  exemptionRemaining: number
  /** Sum of positive unrealised LTCG across every holding. */
  allHoldingsLtcg: number
  taxfreeProfit: number
  lots: TaxfreeLotLine[]
}

interface Mark {
  price: number
  date: string
}

/** Latest trade price per instrument, from the user's own ledger. */
export function latestMarkByKey(transactions: Transaction[]): Map<string, Mark> {
  const sorted = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    return a.id.localeCompare(b.id)
  })
  const marks = new Map<string, Mark>()
  for (const tx of sorted) {
    if (tx.price > 0) marks.set(instrumentKey(tx.isin, tx.instrument), { price: tx.price, date: tx.date })
  }
  return marks
}

/**
 * Per-holding working for Taxfree Profit.
 * The column total is min(positive unrealised LTCG, exemption still left this year).
 * When the gain is larger than the exemption, holdings share it in proportion to their gain.
 */
export function explainTaxfreeProfit(
  holdings: Holding[],
  transactions: Transaction[],
  exemptionRemaining: number,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): Map<string, TaxfreeProfitExplanation> {
  const marks = latestMarkByKey(transactions)
  const drafts: TaxfreeProfitExplanation[] = holdings.map((holding) => {
    const mark = marks.get(holding.instrumentKey) ?? null
    const lots: TaxfreeLotLine[] = holding.lots.map((lot) => {
      const eligible = mark != null && isLtcgEligible(lot.buyDate, asOfDate, rules)
      const unitCost = lot.buyPrice + lot.buyFeesAllocated
      const gain = eligible ? lot.remainingQty * (mark.price - unitCost) : 0
      return {
        lotId: lot.id,
        buyDate: lot.buyDate,
        remainingQty: lot.remainingQty,
        buyPrice: lot.buyPrice,
        feesPerUnit: lot.buyFeesAllocated,
        eligible,
        gain,
      }
    })
    const unrealizedLtcg = lots.reduce((sum, lot) => sum + (lot.eligible ? lot.gain : 0), 0)
    return {
      instrumentKey: holding.instrumentKey,
      markPrice: mark?.price ?? null,
      markDate: mark?.date ?? null,
      unrealizedLtcg,
      exemptionRemaining,
      allHoldingsLtcg: 0,
      taxfreeProfit: 0,
      lots,
    }
  })

  const allHoldingsLtcg = drafts.reduce(
    (sum, draft) => sum + Math.max(0, draft.unrealizedLtcg),
    0,
  )
  const pool = Math.max(0, Math.min(exemptionRemaining, allHoldingsLtcg))
  const explained = new Map<string, TaxfreeProfitExplanation>()

  for (const draft of drafts) {
    const taxfreeProfit =
      draft.unrealizedLtcg <= 0 || allHoldingsLtcg <= 0 || pool <= 0
        ? 0
        : (draft.unrealizedLtcg / allHoldingsLtcg) * pool
    explained.set(draft.instrumentKey, {
      ...draft,
      allHoldingsLtcg,
      taxfreeProfit,
    })
  }
  return explained
}

/** Tax-free slice of each holding's unrealised LTCG. */
export function taxfreeProfitByHolding(
  holdings: Holding[],
  transactions: Transaction[],
  exemptionRemaining: number,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): Map<string, number> {
  const explained = explainTaxfreeProfit(
    holdings,
    transactions,
    exemptionRemaining,
    asOfDate,
    rules,
  )
  return new Map([...explained].map(([key, row]) => [key, row.taxfreeProfit]))
}
