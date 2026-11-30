import type { ColumnMapping, StandardField } from '@/domain/types'

const FIELD_ALIASES: Record<Exclude<StandardField, 'ignore'>, string[]> = {
  date: [
    'execution date and time',
    'execution date',
    'transaction date',
    'trade date',
    'order date',
    'txn date',
    'tradedate',
    'buy date',
    'sell date',
    'date',
  ],
  instrument: [
    'stock name',
    'instrument name',
    'instrument',
    'scrip name',
    'security name',
    'scheme name',
    'company',
    'tradingsymbol',
    'symbol',
    'name',
  ],
  isin: ['isin', 'isin code'],
  type: [
    'transaction type',
    'buy/sell',
    'trade type',
    'txn type',
    'side',
    'action',
    'type',
  ],
  quantity: ['quantity', 'qty', 'units', 'shares', 'volume'],
  price: [
    'avg price',
    'average price',
    'trade price',
    'unit price',
    'price',
    'rate',
    'nav',
  ],
  amount: [
    'trade value',
    'total value',
    'total amount',
    'consideration',
    'amount',
    'value',
  ],
  fees: [
    'fees',
    'brokerage',
    'charges',
    'total charges',
    'txn charges',
    'expense',
  ],
  broker: ['broker', 'source', 'platform'],
  accountNickname: ['account nickname', 'account', 'nickname', 'portfolio'],
  transactionId: [
    'exchange order id',
    'transaction id',
    'trade id',
    'order id',
    'txn id',
    'ref',
    'reference',
  ],
  notes: ['notes', 'remark', 'remarks', 'comment', 'order status'],
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
}

function findHeader(
  normalized: Array<{ raw: string; norm: string }>,
  aliases: string[],
  used: Set<string>,
): string | undefined {
  // Prefer exact matches first, then includes
  for (const alias of aliases) {
    const exact = normalized.find((h) => !used.has(h.raw) && h.norm === alias)
    if (exact) return exact.raw
  }
  for (const alias of aliases) {
    const partial = normalized.find((h) => !used.has(h.raw) && h.norm.includes(alias))
    if (partial) return partial.raw
  }
  return undefined
}

export function suggestColumnMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }))
  const mapping: ColumnMapping = {}
  const used = new Set<string>()

  // Resolve instrument before generic "name" collisions by field order above
  for (const [field, aliases] of Object.entries(FIELD_ALIASES) as Array<
    [Exclude<StandardField, 'ignore'>, string[]]
  >) {
    const hit = findHeader(normalized, aliases, used)
    if (hit) {
      mapping[field] = hit
      used.add(hit)
    }
  }

  return mapping
}

export const REQUIRED_FIELDS: Array<Exclude<StandardField, 'ignore'>> = [
  'date',
  'instrument',
  'type',
  'quantity',
]

export function mappingIsComplete(mapping: ColumnMapping): boolean {
  const baseOk = REQUIRED_FIELDS.every((f) => Boolean(mapping[f]))
  const hasPriceOrAmount = Boolean(mapping.price || mapping.amount)
  return baseOk && hasPriceOrAmount
}
