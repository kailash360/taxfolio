import Dexie, { type EntityTable } from 'dexie'
import { z } from 'zod'
import type {
  AppSettings,
  ImportBatch,
  PortfolioSnapshot,
  Transaction,
} from '@/domain/types'
import { DEFAULT_TAX_RULES } from '@/domain/types'
import { getCurrentFyLabel } from '@/domain/fy'

const backupSchema = z.object({
  version: z.literal(1),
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
  }),
  transactions: z.array(z.record(z.string(), z.unknown())),
  importBatches: z.array(z.record(z.string(), z.unknown())),
  portfolio: z.record(z.string(), z.unknown()).optional(),
})

export class TaxFolioDB extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>
  importBatches!: EntityTable<ImportBatch, 'id'>
  settings!: EntityTable<AppSettings, 'id'>
  portfolio!: EntityTable<PortfolioSnapshot & { id: 'portfolio' }, 'id'>

  constructor() {
    super('taxfolio')
    this.version(1).stores({
      transactions: 'id, batchId, date, instrument, type, duplicateKey, source',
      importBatches: 'id, importedAt, source',
      settings: 'id',
      portfolio: 'id',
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

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', db.transactions, db.importBatches, db.portfolio, db.settings, async () => {
    await db.transactions.clear()
    await db.importBatches.clear()
    await db.portfolio.clear()
    const settings = await ensureSettings()
    await db.settings.put({
      ...settings,
      onboardingComplete: false,
      portfolioTourSeen: false,
    })
  })
}

export interface BackupPayload {
  version: 1
  exportedAt: string
  settings: AppSettings
  transactions: Transaction[]
  importBatches: ImportBatch[]
  portfolio: (PortfolioSnapshot & { id: 'portfolio' }) | undefined
}

export async function exportBackup(): Promise<BackupPayload> {
  const settings = await ensureSettings()
  const transactions = await db.transactions.toArray()
  const importBatches = await db.importBatches.toArray()
  const portfolio = await db.portfolio.get('portfolio')
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    transactions,
    importBatches,
    portfolio,
  }
}

export async function importBackup(payload: BackupPayload): Promise<void> {
  const parsed = backupSchema.safeParse(payload)
  if (!parsed.success) throw new Error('Invalid backup file')
  await db.transaction(
    'rw',
    db.transactions,
    db.importBatches,
    db.portfolio,
    db.settings,
    async () => {
      await db.transactions.clear()
      await db.importBatches.clear()
      await db.portfolio.clear()
      await db.settings.put(payload.settings)
      await db.transactions.bulkPut(payload.transactions)
      await db.importBatches.bulkPut(payload.importBatches)
      if (payload.portfolio) await db.portfolio.put(payload.portfolio)
    },
  )
}
