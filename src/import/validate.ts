import { parse, isValid, format } from 'date-fns'
import type { BrokerSource, ColumnMapping, Transaction } from '@/domain/types'
import { instrumentKey } from '@/domain/instrument'

export interface RawRow {
  [key: string]: unknown
}

export interface ValidatedRow {
  rowIndex: number
  status: 'valid' | 'invalid' | 'unsupported' | 'duplicate'
  errors: string[]
  warnings: string[]
  transaction?: Omit<Transaction, 'id' | 'batchId'>
  raw: RawRow
}

const DATE_FORMATS = [
  'yyyy-MM-dd',
  'dd-MM-yyyy',
  'dd/MM/yyyy',
  'MM/dd/yyyy',
  'd-M-yyyy',
  'd/M/yyyy',
  'yyyy/MM/dd',
  'dd-MMM-yyyy',
  'dd MMM yyyy',
  'dd-MM-yyyy hh:mm:ss a',
  'dd-MM-yyyy h:mm:ss a',
  'dd-MM-yyyy hh:mm a',
  'dd-MM-yyyy h:mm a',
  'dd/MM/yyyy hh:mm:ss a',
  'dd/MM/yyyy h:mm:ss a',
  'dd/MM/yyyy hh:mm a',
  'dd/MM/yyyy h:mm a',
]

function cell(row: RawRow, header: string | undefined): string {
  if (!header) return ''
  const v = row[header]
  if (v == null) return ''
  if (v instanceof Date) return format(v, 'yyyy-MM-dd')
  return String(v).trim()
}

function parseDate(value: string): string | null {
  if (!value) return null
  // Excel serial date number
  if (/^\d+(\.\d+)?$/.test(value)) {
    const n = Number(value)
    if (n > 20000 && n < 80000) {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30))
      const d = new Date(excelEpoch.getTime() + n * 86400000)
      return format(d, 'yyyy-MM-dd')
    }
  }
  for (const fmt of DATE_FORMATS) {
    const d = parse(value, fmt, new Date())
    if (isValid(d)) return format(d, 'yyyy-MM-dd')
  }
  // Groww-style: "31-05-2022 02:02:40 PM" — try date part only
  const datePart = value.split(/\s+/)[0]
  if (datePart && datePart !== value) {
    for (const fmt of ['dd-MM-yyyy', 'dd/MM/yyyy', 'yyyy-MM-dd']) {
      const d = parse(datePart, fmt, new Date())
      if (isValid(d)) return format(d, 'yyyy-MM-dd')
    }
  }
  const iso = new Date(value)
  if (!Number.isNaN(iso.getTime())) return format(iso, 'yyyy-MM-dd')
  return null
}

function parseNumber(value: string): number | null {
  if (!value) return null
  const cleaned = value.replace(/,/g, '').replace(/₹/g, '').replace(/\s/g, '')
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

function normalizeType(value: string): 'BUY' | 'SELL' | 'UNSUPPORTED' | null {
  const v = value.trim().toUpperCase()
  if (!v) return null
  if (['BUY', 'B', 'PURCHASE', 'BOUGHT'].includes(v)) return 'BUY'
  if (['SELL', 'S', 'SALE', 'SOLD', 'REDEEM', 'REDEMPTION'].includes(v)) return 'SELL'
  return 'UNSUPPORTED'
}

export function buildDuplicateKey(input: {
  date: string
  instrument: string
  isin?: string
  type: string
  quantity: number
  price: number
  transactionId?: string
}): string {
  const base = [
    input.date,
    instrumentKey(input.isin, input.instrument),
    input.type,
    input.quantity.toFixed(6),
    input.price.toFixed(4),
  ].join('|')
  return input.transactionId ? `${base}|${input.transactionId}` : base
}

export function validateRows(
  rows: RawRow[],
  mapping: ColumnMapping,
  opts: {
    source: BrokerSource
    accountNickname?: string
    existingKeys: Set<string>
  },
): ValidatedRow[] {
  const seenInFile = new Set<string>()

  return rows.map((raw, index) => {
    const errors: string[] = []
    const warnings: string[] = []

    const dateRaw = cell(raw, mapping.date)
    const instrument = cell(raw, mapping.instrument)
    const isin = cell(raw, mapping.isin) || undefined
    const typeRaw = cell(raw, mapping.type)
    const qtyRaw = cell(raw, mapping.quantity)
    const priceRaw = cell(raw, mapping.price)
    const amountRaw = cell(raw, mapping.amount)
    const feesRaw = cell(raw, mapping.fees)
    const broker = cell(raw, mapping.broker) || undefined
    const accountNickname =
      cell(raw, mapping.accountNickname) || opts.accountNickname || undefined
    const transactionId = cell(raw, mapping.transactionId) || undefined
    const notes = cell(raw, mapping.notes) || undefined

    const date = parseDate(dateRaw)
    if (!dateRaw) errors.push('Missing date')
    else if (!date) errors.push('Invalid date')

    if (!instrument) errors.push('Missing instrument')

    const type = normalizeType(typeRaw)
    if (!typeRaw) errors.push('Missing transaction type')
    else if (type === 'UNSUPPORTED') {
      return {
        rowIndex: index,
        status: 'unsupported' as const,
        errors: [`Unsupported transaction type: ${typeRaw}`],
        warnings,
        raw,
      }
    } else if (!type) {
      errors.push('Invalid transaction type')
    }

    const quantity = parseNumber(qtyRaw)
    if (!qtyRaw) errors.push('Missing quantity')
    else if (quantity == null) errors.push('Invalid quantity')
    else if (quantity <= 0) errors.push('Quantity must be positive')

    let price = parseNumber(priceRaw)
    const amount = parseNumber(amountRaw)

    if (priceRaw) {
      if (price == null) errors.push('Invalid price')
      else if (price < 0) errors.push('Price cannot be negative')
    } else if (amountRaw) {
      if (amount == null) errors.push('Invalid total value/amount')
      else if (amount < 0) errors.push('Total value cannot be negative')
      else if (quantity != null && quantity > 0) {
        price = amount / quantity
        warnings.push('Price derived from total value ÷ quantity')
      } else {
        errors.push('Need quantity to derive price from total value')
      }
    } else {
      errors.push('Missing price or total value')
    }

    let fees = 0
    if (feesRaw) {
      const f = parseNumber(feesRaw)
      if (f == null) warnings.push('Invalid fees — treated as 0')
      else if (f < 0) warnings.push('Negative fees — treated as 0')
      else fees = f
    }

    if (
      errors.length > 0 ||
      !date ||
      quantity == null ||
      price == null ||
      (type !== 'BUY' && type !== 'SELL')
    ) {
      return { rowIndex: index, status: 'invalid', errors, warnings, raw }
    }

    const tradeType: 'BUY' | 'SELL' = type

    const duplicateKey = buildDuplicateKey({
      date,
      instrument,
      isin,
      type: tradeType,
      quantity,
      price,
      transactionId,
    })

    if (seenInFile.has(duplicateKey) || opts.existingKeys.has(duplicateKey)) {
      return {
        rowIndex: index,
        status: 'duplicate',
        errors: ['Duplicate of an existing or earlier row'],
        warnings,
        raw,
      }
    }
    seenInFile.add(duplicateKey)

    return {
      rowIndex: index,
      status: 'valid' as const,
      errors: [] as string[],
      warnings,
      raw,
      transaction: {
        date,
        instrument,
        isin,
        type: tradeType,
        quantity,
        price,
        fees,
        broker,
        accountNickname,
        transactionId,
        notes,
        source: opts.source,
        duplicateKey,
      },
    }
  })
}
