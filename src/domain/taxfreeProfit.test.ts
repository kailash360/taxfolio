import { describe, expect, it } from 'vitest'
import { reconstructPortfolio } from './fifo'
import { explainTaxfreeProfit, taxfreeProfitByHolding } from './taxfreeProfit'
import type { Transaction } from './types'
import { DEFAULT_TAX_RULES } from './types'

const AS_OF = '2026-12-01'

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

describe('taxfree profit', () => {
  it('counts only LTCG lots and ignores short-term lots', () => {
    const transactions = [
      tx({
        id: '1',
        date: '2024-01-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 10,
        price: 100,
      }),
      tx({
        id: '2',
        date: '2026-11-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 5,
        price: 180,
      }),
    ]
    const snapshot = reconstructPortfolio(transactions, DEFAULT_TAX_RULES, AS_OF)
    const profits = taxfreeProfitByHolding(
      snapshot.holdings,
      transactions,
      125000,
      AS_OF,
    )
    // Mark is the later buy at 180. Only the 2024 lot is long-term: 10 * (180 - 100).
    expect(profits.get(snapshot.holdings[0].instrumentKey)).toBeCloseTo(800)
    const explained = explainTaxfreeProfit(snapshot.holdings, transactions, 125000, AS_OF)
    const row = explained.get(snapshot.holdings[0].instrumentKey)!
    expect(row.markPrice).toBe(180)
    expect(row.markDate).toBe('2026-11-01')
    expect(row.lots.filter((lot) => lot.eligible)).toHaveLength(1)
    expect(row.lots.find((lot) => lot.eligible)?.gain).toBeCloseTo(800)
  })

  it('shares the remaining exemption in proportion to unrealised LTCG', () => {
    const transactions = [
      tx({
        id: '1',
        date: '2024-01-01',
        instrument: 'AAA',
        type: 'BUY',
        quantity: 10,
        price: 100,
      }),
      tx({
        id: '2',
        date: '2026-06-01',
        instrument: 'AAA',
        type: 'BUY',
        quantity: 1,
        price: 400,
      }),
      tx({
        id: '3',
        date: '2024-01-01',
        instrument: 'BBB',
        type: 'BUY',
        quantity: 10,
        price: 100,
      }),
      tx({
        id: '4',
        date: '2026-06-01',
        instrument: 'BBB',
        type: 'BUY',
        quantity: 1,
        price: 200,
      }),
    ]
    const snapshot = reconstructPortfolio(transactions, DEFAULT_TAX_RULES, AS_OF)
    const profits = taxfreeProfitByHolding(snapshot.holdings, transactions, 2000, AS_OF)
    const byName = new Map(snapshot.holdings.map((h) => [h.instrument, h.instrumentKey]))
    // AAA LTCG 3000, BBB LTCG 1000, pool capped at 2000 → 1500 / 500.
    expect(profits.get(byName.get('AAA')!)).toBeCloseTo(1500)
    expect(profits.get(byName.get('BBB')!)).toBeCloseTo(500)
  })

  it('is zero when the exemption is used up or the mark is below cost', () => {
    const transactions = [
      tx({
        id: '1',
        date: '2024-01-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 10,
        price: 100,
      }),
      tx({
        id: '2',
        date: '2026-06-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 1,
        price: 80,
      }),
    ]
    const snapshot = reconstructPortfolio(transactions, DEFAULT_TAX_RULES, AS_OF)
    const underwater = taxfreeProfitByHolding(
      snapshot.holdings,
      transactions,
      125000,
      AS_OF,
    )
    expect(underwater.get(snapshot.holdings[0].instrumentKey)).toBe(0)

    const appreciated = [
      tx({
        id: '1',
        date: '2024-01-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 10,
        price: 100,
      }),
      tx({
        id: '2',
        date: '2026-06-01',
        instrument: 'ABC',
        type: 'BUY',
        quantity: 1,
        price: 180,
      }),
    ]
    const up = reconstructPortfolio(appreciated, DEFAULT_TAX_RULES, AS_OF)
    const noRoom = taxfreeProfitByHolding(up.holdings, appreciated, 0, AS_OF)
    expect(noRoom.get(up.holdings[0].instrumentKey)).toBe(0)
  })
})
