import { describe, expect, it } from 'vitest'
import { computeFyTaxPosition } from './setOff'
import type { CapitalLossRecord, RealisedMatch } from './types'
import { DEFAULT_TAX_RULES } from './types'

function match(
  partial: Pick<RealisedMatch, 'kind' | 'gain' | 'sellDate'> & Partial<RealisedMatch>,
): RealisedMatch {
  return {
    id: partial.id ?? `m-${partial.kind}-${partial.sellDate}`,
    instrumentKey: 'INFY',
    instrument: 'Infosys',
    buyDate: '2024-01-01',
    quantity: 1,
    buyPrice: 100,
    sellPrice: 100,
    buyFeesAllocated: 0,
    sellFeesAllocated: 0,
    costBasis: 100,
    proceeds: 100,
    holdingDays: 400,
    buyTransactionId: 'b',
    sellTransactionId: 's',
    buyBatchId: 'bb',
    sellBatchId: 'sb',
    source: 'Generic CSV/Excel',
    ...partial,
  }
}

describe('set-off engine', () => {
  it('nets STCL against STCG then LTCG; LTCL only against LTCG', () => {
    const position = computeFyTaxPosition({
      fyLabel: '2026–27',
      rules: DEFAULT_TAX_RULES,
      realised: [
        match({ kind: 'STCG', gain: 50000, sellDate: '2026-06-01' }),
        match({ kind: 'LTCG', gain: 80000, sellDate: '2026-07-01' }),
        match({ kind: 'STCL', gain: -30000, sellDate: '2026-08-01' }),
        match({ kind: 'LTCL', gain: -20000, sellDate: '2026-09-01' }),
      ],
    })
    // STCL 30k → STCG → STCG left 20k; LTCL 20k → LTCG → LTCG left 60k
    expect(position.netStcgAfterSetOff).toBe(20000)
    expect(position.netLtcgAfterSetOff).toBe(60000)
    expect(position.exemptionUsed).toBe(60000)
    expect(position.taxableLtcg).toBe(0)
    expect(position.taxableStcg).toBe(20000)
    expect(position.estimatedTaxStcg).toBe(4000)
    expect(position.estimatedTaxLtcg).toBe(0)
  })

  it('never applies LTCL to STCG', () => {
    const position = computeFyTaxPosition({
      fyLabel: '2026–27',
      realised: [
        match({ kind: 'STCG', gain: 40000, sellDate: '2026-05-01' }),
        match({ kind: 'LTCL', gain: -40000, sellDate: '2026-06-01' }),
      ],
    })
    expect(position.netStcgAfterSetOff).toBe(40000)
    expect(position.netLtcgAfterSetOff).toBe(0)
    expect(position.unusedCurrentLtcl).toBe(40000)
    expect(position.taxableStcg).toBe(40000)
  })

  it('applies carry-forward STCL after current-year set-off', () => {
    const carry: CapitalLossRecord[] = [
      {
        id: 'cf1',
        originFyLabel: '2024–25',
        lossType: 'STCL',
        originalAmount: 25000,
        previouslyUtilised: 0,
        remainingAmount: 25000,
        filingStatus: 'filed-on-time',
        carryForwardEligible: true,
        expiryFyLabel: '2032–33',
        source: 'manual',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    const position = computeFyTaxPosition({
      fyLabel: '2026–27',
      realised: [match({ kind: 'STCG', gain: 40000, sellDate: '2026-05-01' })],
      carryForward: carry,
    })
    expect(position.netStcgAfterSetOff).toBe(15000)
    expect(position.utilisations.some((u) => u.source === 'carry-forward')).toBe(true)
  })

  it('skips expired carry-forward losses', () => {
    const carry: CapitalLossRecord[] = [
      {
        id: 'old',
        originFyLabel: '2015–16',
        lossType: 'STCL',
        originalAmount: 50000,
        previouslyUtilised: 0,
        remainingAmount: 50000,
        filingStatus: 'filed-on-time',
        carryForwardEligible: true,
        expiryFyLabel: '2023–24',
        source: 'manual',
        createdAt: '2020-01-01T00:00:00.000Z',
        updatedAt: '2020-01-01T00:00:00.000Z',
      },
    ]
    const position = computeFyTaxPosition({
      fyLabel: '2026–27',
      realised: [match({ kind: 'STCG', gain: 40000, sellDate: '2026-05-01' })],
      carryForward: carry,
    })
    expect(position.netStcgAfterSetOff).toBe(40000)
  })
})
