import { describe, expect, it } from 'vitest'
import { detectHeaderRowIndex, matrixToSheet, scoreHeaderRow } from './detectHeader'

describe('detectHeaderRowIndex', () => {
  it('skips broker title rows and finds trade columns', () => {
    const matrix = [
      ['Tradebook'],
      ['From', '2024-01-01', 'To', '2024-12-31'],
      [],
      ['Trade Date', 'Stock Name', 'Buy/Sell', 'Qty', 'Price', 'ISIN'],
      ['2024-01-15', 'HDFC Bank', 'BUY', '10', '1450.5', 'INE040A01034'],
    ]
    expect(detectHeaderRowIndex(matrix)).toBe(3)
    const sheet = matrixToSheet(matrix, 'tradebook')
    expect(sheet.headers).toEqual([
      'Trade Date',
      'Stock Name',
      'Buy/Sell',
      'Qty',
      'Price',
      'ISIN',
    ])
    expect(sheet.rows).toHaveLength(1)
    expect(sheet.rows[0]['Stock Name']).toBe('HDFC Bank')
  })

  it('uses first row when it already looks like headers', () => {
    const matrix = [
      ['Transaction date', 'Instrument name', 'Transaction type', 'Quantity', 'Price'],
      ['2024-01-15', 'HDFC Bank', 'BUY', '10', '1450.5'],
    ]
    expect(detectHeaderRowIndex(matrix)).toBe(0)
  })

  it('scores real headers higher than title rows', () => {
    expect(scoreHeaderRow(['Tradebook'])).toBeLessThan(
      scoreHeaderRow(['Trade Date', 'Stock Name', 'Qty', 'Price']),
    )
  })
})
