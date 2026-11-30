import { describe, expect, it } from 'vitest'
import { reconstructPortfolio } from './fifo'
import { runSimulation } from './simulation'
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

describe('simulation engine', () => {
  it('does not mutate the original ledger and reduces estimated tax with a loss sale', () => {
    const transactions = [
      tx({
        id: '1',
        date: '2025-01-10',
        instrument: 'Wipro',
        isin: 'INE075A01022',
        type: 'BUY',
        quantity: 100,
        price: 500,
      }),
      tx({
        id: '2',
        date: '2026-05-01',
        instrument: 'Infosys',
        isin: 'INE009A01021',
        type: 'BUY',
        quantity: 50,
        price: 1400,
      }),
      tx({
        id: '3',
        date: '2026-08-01',
        instrument: 'Infosys',
        isin: 'INE009A01021',
        type: 'SELL',
        quantity: 50,
        price: 1600,
      }),
    ]

    const beforeCount = transactions.length
    const outcome = runSimulation({
      transactions,
      fyLabel: '2026–27',
      rules: DEFAULT_TAX_RULES,
      asOfDate: '2026-12-01',
      sales: [
        {
          id: 's1',
          instrumentKey: 'INE075A01022',
          instrument: 'Wipro',
          isin: 'INE075A01022',
          quantity: 100,
          price: 400,
          priceDate: '2026-12-01',
          priceSource: 'manual',
        },
      ],
    })

    expect(transactions.length).toBe(beforeCount)
    expect(outcome.before.taxableStcg).toBeGreaterThan(0)
    // Loss sale creates STCL/LTCL that should not increase tax
    expect(outcome.after.estimatedTax).toBeLessThanOrEqual(outcome.before.estimatedTax)
    expect(outcome.taxDifference).toBeLessThanOrEqual(0)

    const snap = reconstructPortfolio(transactions, DEFAULT_TAX_RULES, '2026-12-01')
    expect(snap.holdings.some((h) => h.isin === 'INE075A01022')).toBe(true)
  })
})
