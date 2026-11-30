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

/** Remind the user to re-import / refresh trade data. */
export type UpdateReminderCadence = 'off' | 'daily' | 'monthly' | 'yearly'

export interface UpdateReminderSettings {
  cadence: UpdateReminderCadence
  /**
   * Yearly reminder month-day as `MM-DD` (e.g. `04-01` for 1 Apr).
   * Ignored unless cadence is `yearly`.
   */
  yearlyMonthDay: string
  /** Ask the browser for Notification permission and ping when due (best-effort). */
  browserNotifications: boolean
  /** Local calendar date `yyyy-MM-dd` when the user last dismissed / confirmed an update. */
  lastAcknowledgedOn?: string
}

export const DEFAULT_UPDATE_REMINDER: UpdateReminderSettings = {
  cadence: 'off',
  yearlyMonthDay: '04-01',
  browserNotifications: false,
}

export interface AppSettings {
  id: 'settings'
  selectedFyLabel: string
  taxRules: TaxRules
  onboardingComplete: boolean
  /** One-time Portfolio table column tour */
  portfolioTourSeen?: boolean
  updateReminder?: UpdateReminderSettings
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

/** Full tax position after set-off + §112A exemption (extends summariseFy). */
export interface LossUtilisationLine {
  source: 'current-year' | 'carry-forward'
  lossType: 'STCL' | 'LTCL'
  against: 'STCG' | 'LTCG'
  amount: number
  originFyLabel?: string
  recordId?: string
}

export interface FyTaxPosition extends FyTaxSummary {
  netStcgAfterSetOff: number
  netLtcgAfterSetOff: number
  unusedCurrentStcl: number
  unusedCurrentLtcl: number
  taxableStcg: number
  estimatedTaxLtcg: number
  estimatedTaxStcg: number
  estimatedTax: number
  utilisations: LossUtilisationLine[]
  ruleNotes: string
}

export type LossFilingStatus = 'filed-on-time' | 'not-filed' | 'unknown'

export interface CapitalLossRecord {
  id: string
  originFyLabel: string
  lossType: 'STCL' | 'LTCL'
  originalAmount: number
  previouslyUtilised: number
  remainingAmount: number
  filingStatus: LossFilingStatus
  carryForwardEligible: boolean
  expiryFyLabel: string
  notes?: string
  source: 'manual' | 'imported'
  createdAt: string
  updatedAt: string
}

export type PriceSourceKind = 'ledger-latest' | 'manual' | 'snapshot'

export interface PriceSnapshot {
  id: string
  instrumentKey: string
  instrument: string
  isin?: string
  price: number
  asOfDate: string
  source: PriceSourceKind
  notes?: string
  updatedAt: string
}

export interface SimulationSale {
  id: string
  instrumentKey: string
  instrument: string
  isin?: string
  quantity: number
  price: number
  priceDate: string
  priceSource: PriceSourceKind
}

export interface SimulationState {
  id: 'simulation'
  sales: SimulationSale[]
  updatedAt: string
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
