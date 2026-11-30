export type TransactionType = 'BUY' | 'SELL' | 'UNSUPPORTED'

export type BrokerSource =
  | 'Zerodha'
  | 'Groww'
  | 'Upstox'
  | 'Angel One'
  | 'Other'
  | 'Mutual fund statement'
  | 'Generic CSV/Excel'

export type GainKind = 'STCG' | 'LTCG' | 'STCL' | 'LTCL'

export interface TaxRules {
  ltcgHoldingDays: number
  ltcgExemptionLimit: number
  ltcgRatePercent: number
  stcgRatePercent: number
}

export const DEFAULT_TAX_RULES: TaxRules = {
  ltcgHoldingDays: 365,
  ltcgExemptionLimit: 125000,
  ltcgRatePercent: 12.5,
  stcgRatePercent: 20,
}

export interface AppSettings {
  id: 'settings'
  selectedFyLabel: string
  taxRules: TaxRules
  onboardingComplete: boolean
  /** One-time Portfolio table column tour */
  portfolioTourSeen?: boolean
}

export interface ImportBatch {
  id: string
  fileName: string
  source: BrokerSource
  accountNickname?: string
  importedAt: string
  rowCount: number
  skippedDuplicates: number
  skippedInvalid: number
  warnings: string[]
}

export interface Transaction {
  id: string
  batchId: string
  date: string
  instrument: string
  isin?: string
  type: 'BUY' | 'SELL'
  quantity: number
  price: number
  fees: number
  broker?: string
  accountNickname?: string
  transactionId?: string
  notes?: string
  source: BrokerSource
  duplicateKey: string
}

export interface OpenLot {
  id: string
  instrumentKey: string
  instrument: string
  isin?: string
  buyDate: string
  buyPrice: number
  buyFeesAllocated: number
  originalQty: number
  remainingQty: number
  buyTransactionId: string
  batchId: string
  source: BrokerSource
}

export interface RealisedMatch {
  id: string
  instrumentKey: string
  instrument: string
  isin?: string
  buyDate: string
  sellDate: string
  quantity: number
  buyPrice: number
  sellPrice: number
  buyFeesAllocated: number
  sellFeesAllocated: number
  costBasis: number
  proceeds: number
  gain: number
  holdingDays: number
  kind: GainKind
  buyTransactionId: string
  sellTransactionId: string
  buyBatchId: string
  sellBatchId: string
  source: BrokerSource
}

export interface Holding {
  instrumentKey: string
  instrument: string
  isin?: string
  quantity: number
  avgCost: number
  totalCost: number
  ltcgEligibleQty: number
  lots: OpenLot[]
}

export interface PortfolioSnapshot {
  lots: OpenLot[]
  realised: RealisedMatch[]
  holdings: Holding[]
  rebuiltAt: string
}

export interface FyTaxSummary {
  fyLabel: string
  realisedLtcg: number
  realisedStcg: number
  realisedLtcl: number
  realisedStcl: number
  netLtcg: number
  netStcg: number
  exemptionUsed: number
  exemptionRemaining: number
  taxableLtcg: number
  matchCount: number
}

export type StandardField =
  | 'date'
  | 'instrument'
  | 'isin'
  | 'type'
  | 'quantity'
  | 'price'
  | 'amount'
  | 'fees'
  | 'broker'
  | 'accountNickname'
  | 'transactionId'
  | 'notes'
  | 'ignore'

export type ColumnMapping = Partial<Record<StandardField, string>>
