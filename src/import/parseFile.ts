import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { matrixToSheet } from './detectHeader'
import type { RawRow } from './validate'

export interface ParsedSheet {
  name: string
  headers: string[]
  rows: RawRow[]
  headerRowIndex?: number
}

export interface ParsedWorkbook {
  fileName: string
  sheets: ParsedSheet[]
}

function parseExcelBuffer(buffer: ArrayBuffer, fileName: string): ParsedWorkbook {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheets: ParsedSheet[] = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name]
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false,
    })
    const parsed = matrixToSheet(matrix, name)
    return {
      name: parsed.name,
      headers: parsed.headers,
      rows: parsed.rows,
      headerRowIndex: parsed.headerRowIndex,
    }
  })
  return { fileName, sheets }
}

function isExcelFile(file: File, ext: string | undefined): boolean {
  return (
    ext === 'xlsx' ||
    ext === 'xls' ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.type === 'application/vnd.ms-excel'
  )
}

function isCsvFile(file: File, ext: string | undefined): boolean {
  return ext === 'csv' || file.type === 'text/csv'
}

export async function parseUpload(file: File): Promise<ParsedWorkbook> {
  const ext = file.name.split('.').pop()?.toLowerCase()

  if (isCsvFile(file, ext)) {
    const text = await file.text()
    const result = Papa.parse<RawRow>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    })
    const headers = result.meta.fields?.filter(Boolean) ?? []
    return {
      fileName: file.name,
      sheets: [{ name: 'CSV', headers, rows: result.data, headerRowIndex: 0 }],
    }
  }

  if (isExcelFile(file, ext)) {
    const buffer = await file.arrayBuffer()
    return parseExcelBuffer(buffer, file.name)
  }

  throw new Error('Unsupported file type. Upload CSV or Excel (.xlsx).')
}
