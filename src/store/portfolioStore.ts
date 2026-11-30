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
import type {
  AppSettings,
  ImportBatch,
  PortfolioSnapshot,
  TaxRules,
  Transaction,
} from '@/domain/types'
import { DEFAULT_TAX_RULES } from '@/domain/types'
import type { RebuildError, RebuildRequest, RebuildResponse } from '@/workers/portfolio.worker'

interface PortfolioState {
  hydrated: boolean
  rebuilding: boolean
  settings: AppSettings
  transactions: Transaction[]
  batches: ImportBatch[]
  snapshot: PortfolioSnapshot | null
  hydrate: () => Promise<void>
  setSelectedFy: (label: string) => Promise<void>
  updateTaxRules: (rules: Partial<TaxRules>) => Promise<void>
  markPortfolioTourSeen: () => Promise<void>
  addImport: (batch: ImportBatch, txs: Transaction[]) => Promise<void>
  addImports: (items: Array<{ batch: ImportBatch; txs: Transaction[] }>) => Promise<void>
  deleteBatch: (batchId: string) => Promise<void>
  rebuild: () => Promise<void>
  clearAll: () => Promise<void>
  downloadBackup: () => Promise<void>
  restoreBackup: (payload: BackupPayload) => Promise<void>
}

const emptySettings: AppSettings = {
  id: 'settings',
  selectedFyLabel: getCurrentFyLabel(),
  taxRules: { ...DEFAULT_TAX_RULES },
  onboardingComplete: false,
}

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

  hydrate: async () => {
    const settings = await ensureSettings()
    const transactions = await db.transactions.orderBy('date').toArray()
    const batches = await db.importBatches.orderBy('importedAt').reverse().toArray()
    const portfolio = await db.portfolio.get('portfolio')
    set({
      hydrated: true,
      settings,
      transactions,
      batches,
      snapshot: portfolio ?? null,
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
      const settings = {
        ...get().settings,
        onboardingComplete: true,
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
}))
