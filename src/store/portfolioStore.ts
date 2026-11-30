import { create } from 'zustand'
import {
  clearAllData,
  db,
  ensureSettings,
  exportBackup,
  importBackup,
  type BackupPayload,
} from '@/db/schema'
import { getCurrentFyLabel } from '@/domain/fy'
import { reconstructPortfolio } from '@/domain/fifo'
import { carryForwardExpiryFy } from '@/domain/taxRulesFy'
import { normalizeUpdateReminder, todayYmd } from '@/domain/updateReminder'
import type {
  AppSettings,
  CapitalLossRecord,
  ImportBatch,
  LossFilingStatus,
  PortfolioSnapshot,
  PriceSnapshot,
  SimulationSale,
  SimulationState,
  TaxRules,
  Transaction,
  UpdateReminderSettings,
} from '@/domain/types'
import { DEFAULT_TAX_RULES } from '@/domain/types'
import { uid } from '@/lib/utils'
import type { RebuildError, RebuildRequest, RebuildResponse } from '@/workers/portfolio.worker'

interface PortfolioState {
  hydrated: boolean
  rebuilding: boolean
  settings: AppSettings
  transactions: Transaction[]
  batches: ImportBatch[]
  snapshot: PortfolioSnapshot | null
  capitalLosses: CapitalLossRecord[]
  priceSnapshots: PriceSnapshot[]
  simulation: SimulationState
  hydrate: () => Promise<void>
  setSelectedFy: (label: string) => Promise<void>
  updateTaxRules: (rules: Partial<TaxRules>) => Promise<void>
  markPortfolioTourSeen: () => Promise<void>
  updateReminderSettings: (partial: Partial<UpdateReminderSettings>) => Promise<void>
  acknowledgeUpdateReminder: () => Promise<void>
  addImport: (batch: ImportBatch, txs: Transaction[]) => Promise<void>
  addImports: (items: Array<{ batch: ImportBatch; txs: Transaction[] }>) => Promise<void>
  deleteBatch: (batchId: string) => Promise<void>
  rebuild: () => Promise<void>
  clearAll: () => Promise<void>
  downloadBackup: () => Promise<void>
  restoreBackup: (payload: BackupPayload) => Promise<void>
  upsertCapitalLoss: (
    input: Omit<CapitalLossRecord, 'id' | 'remainingAmount' | 'expiryFyLabel' | 'createdAt' | 'updatedAt' | 'source'> & {
      id?: string
    },
  ) => Promise<void>
  deleteCapitalLoss: (id: string) => Promise<void>
  upsertPriceSnapshot: (input: Omit<PriceSnapshot, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>
  addSimulationSale: (sale: Omit<SimulationSale, 'id'> & { id?: string }) => Promise<void>
  updateSimulationSale: (id: string, patch: Partial<SimulationSale>) => Promise<void>
  removeSimulationSale: (id: string) => Promise<void>
  resetSimulation: () => Promise<void>
}

const emptySettings: AppSettings = {
  id: 'settings',
  selectedFyLabel: getCurrentFyLabel(),
  taxRules: { ...DEFAULT_TAX_RULES },
  onboardingComplete: false,
}

const emptySimulation = (): SimulationState => ({
  id: 'simulation',
  sales: [],
  updatedAt: new Date().toISOString(),
})

async function rebuildViaWorker(
  transactions: Transaction[],
  taxRules: TaxRules,
): Promise<PortfolioSnapshot> {
  const asOfDate = new Date().toISOString().slice(0, 10)

  if (typeof Worker === 'undefined') {
    return reconstructPortfolio(transactions, taxRules, asOfDate)
  }

  try {
    const worker = new Worker(
      new URL('../workers/portfolio.worker.ts', import.meta.url),
      { type: 'module' },
    )
    return await new Promise<PortfolioSnapshot>((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.terminate()
        reject(new Error('Worker timeout'))
      }, 30000)

      worker.onmessage = (e: MessageEvent<RebuildResponse | RebuildError>) => {
        clearTimeout(timer)
        worker.terminate()
        if (e.data.type === 'result') resolve(e.data.snapshot)
        else reject(new Error(e.data.message))
      }
      worker.onerror = (err) => {
        clearTimeout(timer)
        worker.terminate()
        reject(err)
      }

      const msg: RebuildRequest = {
        type: 'rebuild',
        transactions,
        taxRules,
        asOfDate,
      }
      worker.postMessage(msg)
    })
  } catch {
    return reconstructPortfolio(transactions, taxRules, asOfDate)
  }
}

export const usePortfolioStore = create<PortfolioState>((set, get) => ({
  hydrated: false,
  rebuilding: false,
  settings: emptySettings,
  transactions: [],
  batches: [],
  snapshot: null,
  capitalLosses: [],
  priceSnapshots: [],
  simulation: emptySimulation(),

  hydrate: async () => {
    const settings = await ensureSettings()
    const transactions = await db.transactions.orderBy('date').toArray()
    const batches = await db.importBatches.orderBy('importedAt').reverse().toArray()
    const portfolio = await db.portfolio.get('portfolio')
    const capitalLosses = await db.capitalLosses.toArray()
    const priceSnapshots = await db.priceSnapshots.toArray()
    const simulation = (await db.simulation.get('simulation')) ?? emptySimulation()
    set({
      hydrated: true,
      settings,
      transactions,
      batches,
      snapshot: portfolio ?? null,
      capitalLosses,
      priceSnapshots,
      simulation,
    })
    if (!portfolio && transactions.length > 0) {
      await get().rebuild()
    }
  },

  setSelectedFy: async (label) => {
    const settings = { ...get().settings, selectedFyLabel: label }
    await db.settings.put(settings)
    set({ settings })
  },

  markPortfolioTourSeen: async () => {
    const settings = { ...get().settings, portfolioTourSeen: true }
    await db.settings.put(settings)
    set({ settings })
  },

  updateReminderSettings: async (partial) => {
    const current = normalizeUpdateReminder(get().settings.updateReminder)
    const updateReminder = normalizeUpdateReminder({ ...current, ...partial })
    const settings = { ...get().settings, updateReminder }
    await db.settings.put(settings)
    set({ settings })
  },

  acknowledgeUpdateReminder: async () => {
    const current = normalizeUpdateReminder(get().settings.updateReminder)
    const settings = {
      ...get().settings,
      updateReminder: { ...current, lastAcknowledgedOn: todayYmd() },
    }
    await db.settings.put(settings)
    set({ settings })
  },

  updateTaxRules: async (partial) => {
    const settings = {
      ...get().settings,
      taxRules: { ...get().settings.taxRules, ...partial },
    }
    await db.settings.put(settings)
    set({ settings })
    await get().rebuild()
  },

  addImport: async (batch, txs) => {
    await get().addImports([{ batch, txs }])
  },

  addImports: async (items) => {
    if (items.length === 0) return
    await db.transaction('rw', db.importBatches, db.transactions, db.settings, async () => {
      for (const { batch, txs } of items) {
        await db.importBatches.put(batch)
        if (txs.length > 0) await db.transactions.bulkPut(txs)
      }
      const currentReminder = normalizeUpdateReminder(get().settings.updateReminder)
      const settings = {
        ...get().settings,
        onboardingComplete: true,
        // Importing counts as updating holdings for the current reminder period.
        updateReminder: { ...currentReminder, lastAcknowledgedOn: todayYmd() },
      }
      await db.settings.put(settings)
    })
    const transactions = await db.transactions.orderBy('date').toArray()
    const batches = await db.importBatches.orderBy('importedAt').reverse().toArray()
    const settings = (await db.settings.get('settings'))!
    set({ transactions, batches, settings })
    await get().rebuild()
  },

  deleteBatch: async (batchId) => {
    await db.transaction('rw', db.importBatches, db.transactions, async () => {
      await db.importBatches.delete(batchId)
      await db.transactions.where('batchId').equals(batchId).delete()
    })
    const transactions = await db.transactions.orderBy('date').toArray()
    const batches = await db.importBatches.orderBy('importedAt').reverse().toArray()
    set({ transactions, batches })
    await get().rebuild()
  },

  rebuild: async () => {
    set({ rebuilding: true })
    try {
      const { transactions, settings } = get()
      const snapshot = await rebuildViaWorker(transactions, settings.taxRules)
      await db.portfolio.put({ id: 'portfolio', ...snapshot })
      set({ snapshot, rebuilding: false })
    } catch (err) {
      set({ rebuilding: false })
      throw err
    }
  },

  clearAll: async () => {
    await clearAllData()
    const settings = await ensureSettings()
    set({
      settings,
      transactions: [],
      batches: [],
      snapshot: null,
      capitalLosses: [],
      priceSnapshots: [],
      simulation: emptySimulation(),
    })
  },

  downloadBackup: async () => {
    const payload = await exportBackup()
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `taxfolio-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  },

  restoreBackup: async (payload) => {
    await importBackup(payload)
    await get().hydrate()
  },

  upsertCapitalLoss: async (input) => {
    const now = new Date().toISOString()
    const remaining = Math.max(0, input.originalAmount - input.previouslyUtilised)
    const existing = input.id ? await db.capitalLosses.get(input.id) : undefined
    const record: CapitalLossRecord = {
      id: input.id ?? uid('loss'),
      originFyLabel: input.originFyLabel,
      lossType: input.lossType,
      originalAmount: input.originalAmount,
      previouslyUtilised: input.previouslyUtilised,
      remainingAmount: remaining,
      filingStatus: input.filingStatus as LossFilingStatus,
      carryForwardEligible: input.carryForwardEligible,
      expiryFyLabel: carryForwardExpiryFy(input.originFyLabel),
      notes: input.notes,
      source: 'manual',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await db.capitalLosses.put(record)
    const capitalLosses = await db.capitalLosses.toArray()
    set({ capitalLosses })
  },

  deleteCapitalLoss: async (id) => {
    await db.capitalLosses.delete(id)
    const capitalLosses = await db.capitalLosses.toArray()
    set({ capitalLosses })
  },

  upsertPriceSnapshot: async (input) => {
    const record: PriceSnapshot = {
      id: input.id ?? uid('px'),
      instrumentKey: input.instrumentKey,
      instrument: input.instrument,
      isin: input.isin,
      price: input.price,
      asOfDate: input.asOfDate,
      source: input.source,
      notes: input.notes,
      updatedAt: new Date().toISOString(),
    }
    await db.priceSnapshots.put(record)
    const priceSnapshots = await db.priceSnapshots.toArray()
    set({ priceSnapshots })
  },

  addSimulationSale: async (sale) => {
    const next: SimulationState = {
      id: 'simulation',
      sales: [...get().simulation.sales, { ...sale, id: sale.id ?? uid('sim') }],
      updatedAt: new Date().toISOString(),
    }
    await db.simulation.put(next)
    set({ simulation: next })
  },

  updateSimulationSale: async (id, patch) => {
    const next: SimulationState = {
      id: 'simulation',
      sales: get().simulation.sales.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      updatedAt: new Date().toISOString(),
    }
    await db.simulation.put(next)
    set({ simulation: next })
  },

  removeSimulationSale: async (id) => {
    const next: SimulationState = {
      id: 'simulation',
      sales: get().simulation.sales.filter((s) => s.id !== id),
      updatedAt: new Date().toISOString(),
    }
    await db.simulation.put(next)
    set({ simulation: next })
  },

  resetSimulation: async () => {
    const next = emptySimulation()
    await db.simulation.put(next)
    set({ simulation: next })
  },
}))
