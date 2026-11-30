import { describe, expect, it } from 'vitest'
import { reconstructPortfolio } from './fifo'
import { summariseFy } from './taxSummary'
import { classifyGain, holdingDays } from './holdingPeriod'
import { getFyLabelForDate, isDateInFy } from './fy'
import type { Transaction } from './types'
import { DEFAULT_TAX_RULES } from './types'

function tx(
  partial: Omit<Transaction, 'fees' | 'source' | 'duplicateKey' | 'batchId'> &
    Partial<Pick<Transaction, 'fees' | 'source' | 'batchId'>>,
): Transaction {
  return {
    fees: 0,
    source: 'Generic CSV/Excel',
    batchId: 'b1',
    duplicateKey: `${partial.date}|${partial.instrument}|${partial.type}|${partial.quantity}|${partial.price}`,
    ...partial,
  }
}

describe('holding period', () => {
  it('classifies LTCG at 365 days', () => {
    expect(holdingDays('2024-01-01', '2025-01-01')).toBe(366)
    expect(holdingDays('2024-01-01', '2024-12-31')).toBe(365)
    expect(classifyGain('2024-01-01', '2024-12-30', 100)).toBe('STCG')
    expect(classifyGain('2024-01-01', '2024-12-31', 100)).toBe('LTCG')
    expect(classifyGain('2024-01-01', '2025-01-01', -50)).toBe('LTCL')
  })
})

describe('FY helpers', () => {
  it('maps April–March FY labels', () => {
    expect(getFyLabelForDate('2026-04-01')).toBe('2026–27')
    expect(getFyLabelForDate('2027-03-31')).toBe('2026–27')
    expect(getFyLabelForDate('2026-03-31')).toBe('2025–26')
    expect(isDateInFy('2025-11-01', '2025–26')).toBe(true)
    expect(isDateInFy('2026-04-01', '2025–26')).toBe(false)
  })
})

describe('FIFO reconstruction', () => {
  it('matches partial sells across multiple lots', () => {
    const snapshot = reconstructPortfolio(
      [
        tx({
          id: '1',
          date: '2024-01-15',
          instrument: 'HDFC Bank',
          isin: 'INE040A01034',
          type: 'BUY',
          quantity: 10,
          price: 1000,
        }),
        tx({
          id: '2',
          date: '2024-03-10',
          instrument: 'HDFC Bank',
          isin: 'INE040A01034',
          type: 'BUY',
          quantity: 5,
          price: 1100,
        }),
        tx({
          id: '3',
          date: '2025-02-05',
          instrument: 'HDFC Bank',
          isin: 'INE040A01034',
          type: 'BUY',
          quantity: 0,
          price: 0,
        }),
        tx({
          id: '4',
          date: '2025-02-05',
          instrument: 'HDFC Bank',
          isin: 'INE040A01034',
          type: 'SELL',
          quantity: 12,
          price: 1300,
        }),
      ].filter((t) => t.quantity > 0),
      DEFAULT_TAX_RULES,
      '2026-11-30',
    )

    expect(snapshot.realised).toHaveLength(2)
    expect(snapshot.realised[0].quantity).toBe(10)
    expect(snapshot.realised[0].kind).toBe('LTCG')
    expect(snapshot.realised[1].quantity).toBe(2)
    expect(snapshot.holdings).toHaveLength(1)
    expect(snapshot.holdings[0].quantity).toBe(3)
  })

  it('keeps instruments separate', () => {
    const snapshot = reconstructPortfolio([
      tx({
        id: '1',
        date: '2024-06-01',
        instrument: 'Reliance',
        type: 'BUY',
        quantity: 8,
        price: 2900,
      }),
      tx({
        id: '2',
        date: '2024-06-01',
        instrument: 'HDFC Bank',
        type: 'BUY',
        quantity: 4,
        price: 1500,
      }),
    ])
    expect(snapshot.holdings).toHaveLength(2)
    expect(snapshot.realised).toHaveLength(0)
  })

  it('summarises FY exemption headroom', () => {
    const snapshot = reconstructPortfolio([
      tx({
        id: '1',
        date: '2024-01-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 100,
        price: 100,
      }),
      tx({
        id: '2',
        date: '2025-06-01',
        instrument: 'ABC',
        type: 'SELL',
        quantity: 100,
        price: 1500,
      }),
    ])
    const summary = summariseFy(snapshot.realised, '2025–26')
    expect(summary.realisedLtcg).toBe(140000)
    expect(summary.exemptionUsed).toBe(125000)
    expect(summary.exemptionRemaining).toBe(0)
    expect(summary.taxableLtcg).toBe(15000)
  })
})
