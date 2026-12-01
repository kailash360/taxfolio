import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { DEFAULT_TAX_RULES } from './types'
import { buildPortfolioWorkbook } from './portfolioExport'

describe('buildPortfolioWorkbook', () => {
  it('includes holdings and a totals row', () => {
    const workbook = buildPortfolioWorkbook(
      [
        {
          holding: {
            instrumentKey: 'ISIN:INE040A01034',
            instrument: 'HDFC Bank',
            isin: 'INE040A01034',
            quantity: 10,
            avgCost: 100,
            totalCost: 1000,
            ltcgEligibleQty: 10,
            lots: [
              {
                id: 'l1',
                instrumentKey: 'ISIN:INE040A01034',
                instrument: 'HDFC Bank',
                isin: 'INE040A01034',
                buyDate: '2020-01-01',
                buyPrice: 100,
                buyFeesAllocated: 0,
                originalQty: 10,
                remainingQty: 10,
                buyTransactionId: 't1',
                batchId: 'b1',
                source: 'Zerodha',
              },
            ],
          },
          taxfreeProfit: 250,
        },
      ],
      { asOf: '2026-12-01', taxRules: DEFAULT_TAX_RULES },
    )

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.Portfolio)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      Instrument: 'HDFC Bank',
      ISIN: 'INE040A01034',
      Type: 'Stock',
      Qty: 10,
      'Taxfree Profit': 250,
    })
    expect(rows[1]).toMatchObject({
      Instrument: 'Total',
      Qty: 10,
      'Total Value': 1000,
      'Taxfree Profit': 250,
    })
  })
})
