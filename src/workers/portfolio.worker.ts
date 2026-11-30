import { reconstructPortfolio } from '@/domain/fifo'
import type { PortfolioSnapshot, TaxRules, Transaction } from '@/domain/types'

export interface RebuildRequest {
  type: 'rebuild'
  transactions: Transaction[]
  taxRules: TaxRules
  asOfDate: string
}

export interface RebuildResponse {
  type: 'result'
  snapshot: PortfolioSnapshot
}

export interface RebuildError {
  type: 'error'
  message: string
}

self.onmessage = (event: MessageEvent<RebuildRequest>) => {
  try {
    const { transactions, taxRules, asOfDate } = event.data
    const snapshot = reconstructPortfolio(transactions, taxRules, asOfDate)
    const response: RebuildResponse = { type: 'result', snapshot }
    self.postMessage(response)
  } catch (err) {
    const response: RebuildError = {
      type: 'error',
      message: err instanceof Error ? err.message : 'Rebuild failed',
    }
    self.postMessage(response)
  }
}
