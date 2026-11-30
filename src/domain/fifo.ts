import { uid } from '@/lib/utils'
import { classifyGain, holdingDays, isLtcgEligible } from './holdingPeriod'
import { instrumentKey } from './instrument'
import type {
  Holding,
  OpenLot,
  PortfolioSnapshot,
  RealisedMatch,
  TaxRules,
  Transaction,
} from './types'
import { DEFAULT_TAX_RULES } from './types'

function compareTx(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date)
  if (a.type !== b.type) return a.type === 'BUY' ? -1 : 1
  return a.id.localeCompare(b.id)
}

export function reconstructPortfolio(
  transactions: Transaction[],
  rules: TaxRules = DEFAULT_TAX_RULES,
  asOfDate: string = new Date().toISOString().slice(0, 10),
): PortfolioSnapshot {
  const sorted = [...transactions].sort(compareTx)
  const lotQueues = new Map<string, OpenLot[]>()
  const realised: RealisedMatch[] = []

  for (const tx of sorted) {
    const key = instrumentKey(tx.isin, tx.instrument)
    if (!lotQueues.has(key)) lotQueues.set(key, [])
    const queue = lotQueues.get(key)!

    if (tx.type === 'BUY') {
      const feesPerUnit = tx.quantity > 0 ? tx.fees / tx.quantity : 0
      queue.push({
        id: uid('lot'),
        instrumentKey: key,
        instrument: tx.instrument,
        isin: tx.isin,
        buyDate: tx.date,
        buyPrice: tx.price,
        buyFeesAllocated: feesPerUnit,
        originalQty: tx.quantity,
        remainingQty: tx.quantity,
        buyTransactionId: tx.id,
        batchId: tx.batchId,
        source: tx.source,
      })
      continue
    }

    // SELL — FIFO match
    let remaining = tx.quantity
    const sellFeesPerUnit = tx.quantity > 0 ? tx.fees / tx.quantity : 0

    while (remaining > 0 && queue.length > 0) {
      const lot = queue[0]
      const matchedQty = Math.min(remaining, lot.remainingQty)
      const costBasis = matchedQty * (lot.buyPrice + lot.buyFeesAllocated)
      const proceeds = matchedQty * (tx.price - sellFeesPerUnit)
      const gain = proceeds - costBasis
      const days = holdingDays(lot.buyDate, tx.date)

      realised.push({
        id: uid('match'),
        instrumentKey: key,
        instrument: lot.instrument,
        isin: lot.isin ?? tx.isin,
        buyDate: lot.buyDate,
        sellDate: tx.date,
        quantity: matchedQty,
        buyPrice: lot.buyPrice,
        sellPrice: tx.price,
        buyFeesAllocated: lot.buyFeesAllocated * matchedQty,
        sellFeesAllocated: sellFeesPerUnit * matchedQty,
        costBasis,
        proceeds,
        gain,
        holdingDays: days,
        kind: classifyGain(lot.buyDate, tx.date, gain, rules),
        buyTransactionId: lot.buyTransactionId,
        sellTransactionId: tx.id,
        buyBatchId: lot.batchId,
        sellBatchId: tx.batchId,
        source: tx.source,
      })

      lot.remainingQty -= matchedQty
      remaining -= matchedQty
      if (lot.remainingQty <= 1e-10) {
        queue.shift()
      }
    }
  }

  const openLots = [...lotQueues.values()].flat().filter((l) => l.remainingQty > 1e-10)
  const holdings = buildHoldings(openLots, rules, asOfDate)

  return {
    lots: openLots,
    realised,
    holdings,
    rebuiltAt: new Date().toISOString(),
  }
}

function buildHoldings(
  lots: OpenLot[],
  rules: TaxRules,
  asOfDate: string,
): Holding[] {
  const byKey = new Map<string, OpenLot[]>()
  for (const lot of lots) {
    const list = byKey.get(lot.instrumentKey) ?? []
    list.push(lot)
    byKey.set(lot.instrumentKey, list)
  }

  const holdings: Holding[] = []
  for (const [key, keyLots] of byKey) {
    const quantity = keyLots.reduce((s, l) => s + l.remainingQty, 0)
    const totalCost = keyLots.reduce(
      (s, l) => s + l.remainingQty * (l.buyPrice + l.buyFeesAllocated),
      0,
    )
    const ltcgEligibleQty = keyLots
      .filter((l) => isLtcgEligible(l.buyDate, asOfDate, rules))
      .reduce((s, l) => s + l.remainingQty, 0)

    holdings.push({
      instrumentKey: key,
      instrument: keyLots[0].instrument,
      isin: keyLots.find((l) => l.isin)?.isin,
      quantity,
      avgCost: quantity > 0 ? totalCost / quantity : 0,
      totalCost,
      ltcgEligibleQty,
      lots: [...keyLots].sort((a, b) => a.buyDate.localeCompare(b.buyDate)),
    })
  }

  return holdings.sort((a, b) => a.instrument.localeCompare(b.instrument))
}
