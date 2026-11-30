import { describe, expect, it } from 'vitest'
import { suggestColumnMapping } from './mapSuggest'
import { buildDuplicateKey, validateRows } from './validate'

describe('mapSuggest', () => {
  it('suggests common broker headers', () => {
    const mapping = suggestColumnMapping([
      'Trade Date',
      'Stock Name',
      'Buy/Sell',
      'Qty',
      'Price',
      'ISIN',
      'Brokerage',
    ])
    expect(mapping.date).toBe('Trade Date')
    expect(mapping.instrument).toBe('Stock Name')
    expect(mapping.type).toBe('Buy/Sell')
    expect(mapping.quantity).toBe('Qty')
    expect(mapping.price).toBe('Price')
    expect(mapping.isin).toBe('ISIN')
    expect(mapping.fees).toBe('Brokerage')
  })
})

describe('validateRows', () => {
  const mapping = {
    date: 'Transaction date',
    instrument: 'Instrument name',
    type: 'Transaction type',
    quantity: 'Quantity',
    price: 'Price',
    isin: 'ISIN',
  }

  it('rejects missing and invalid fields', () => {
    const rows = validateRows(
      [
        {
          'Transaction date': '',
          'Instrument name': 'HDFC',
          'Transaction type': 'BUY',
          Quantity: '10',
          Price: '100',
        },
        {
          'Transaction date': 'not-a-date',
          'Instrument name': 'HDFC',
          'Transaction type': 'BUY',
          Quantity: '10',
          Price: '100',
        },
        {
          'Transaction date': '2024-01-01',
          'Instrument name': 'HDFC',
          'Transaction type': 'BUY',
          Quantity: '0',
          Price: '100',
        },
        {
          'Transaction date': '2024-01-01',
          'Instrument name': 'HDFC',
          'Transaction type': 'SPLIT',
          Quantity: '10',
          Price: '100',
        },
      ],
      mapping,
      { source: 'Generic CSV/Excel', existingKeys: new Set() },
    )
    expect(rows[0].status).toBe('invalid')
    expect(rows[1].status).toBe('invalid')
    expect(rows[2].status).toBe('invalid')
    expect(rows[3].status).toBe('unsupported')
  })

  it('detects duplicates', () => {
    const key = buildDuplicateKey({
      date: '2024-01-15',
      instrument: 'HDFC Bank',
      isin: 'INE040A01034',
      type: 'BUY',
      quantity: 10,
      price: 1450.5,
    })
    const rows = validateRows(
      [
        {
          'Transaction date': '2024-01-15',
          'Instrument name': 'HDFC Bank',
          ISIN: 'INE040A01034',
          'Transaction type': 'BUY',
          Quantity: '10',
          Price: '1450.50',
        },
      ],
      mapping,
      { source: 'Zerodha', existingKeys: new Set([key]) },
    )
    expect(rows[0].status).toBe('duplicate')
  })

  it('accepts a valid buy row', () => {
    const rows = validateRows(
      [
        {
          'Transaction date': '15-01-2024',
          'Instrument name': 'HDFC Bank',
          'Transaction type': 'BUY',
          Quantity: '10',
          Price: '1,450.50',
        },
      ],
      mapping,
      { source: 'Generic CSV/Excel', existingKeys: new Set() },
    )
    expect(rows[0].status).toBe('valid')
    expect(rows[0].transaction?.date).toBe('2024-01-15')
    expect(rows[0].transaction?.quantity).toBe(10)
  })

  it('derives price from Groww total Value', () => {
    const growwMapping = suggestColumnMapping([
      'Stock name',
      'Symbol',
      'ISIN',
      'Type',
      'Quantity',
      'Value',
      'Exchange',
      'Exchange Order Id',
      'Execution date and time',
      'Order status',
    ])
    expect(growwMapping.instrument).toBe('Stock name')
    expect(growwMapping.amount).toBe('Value')
    expect(growwMapping.date).toBe('Execution date and time')
    expect(growwMapping.price).toBeUndefined()

    const rows = validateRows(
      [
        {
          'Stock name': 'HAVELLS INDIA LIMITED',
          Symbol: 'HAVELLS',
          ISIN: 'INE176B01034',
          Type: 'BUY',
          Quantity: '10',
          Value: '3024.5',
          'Exchange Order Id': '1100000000000000',
          'Execution date and time': '31-05-2022 02:02:40 PM',
          'Order status': 'Executed',
        },
      ],
      growwMapping,
      { source: 'Groww', existingKeys: new Set() },
    )
    expect(rows[0].status).toBe('valid')
    expect(rows[0].transaction?.date).toBe('2022-05-31')
    expect(rows[0].transaction?.price).toBeCloseTo(302.45, 5)
    expect(rows[0].warnings.some((w) => w.includes('derived'))).toBe(true)
  })
})
