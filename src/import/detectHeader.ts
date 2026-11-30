const HEADER_HINTS = [
  'date',
  'trade',
  'txn',
  'transaction',
  'instrument',
  'stock',
  'scrip',
  'symbol',
  'isin',
  'buy',
  'sell',
  'side',
  'type',
  'qty',
  'quantity',
  'units',
  'price',
  'rate',
  'nav',
  'brokerage',
  'fees',
  'amount',
  'value',
  'order',
  'security',
  'scheme',
  'name',
  'execution',
  'exchange',
]

function cellText(value: unknown): string {
  if (value == null) return ''
  if (value instanceof Date) return ''
  return String(value).trim()
}

function looksNumeric(value: string): boolean {
  if (!value) return false
  const cleaned = value.replace(/[,₹\s]/g, '')
  return /^-?\d+(\.\d+)?$/.test(cleaned)
}

function looksLikeDate(value: string): boolean {
  if (!value) return false
  return (
    /^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/.test(value) ||
    /^\d{1,2}[- ][A-Za-z]{3}/.test(value) ||
    /^\d+(\.\d+)?$/.test(value) // excel serials are handled elsewhere; weak signal
  )
}

/** Score a candidate header row: higher is better. */
export function scoreHeaderRow(row: unknown[]): number {
  const cells = row.map(cellText)
  const nonEmpty = cells.filter(Boolean)
  if (nonEmpty.length < 2) return -1

  let score = nonEmpty.length * 2
  let hintHits = 0
  let numericPenalty = 0

  for (const cell of nonEmpty) {
    const lower = cell.toLowerCase()
    if (HEADER_HINTS.some((h) => lower.includes(h))) hintHits += 1
    if (looksNumeric(cell) || looksLikeDate(cell)) numericPenalty += 1
  }

  score += hintHits * 8
  score -= numericPenalty * 4

  // Prefer mostly unique labels
  const unique = new Set(nonEmpty.map((c) => c.toLowerCase()))
  if (unique.size === nonEmpty.length) score += 2

  return score
}

export function detectHeaderRowIndex(matrix: unknown[][], maxScan = 40): number {
  let bestIndex = 0
  let bestScore = -1

  const limit = Math.min(matrix.length, maxScan)
  for (let i = 0; i < limit; i++) {
    const score = scoreHeaderRow(matrix[i] ?? [])
    if (score > bestScore) {
      bestScore = score
      bestIndex = i
    }
  }

  // If nothing looked like a header, fall back to first non-empty row
  if (bestScore < 0) {
    const firstNonEmpty = matrix.findIndex((row) =>
      (row ?? []).some((c) => cellText(c).length > 0),
    )
    return firstNonEmpty >= 0 ? firstNonEmpty : 0
  }

  return bestIndex
}

export function matrixToSheet(
  matrix: unknown[][],
  sheetName: string,
  headerRowIndex?: number,
): {
  name: string
  headers: string[]
  rows: Record<string, unknown>[]
  headerRowIndex: number
} {
  if (!matrix.length) {
    return { name: sheetName, headers: [], rows: [], headerRowIndex: 0 }
  }

  const detected = headerRowIndex ?? detectHeaderRowIndex(matrix)
  const headerRow = (matrix[detected] ?? []).map((c) => cellText(c))

  // Ensure unique header keys if duplicates exist
  const seen = new Map<string, number>()
  const normalizedHeaders = headerRow.map((h) => {
    if (!h) return ''
    const count = seen.get(h) ?? 0
    seen.set(h, count + 1)
    return count === 0 ? h : `${h}_${count + 1}`
  })

  const rows: Record<string, unknown>[] = []
  for (let i = detected + 1; i < matrix.length; i++) {
    const line = matrix[i]
    if (!line || line.every((c) => cellText(c) === '')) continue

    const row: Record<string, unknown> = {}
    let filled = 0
    normalizedHeaders.forEach((h, idx) => {
      if (!h) return
      const value = line[idx]
      row[h] = value
      if (cellText(value) !== '') filled += 1
    })
    if (filled > 0) rows.push(row)
  }

  return {
    name: sheetName,
    headers: normalizedHeaders.filter(Boolean),
    rows,
    headerRowIndex: detected,
  }
}
