export function normalizeInstrumentName(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/[^A-Z0-9 .&/-]/g, '')
}

export function instrumentKey(isin: string | undefined, instrument: string): string {
  if (isin && isin.trim()) {
    return `ISIN:${isin.trim().toUpperCase()}`
  }
  return `NAME:${normalizeInstrumentName(instrument)}`
}
