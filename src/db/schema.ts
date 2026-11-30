import Dexie, { type EntityTable } from 'dexie'
import { z } from 'zod'
import type {
  AppSettings,
  CapitalLossRecord,
  ImportBatch,
  PortfolioSnapshot,
  PriceSnapshot,
  SimulationState,
  Transaction,
} from '@/domain/types'
import { DEFAULT_TAX_RULES } from '@/domain/types'
import { getCurrentFyLabel } from '@/domain/fy'

const backupSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  exportedAt: z.string(),
  settings: z.object({
    id: z.literal('settings'),
    selectedFyLabel: z.string(),
    taxRules: z.object({
      ltcgHoldingDays: z.number(),
      ltcgExemptionLimit: z.number(),
      ltcgRatePercent: z.number(),
      stcgRatePercent: z.number(),
    }),
    onboardingComplete: z.boolean(),
    portfolioTourSeen: z.boolean().optional(),
    updateReminder: z
      .object({
        cadence: z.enum(['off', 'daily', 'monthly', 'yearly']),
        yearlyMonthDay: z.string(),
        browserNotifications: z.boolean(),
        lastAcknowledgedOn: z.string().optional(),
      })
      .optional(),
  }),
  transactions: z.array(z.record(z.string(), z.unknown())),
  importBatches: z.array(z.record(z.string(), z.unknown())),
  portfolio: z.record(z.string(), z.unknown()).optional(),
  capitalLosses: z.array(z.record(z.string(), z.unknown())).optional(),
  priceSnapshots: z.array(z.record(z.string(), z.unknown())).optional(),
  simulation: z.record(z.string(), z.unknown()).optional(),
})

export class TaxFolioDB extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>
  importBatches!: EntityTable<ImportBatch, 'id'>
  settings!: EntityTable<AppSettings, 'id'>
  portfolio!: EntityTable<PortfolioSnapshot & { id: 'portfolio' }, 'id'>
  capitalLosses!: EntityTable<CapitalLossRecord, 'id'>
  priceSnapshots!: EntityTable<PriceSnapshot, 'id'>
  simulation!: EntityTable<SimulationState, 'id'>

  constructor() {
    super('taxfolio')
    this.version(1).stores({
      transactions: 'id, batchId, date, instrument, type, duplicateKey, source',
      importBatches: 'id, importedAt, source',
      settings: 'id',
      portfolio: 'id',
    })
    this.version(2).stores({
      transactions: 'id, batchId, date, instrument, type, duplicateKey, source',
      importBatches: 'id, importedAt, source',
      settings: 'id',
      portfolio: 'id',
      capitalLosses: 'id, originFyLabel, lossType',
      priceSnapshots: 'id, instrumentKey, asOfDate',
      simulation: 'id',
    })
  }
}

export const db = new TaxFolioDB()

export async function ensureSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('settings')
  if (existing) return existing
  const defaults: AppSettings = {
    id: 'settings',
    selectedFyLabel: getCurrentFyLabel(),
    taxRules: { ...DEFAULT_TAX_RULES },
    onboardingComplete: false,
  }
  await db.settings.put(defaults)
  return defaults
}

const ALL_TABLES = () => [
  db.transactions,
  db.importBatches,
  db.portfolio,
  db.settings,
  db.capitalLosses,
  db.priceSnapshots,
  db.simulation,
]

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', ALL_TABLES(), async () => {
    await db.transactions.clear()
    await db.importBatches.clear()
    await db.portfolio.clear()
    await db.capitalLosses.clear()
    await db.priceSnapshots.clear()
    await db.simulation.clear()
    const settings = await ensureSettings()
    await db.settings.put({
      ...settings,
      onboardingComplete: false,
      portfolioTourSeen: false,
    })
  })
}

export interface BackupPayload {
  version: 1 | 2
  exportedAt: string
  settings: AppSettings
  transactions: Transaction[]
  importBatches: ImportBatch[]
  portfolio: (PortfolioSnapshot & { id: 'portfolio' }) | undefined
  capitalLosses?: CapitalLossRecord[]
  priceSnapshots?: PriceSnapshot[]
  simulation?: SimulationState
}

export async function exportBackup(): Promise<BackupPayload> {
  const settings = await ensureSettings()
  const transactions = await db.transactions.toArray()
  const importBatches = await db.importBatches.toArray()
  const portfolio = await db.portfolio.get('portfolio')
  const capitalLosses = await db.capitalLosses.toArray()
  const priceSnapshots = await db.priceSnapshots.toArray()
  const simulation = await db.simulation.get('simulation')
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    transactions,
    importBatches,
    portfolio,
    capitalLosses,
    priceSnapshots,
    simulation,
  }
}

export async function importBackup(payload: BackupPayload): Promise<void> {
  const parsed = backupSchema.safeParse(payload)
  if (!parsed.success) throw new Error('Invalid backup file')
  await db.transaction('rw', ALL_TABLES(), async () => {
    await db.transactions.clear()
    await db.importBatches.clear()
    await db.portfolio.clear()
    await db.capitalLosses.clear()
    await db.priceSnapshots.clear()
    await db.simulation.clear()
    await db.settings.put(payload.settings)
    await db.transactions.bulkPut(payload.transactions)
    await db.importBatches.bulkPut(payload.importBatches)
    if (payload.portfolio) await db.portfolio.put(payload.portfolio)
    if (payload.capitalLosses?.length) {
      await db.capitalLosses.bulkPut(payload.capitalLosses as CapitalLossRecord[])
    }
    if (payload.priceSnapshots?.length) {
      await db.priceSnapshots.bulkPut(payload.priceSnapshots as PriceSnapshot[])
    }
    if (payload.simulation) await db.simulation.put(payload.simulation as SimulationState)
  })
}
