import { format, isWithinInterval, parseISO } from 'date-fns'

/** Indian financial year: 1 Apr → 31 Mar */
export function getFyLabelForDate(date: Date | string): string {
  const d = typeof date === 'string' ? parseISO(date) : date
  const year = d.getFullYear()
  const month = d.getMonth() // 0-indexed
  if (month >= 3) {
    return `${year}–${String(year + 1).slice(-2)}`
  }
  return `${year - 1}–${String(year).slice(-2)}`
}

export function getCurrentFyLabel(asOf: Date = new Date()): string {
  return getFyLabelForDate(asOf)
}

export function parseFyLabel(label: string): { startYear: number; endYear: number } {
  const match = label.match(/^(\d{4})[–-](\d{2}|\d{4})$/)
  if (!match) {
    throw new Error(`Invalid FY label: ${label}`)
  }
  const startYear = Number(match[1])
  const endPart = match[2]
  const endYear = endPart.length === 2 ? 2000 + Number(endPart) : Number(endPart)
  return { startYear, endYear }
}

export function getFyDateRange(label: string): { start: Date; end: Date } {
  const { startYear, endYear } = parseFyLabel(label)
  return {
    start: new Date(startYear, 3, 1),
    end: new Date(endYear, 2, 31, 23, 59, 59, 999),
  }
}

export function isDateInFy(date: string, fyLabel: string): boolean {
  const d = parseISO(date)
  const { start, end } = getFyDateRange(fyLabel)
  return isWithinInterval(d, { start, end })
}

export function listRecentFyLabels(count = 6, asOf: Date = new Date()): string[] {
  const current = getCurrentFyLabel(asOf)
  const { startYear } = parseFyLabel(current)
  const labels: string[] = []
  for (let i = 0; i < count; i++) {
    const y = startYear - i
    labels.push(`${y}–${String(y + 1).slice(-2)}`)
  }
  return labels
}

export function formatFyRange(label: string): string {
  const { start, end } = getFyDateRange(label)
  return `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`
}
