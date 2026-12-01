import * as XLSX from 'xlsx'
import type { Holding, TaxRules } from './types'
import { assetKindLabel, classifyAssetKind } from './instrument'
import { upcomingLtcgByDate } from './holdingPeriod'

export interface PortfolioExportRow {
  holding: Holding
  taxfreeProfit: number
}

export function buildPortfolioWorkbook(
  rows: PortfolioExportRow[],
  opts: {
    asOf: string
    taxRules: TaxRules
  },
): XLSX.WorkBook {
  const sheetRows = rows.map(({ holding, taxfreeProfit }) => {
    const kind = classifyAssetKind({
      isin: holding.isin,
      sources: holding.lots.map((lot) => lot.source),
    })
    const next = upcomingLtcgByDate(holding.lots, opts.asOf, opts.taxRules)[0]
    return {
      Instrument: holding.instrument,
      ISIN: holding.isin ?? '',
      Type: kind === 'unknown' ? '' : assetKindLabel(kind),
      Qty: holding.quantity,
      'Avg cost': holding.avgCost,
      'Total Value': holding.totalCost,
      'LTCG eligible qty': holding.ltcgEligibleQty,
      'Next LTCG date':
        holding.ltcgEligibleQty > 0 ? '' : (next?.eligibleFrom ?? ''),
      'Next LTCG qty':
        holding.ltcgEligibleQty > 0 ? '' : (next?.quantity ?? ''),
      'Taxfree Profit': taxfreeProfit,
    }
  })

  const totals = rows.reduce(
    (acc, { holding, taxfreeProfit }) => {
      acc.qty += holding.quantity
      acc.totalCost += holding.totalCost
      acc.ltcgEligibleQty += holding.ltcgEligibleQty
      acc.taxfreeProfit += taxfreeProfit
      return acc
    },
    { qty: 0, totalCost: 0, ltcgEligibleQty: 0, taxfreeProfit: 0 },
  )

  sheetRows.push({
    Instrument: 'Total',
    ISIN: '',
    Type: '',
    Qty: totals.qty,
    'Avg cost': totals.qty > 0 ? totals.totalCost / totals.qty : 0,
    'Total Value': totals.totalCost,
    'LTCG eligible qty': totals.ltcgEligibleQty,
    'Next LTCG date': '',
    'Next LTCG qty': '',
    'Taxfree Profit': totals.taxfreeProfit,
  })

  const worksheet = XLSX.utils.json_to_sheet(sheetRows)
  worksheet['!cols'] = [
    { wch: 36 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
  ]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Portfolio')
  return workbook
}

export function downloadPortfolioExcel(
  rows: PortfolioExportRow[],
  opts: {
    asOf: string
    taxRules: TaxRules
    fileName?: string
  },
): void {
  const workbook = buildPortfolioWorkbook(rows, opts)
  const fileName = opts.fileName ?? `taxfolio-portfolio-${opts.asOf}.xlsx`
  XLSX.writeFile(workbook, fileName)
}
