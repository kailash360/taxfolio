import type { BrokerSource } from './types'

export type AssetKind =
  | 'stock'
  | 'preference_share'
  | 'mutual_fund'
  | 'bond'
  | 'government_security'
  | 'warrant'
  | 'money_market'
  | 'securitised'
  | 'other'
  | 'unknown'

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

/**
 * Classify Indian instruments from ISIN structure (NSDL-style):
 * - chars 1–2: country (`IN`)
 * - char 3: issuer type (`E` company, `F` mutual fund, `0–4`/`A–D` government, …)
 * - chars 8–9: security type (`01` equity, `07–11` bonds/debentures, …)
 *
 * Falls back to import source when ISIN is missing.
 */
export function classifyAssetKind(opts: {
  isin?: string
  sources?: Iterable<BrokerSource>
}): AssetKind {
  const isin = opts.isin?.trim().toUpperCase()
  if (isin) {
    const fromIsin = classifyFromIndianIsin(isin)
    if (fromIsin) return fromIsin
  }
  for (const source of opts.sources ?? []) {
    if (source === 'Mutual fund statement') return 'mutual_fund'
  }
  return 'unknown'
}

export function assetKindLabel(kind: AssetKind): string {
  switch (kind) {
    case 'stock':
      return 'Stock'
    case 'preference_share':
      return 'Preference share'
    case 'mutual_fund':
      return 'Mutual fund'
    case 'bond':
      return 'Bond'
    case 'government_security':
      return 'Govt security'
    case 'warrant':
      return 'Warrant'
    case 'money_market':
      return 'Money market'
    case 'securitised':
      return 'Securitised'
    case 'other':
      return 'Other'
    case 'unknown':
      return '—'
  }
}

function classifyFromIndianIsin(isin: string): AssetKind | null {
  if (!/^IN[A-Z0-9]{9,10}$/.test(isin)) return null

  const issuerType = isin[2]
  const securityType = isin.length >= 9 ? isin.slice(7, 9) : ''

  if (issuerType === 'F') return 'mutual_fund'
  if ('01234ABCD'.includes(issuerType)) return 'government_security'

  // Company / banking / partly-paid / alternate company series
  if ('EG9'.includes(issuerType)) {
    return classifyCompanySecurityType(securityType)
  }

  // Unknown issuer letter but still an IN ISIN
  if (securityType) return classifyCompanySecurityType(securityType)
  return 'other'
}

function classifyCompanySecurityType(securityType: string): AssetKind {
  switch (securityType) {
    case '01':
      return 'stock'
    case '03':
    case '04':
      return 'preference_share'
    case '05': // deep discount bond
    case '06': // floating rate bond
    case '07':
    case '08':
    case '09':
    case '10':
    case '11':
      return 'bond'
    case '13':
      return 'warrant'
    case '14': // commercial paper
    case '16': // certificate of deposit
      return 'money_market'
    case '15':
    case '18':
      return 'securitised'
    case '19':
      return 'mutual_fund'
    case '02': // postal savings etc.
      return 'other'
    default:
      return 'other'
  }
}
