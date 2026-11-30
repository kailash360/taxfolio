import { uid } from '@/lib/utils'
import { reconstructPortfolio } from './fifo'
import { classifyGain, holdingDays } from './holdingPeriod'
import { roundMoney } from './money'
import { computeFyTaxPosition } from './setOff'
import type {
  CapitalLossRecord,
  FyTaxPosition,
  OpenLot,
  RealisedMatch,
  SimulationSale,
  TaxRules,
  Transaction,
} from './types'
import { DEFAULT_TAX_RULES } from './types'

export interface FifoLotPreview {
  lotId: string
  buyDate: string
  quantity: number
  buyPrice: number
  unitCost: number
  daysHeld: number
  kindIfSold: 'STCG' | 'LTCG' | 'STCL' | 'LTCL'
  gain: number
}

export interface SimulatedSaleResult {
  sale: SimulationSale
  lots: FifoLotPreview[]
  realisedGain: number
  stcg: number
  stcl: number
  ltcg: number
  ltcl: number
}

export interface SimulationOutcome {
  before: FyTaxPosition
  after: FyTaxPosition
  taxDifference: number
  sales: SimulatedSaleResult[]
  hypotheticalMatches: RealisedMatch[]
  disclaimer: string
}

/** Preview which open lots FIFO would consume for a hypothetical sale. */
export function previewFifoLots(
  lots: OpenLot[],
  quantity: number,
  sellPrice: number,
  asOfDate: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): FifoLotPreview[] {
  let remaining = quantity
  const ordered = [...lots].sort((a, b) => {
    if (a.buyDate !== b.buyDate) return a.buyDate.localeCompare(b.buyDate)
    return a.id.localeCompare(b.id)
  })
  const preview: FifoLotPreview[] = []
  for (const lot of ordered) {
    if (remaining <= 1e-10) break
    const qty = Math.min(remaining, lot.remainingQty)
    const unitCost = lot.buyPrice + lot.buyFeesAllocated
    const gain = qty * (sellPrice - unitCost)
    const days = holdingDays(lot.buyDate, asOfDate)
    preview.push({
      lotId: lot.id,
      buyDate: lot.buyDate,
      quantity: qty,
      buyPrice: lot.buyPrice,
      unitCost,
      daysHeld: days,
      kindIfSold: classifyGain(lot.buyDate, asOfDate, gain, rules),
      gain: roundMoney(gain),
    })
    remaining -= qty
  }
  return preview
}

/**
 * Run a what-if simulation without mutating the ledger.
 * Appends hypothetical SELLs to a cloned transaction list and rebuilds FIFO.
 */
export function runSimulation(opts: {
  transactions: Transaction[]
  sales: SimulationSale[]
  fyLabel: string
  rules?: TaxRules
  carryForward?: CapitalLossRecord[]
  asOfDate?: string
}): SimulationOutcome {
  const rules = opts.rules ?? DEFAULT_TAX_RULES
  const asOf = opts.asOfDate ?? new Date().toISOString().slice(0, 10)
  const carry = opts.carryForward ?? []

  const beforeSnap = reconstructPortfolio(opts.transactions, rules, asOf)
  const before = computeFyTaxPosition({
    realised: beforeSnap.realised,
    fyLabel: opts.fyLabel,
    rules,
    carryForward: carry,
  })

  const hypoTxs: Transaction[] = [...opts.transactions]
  const saleResults: SimulatedSaleResult[] = []

  for (const sale of opts.sales) {
    if (sale.quantity <= 0) continue
    const holding = beforeSnap.holdings.find((h) => h.instrumentKey === sale.instrumentKey)
    const lots = holding?.lots ?? []
    const preview = previewFifoLots(lots, sale.quantity, sale.price, sale.priceDate || asOf, rules)

    hypoTxs.push({
      id: uid('sim-sell'),
      batchId: 'simulation',
      date: sale.priceDate || asOf,
      instrument: sale.instrument,
      isin: sale.isin,
      type: 'SELL',
      quantity: sale.quantity,
      price: sale.price,
      fees: 0,
      source: 'Generic CSV/Excel',
      notes: 'Hypothetical simulation sale — not executed',
      duplicateKey: `sim|${sale.id}|${sale.quantity}|${sale.price}`,
    })

    let stcg = 0
    let stcl = 0
    let ltcg = 0
    let ltcl = 0
    for (const line of preview) {
      if (line.kindIfSold === 'STCG') stcg += line.gain
      if (line.kindIfSold === 'STCL') stcl += Math.abs(line.gain)
      if (line.kindIfSold === 'LTCG') ltcg += line.gain
      if (line.kindIfSold === 'LTCL') ltcl += Math.abs(line.gain)
    }

    saleResults.push({
      sale,
      lots: preview,
      realisedGain: roundMoney(preview.reduce((s, l) => s + l.gain, 0)),
      stcg: roundMoney(stcg),
      stcl: roundMoney(stcl),
      ltcg: roundMoney(ltcg),
      ltcl: roundMoney(ltcl),
    })
  }

  const afterSnap = reconstructPortfolio(hypoTxs, rules, asOf)
  const after = computeFyTaxPosition({
    realised: afterSnap.realised,
    fyLabel: opts.fyLabel,
    rules,
    carryForward: carry,
  })

  const baselineIds = new Set(beforeSnap.realised.map((m) => `${m.sellTransactionId}|${m.buyTransactionId}|${m.quantity}`))
  const hypotheticalMatches = afterSnap.realised.filter(
    (m) => m.sellBatchId === 'simulation' || !baselineIds.has(`${m.sellTransactionId}|${m.buyTransactionId}|${m.quantity}`),
  )

  return {
    before,
    after,
    taxDifference: roundMoney(after.estimatedTax - before.estimatedTax),
    sales: saleResults,
    hypotheticalMatches,
    disclaimer:
      'Simulation is hypothetical. Prices may be stale or user-provided. Results are estimates, not tax advice, and do not execute trades.',
  }
}
