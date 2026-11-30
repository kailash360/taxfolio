import { classifyGain, holdingDays } from './holdingPeriod'
import { roundMoney } from './money'
import { previewFifoLots } from './simulation'
import { latestMarkByKey } from './taxfreeProfit'
import type {
  FyTaxPosition,
  Holding,
  PriceSnapshot,
  PriceSourceKind,
  TaxRules,
  Transaction,
} from './types'
import { DEFAULT_TAX_RULES } from './types'

export interface HarvestingOpportunity {
  instrumentKey: string
  instrument: string
  isin?: string
  quantityHeld: number
  currentPrice: number
  priceDate: string
  priceSource: PriceSourceKind
  fifoCostBasis: number
  unrealisedPnL: number
  harvestableQuantity: number
  potentialRealisedLoss: number
  lossType: 'STCL' | 'LTCL' | 'MIXED'
  estimatedTaxImpact: number
  usableAgainst: string
  explanation: string
  rankScore: number
}

function resolvePrice(
  instrumentKey: string,
  transactions: Transaction[],
  snapshots: PriceSnapshot[],
): { price: number; date: string; source: PriceSourceKind } | null {
  const snap = snapshots.find((s) => s.instrumentKey === instrumentKey)
  if (snap && snap.price > 0) {
    return { price: snap.price, date: snap.asOfDate, source: snap.source }
  }
  const marks = latestMarkByKey(transactions)
  const mark = marks.get(instrumentKey)
  if (mark) return { price: mark.price, date: mark.date, source: 'ledger-latest' }
  return null
}

/**
 * Rank loss-harvesting opportunities by usable tax impact, not raw loss size.
 */
export function findHarvestingOpportunities(opts: {
  holdings: Holding[]
  transactions: Transaction[]
  position: FyTaxPosition
  rules?: TaxRules
  snapshots?: PriceSnapshot[]
  asOfDate?: string
}): HarvestingOpportunity[] {
  const rules = opts.rules ?? DEFAULT_TAX_RULES
  const asOf = opts.asOfDate ?? new Date().toISOString().slice(0, 10)
  const snapshots = opts.snapshots ?? []
  const { position } = opts

  const out: HarvestingOpportunity[] = []

  for (const holding of opts.holdings) {
    const px = resolvePrice(holding.instrumentKey, opts.transactions, snapshots)
    if (!px) continue

    const preview = previewFifoLots(holding.lots, holding.quantity, px.price, asOf, rules)
    const unrealised = roundMoney(preview.reduce((s, l) => s + l.gain, 0))
    if (unrealised >= -0.01) continue // only losses

    const stcl = roundMoney(
      preview.filter((l) => l.kindIfSold === 'STCL').reduce((s, l) => s + Math.abs(l.gain), 0),
    )
    const ltcl = roundMoney(
      preview.filter((l) => l.kindIfSold === 'LTCL').reduce((s, l) => s + Math.abs(l.gain), 0),
    )
    const potentialLoss = roundMoney(Math.abs(unrealised))
    const lossType: HarvestingOpportunity['lossType'] =
      stcl > 0 && ltcl > 0 ? 'MIXED' : stcl > 0 ? 'STCL' : 'LTCL'

    const costBasis = roundMoney(
      preview.reduce((s, l) => s + l.quantity * l.unitCost, 0),
    )

    // Usable impact: STCL can hit STCG then LTCG; LTCL only LTCG (pre-exemption).
    const stcgRoom = Math.max(0, position.realisedStcg - position.realisedStcl)
    const ltcgRoom = Math.max(0, position.realisedLtcg - position.realisedLtcl)
    const usableStclVsStcg = Math.min(stcl, Math.max(0, position.taxableStcg || stcgRoom))
    const usableStclVsLtcg = Math.min(
      Math.max(0, stcl - usableStclVsStcg),
      Math.max(0, position.taxableLtcg + position.exemptionUsed || ltcgRoom),
    )
    const usableLtcl = Math.min(ltcl, Math.max(0, position.netLtcgAfterSetOff))

    const usableLoss = roundMoney(usableStclVsStcg + usableStclVsLtcg + usableLtcl)
    const taxImpact = roundMoney(
      usableStclVsStcg * (rules.stcgRatePercent / 100) +
        (usableStclVsLtcg + usableLtcl) * (rules.ltcgRatePercent / 100),
    )

    const { explanation, usableAgainst } = explainOpportunity({
      lossType,
      stcl,
      ltcl,
      usableLoss,
      position,
    })

    // Prefer usable tax impact, then usable loss, then absolute loss (deprioritised).
    const rankScore = taxImpact * 1000 + usableLoss * 10 + potentialLoss * 0.01

    out.push({
      instrumentKey: holding.instrumentKey,
      instrument: holding.instrument,
      isin: holding.isin,
      quantityHeld: holding.quantity,
      currentPrice: px.price,
      priceDate: px.date,
      priceSource: px.source,
      fifoCostBasis: costBasis,
      unrealisedPnL: unrealised,
      harvestableQuantity: holding.quantity,
      potentialRealisedLoss: potentialLoss,
      lossType,
      estimatedTaxImpact: taxImpact,
      usableAgainst,
      explanation,
      rankScore,
    })
  }

  return out.sort((a, b) => b.rankScore - a.rankScore)
}

function explainOpportunity(opts: {
  lossType: HarvestingOpportunity['lossType']
  stcl: number
  ltcl: number
  usableLoss: number
  position: FyTaxPosition
}): { explanation: string; usableAgainst: string } {
  const { lossType, stcl, ltcl, usableLoss, position } = opts
  if (lossType === 'STCL' || (lossType === 'MIXED' && stcl >= ltcl)) {
    if (position.taxableStcg > 0 || position.netStcgAfterSetOff > 0) {
      return {
        usableAgainst: 'STCG (then LTCG)',
        explanation: `This STCL could reduce eligible short-term capital gains${
          position.taxableStcg > 0 ? ` (≈₹${Math.round(position.taxableStcg).toLocaleString('en-IN')} taxable STCG)` : ''
        }.`,
      }
    }
    if (position.netLtcgAfterSetOff > 0 || position.taxableLtcg > 0) {
      return {
        usableAgainst: 'LTCG',
        explanation:
          'No residual STCG this year — this STCL could still offset eligible long-term capital gains.',
      }
    }
    return {
      usableAgainst: 'Carry forward',
      explanation:
        'You currently have no eligible gains against which this STCL could be used this year. It may be useful in a future year if carried forward, subject to filing rules.',
    }
  }

  if (position.netLtcgAfterSetOff > 0 || position.taxableLtcg > 0) {
    return {
      usableAgainst: 'LTCG only',
      explanation: `This LTCL can only offset eligible long-term capital gains${
        usableLoss > 0 ? '' : ' — little headroom remains after current set-offs'
      }.`,
    }
  }
  return {
    usableAgainst: 'Carry forward',
    explanation:
      'You currently have no eligible LTCG against which this LTCL could be used this year. LTCL cannot offset STCG.',
  }
}

/** Helper for UI: days held label using same engine. */
export function lotHoldingHint(buyDate: string, asOfDate: string, rules: TaxRules = DEFAULT_TAX_RULES) {
  const days = holdingDays(buyDate, asOfDate)
  const kind = classifyGain(buyDate, asOfDate, -1, rules)
  return { days, kind }
}
