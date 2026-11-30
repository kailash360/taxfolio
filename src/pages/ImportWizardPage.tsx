import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Upload, X } from 'lucide-react'
import type { BrokerSource, ColumnMapping, StandardField } from '@/domain/types'
import { mappingIsComplete, suggestColumnMapping } from '@/import/mapSuggest'
import {
  parseUpload,
  type ParsedSheet,
  type ParsedWorkbook,
} from '@/import/parseFile'
import { validateRows, type ValidatedRow } from '@/import/validate'
import { uid } from '@/lib/utils'
import { usePortfolioStore } from '@/store/portfolioStore'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { ImportGuide } from '@/components/import/ImportGuide'

const SOURCES: BrokerSource[] = [
  'Zerodha',
  'Groww',
  'Upstox',
  'Angel One',
  'Other',
  'Mutual fund statement',
  'Generic CSV/Excel',
]

const FIELDS: Array<{ key: StandardField; label: string; required?: boolean; hint?: string }> = [
  { key: 'date', label: 'Date', required: true },
  { key: 'instrument', label: 'Instrument', required: true },
  { key: 'type', label: 'Transaction type', required: true },
  { key: 'quantity', label: 'Quantity', required: true },
  {
    key: 'price',
    label: 'Price / share',
    hint: 'Optional if Total value is mapped',
  },
  {
    key: 'amount',
    label: 'Total value',
    hint: 'Groww “Value” — price = value ÷ qty',
  },
  { key: 'isin', label: 'ISIN' },
  { key: 'fees', label: 'Fees' },
  { key: 'broker', label: 'Broker' },
  { key: 'accountNickname', label: 'Account nickname' },
  { key: 'transactionId', label: 'Transaction ID' },
  { key: 'notes', label: 'Notes' },
]

const STEPS = ['Upload', 'Source', 'Mapping', 'Preview', 'Import'] as const

interface FileEntry {
  id: string
  workbook: ParsedWorkbook
  sheetName: string
}

interface FileValidated {
  entryId: string
  fileName: string
  rows: ValidatedRow[]
}

function headerKey(headers: string[]) {
  return [...headers].map((h) => h.trim().toLowerCase()).sort().join('|')
}

function pickDefaultSheet(workbook: ParsedWorkbook): string {
  const ranked = [...workbook.sheets].sort((a, b) => {
    const score = (s: ParsedSheet) => s.headers.length * 10 + s.rows.length
    return score(b) - score(a)
  })
  return ranked[0]?.name ?? workbook.sheets[0]?.name ?? ''
}

function getSheet(entry: FileEntry): ParsedSheet | null {
  return (
    entry.workbook.sheets.find((s) => s.name === entry.sheetName) ??
    entry.workbook.sheets[0] ??
    null
  )
}

export function ImportWizardPage() {
  const navigate = useNavigate()
  const transactions = usePortfolioStore((s) => s.transactions)
  const addImports = usePortfolioStore((s) => s.addImports)

  const [step, setStep] = useState(0)
  const [files, setFiles] = useState<FileEntry[]>([])
  const [source, setSource] = useState<BrokerSource>('Generic CSV/Excel')
  const [nickname, setNickname] = useState('')
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [excludeInvalid, setExcludeInvalid] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<{
    imported: number
    duplicates: number
    invalid: number
    unsupported: number
    fileCount: number
  } | null>(null)

  const primarySheet = useMemo(() => {
    if (files.length === 0) return null
    return getSheet(files[0])
  }, [files])

  const headerMismatch = useMemo(() => {
    if (files.length < 2) return false
    const first = getSheet(files[0])
    if (!first) return false
    const key = headerKey(first.headers)
    return files.some((f) => {
      const sheet = getSheet(f)
      return !sheet || headerKey(sheet.headers) !== key
    })
  }, [files])

  const existingKeys = useMemo(
    () => new Set(transactions.map((t) => t.duplicateKey)),
    [transactions],
  )

  const perFileValidated: FileValidated[] = useMemo(() => {
    if (!mappingIsComplete(mapping) || files.length === 0) return []
    const keys = new Set(existingKeys)
    const out: FileValidated[] = []
    for (const entry of files) {
      const sheet = getSheet(entry)
      if (!sheet) {
        out.push({ entryId: entry.id, fileName: entry.workbook.fileName, rows: [] })
        continue
      }
      const rows = validateRows(sheet.rows, mapping, {
        source,
        accountNickname: nickname || undefined,
        existingKeys: keys,
      })
      for (const row of rows) {
        if (row.status === 'valid' && row.transaction) {
          keys.add(row.transaction.duplicateKey)
        }
      }
      out.push({ entryId: entry.id, fileName: entry.workbook.fileName, rows })
    }
    return out
  }, [files, mapping, source, nickname, existingKeys])

  const validated = useMemo(
    () => perFileValidated.flatMap((f) => f.rows),
    [perFileValidated],
  )

  const counts = useMemo(() => {
    const valid = validated.filter((r) => r.status === 'valid').length
    const invalid = validated.filter((r) => r.status === 'invalid').length
    const duplicate = validated.filter((r) => r.status === 'duplicate').length
    const unsupported = validated.filter((r) => r.status === 'unsupported').length
    const dates = validated
      .filter((r) => r.transaction)
      .map((r) => r.transaction!.date)
      .sort()
    const instruments = new Set(
      validated.filter((r) => r.transaction).map((r) => r.transaction!.instrument),
    )
    return {
      valid,
      invalid,
      duplicate,
      unsupported,
      dateRange: dates.length > 0 ? `${dates[0]} → ${dates[dates.length - 1]}` : '—',
      instruments: instruments.size,
    }
  }, [validated])

  async function onFiles(list: FileList | File[] | null) {
    const incoming = list ? Array.from(list) : []
    if (incoming.length === 0) return
    setError(null)
    setBusy(true)
    try {
      const parsed: FileEntry[] = []
      const failures: string[] = []
      for (const file of incoming) {
        try {
          const workbook = await parseUpload(file)
          parsed.push({
            id: uid('file'),
            workbook,
            sheetName: pickDefaultSheet(workbook),
          })
        } catch (err) {
          failures.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Failed to parse'}`,
          )
        }
      }
      if (parsed.length > 0) {
        setFiles((prev) => {
          const next = [...prev, ...parsed]
          const firstSheet = getSheet(next[0])
          if (firstSheet) setMapping(suggestColumnMapping(firstSheet.headers))
          return next
        })
      }
      if (failures.length > 0) {
        setError(
          failures.length === incoming.length
            ? failures.join('\n')
            : `Added ${parsed.length} file(s). Skipped: ${failures.join('; ')}`,
        )
      }
    } finally {
      setBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function removeFile(id: string) {
    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== id)
      const firstSheet = next[0] ? getSheet(next[0]) : null
      if (firstSheet) setMapping(suggestColumnMapping(firstSheet.headers))
      else setMapping({})
      return next
    })
  }

  function canNext(): boolean {
    if (step === 0) return files.length > 0
    if (step === 1) return Boolean(source) && files.length > 0
    if (step === 2) return mappingIsComplete(mapping)
    if (step === 3) return counts.valid > 0
    return false
  }

  async function commitImport() {
    if (files.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const items = perFileValidated
        .map((fileResult) => {
          const batchId = uid('batch')
          const toImport = fileResult.rows.filter((r) => r.status === 'valid' && r.transaction)
          const txs = toImport.map((r) => ({
            ...r.transaction!,
            id: uid('txn'),
            batchId,
          }))
          const invalid = fileResult.rows.filter((r) => r.status === 'invalid').length
          const unsupported = fileResult.rows.filter((r) => r.status === 'unsupported').length
          const duplicates = fileResult.rows.filter((r) => r.status === 'duplicate').length
          return {
            batch: {
              id: batchId,
              fileName: fileResult.fileName,
              source,
              accountNickname: nickname || undefined,
              importedAt: new Date().toISOString(),
              rowCount: txs.length,
              skippedDuplicates: duplicates,
              skippedInvalid: invalid + unsupported,
              warnings: [],
            },
            txs,
          }
        })
        .filter((i) => i.txs.length > 0)

      if (items.length === 0) {
        throw new Error('No valid transactions to import from the selected files')
      }

      await addImports(items)

      setResult({
        imported: counts.valid,
        duplicates: counts.duplicate,
        invalid: counts.invalid,
        unsupported: counts.unsupported,
        fileCount: files.length,
      })
      setStep(4)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Import wizard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload one or many year-chunk files → source → map columns → preview → import
        </p>
      </div>

      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              i === step
                ? 'bg-primary text-primary-foreground'
                : i < step
                  ? 'bg-primary/15 text-primary'
                  : 'bg-muted text-muted-foreground'
            }`}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {step === 0 && (
        <div className="space-y-4">
          <ImportGuide />
          <Card>
            <CardHeader>
              <CardTitle>Upload your trade history</CardTitle>
              <CardDescription>
                Select multiple CSVs/Excels at once if your broker only allows ~365 days per
                download
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="sr-only"
                onChange={(e) => void onFiles(e.target.files)}
              />
              <div
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setDragging(true)
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setDragging(true)
                }}
                onDragLeave={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setDragging(false)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setDragging(false)
                  void onFiles(e.dataTransfer.files)
                }}
                className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition ${
                  dragging
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-muted/40 hover:border-primary/40 hover:bg-primary/5'
                }`}
              >
                <Upload className="mb-3 h-8 w-8 text-primary" />
                <p className="font-medium">
                  {busy ? 'Reading files…' : 'Drop multiple files here, or browse'}
                </p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  Hold Cmd (Mac) or Ctrl (Windows) to select several CSVs/Excels in the file picker.
                  You can also add more files after the first selection.
                </p>
                <Button
                  type="button"
                  className="mt-4"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation()
                    fileInputRef.current?.click()
                  }}
                >
                  Choose files
                </Button>
              </div>
              {files.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      {files.length} file{files.length === 1 ? '' : 's'} ready
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Add more files
                    </Button>
                  </div>
                  <ul className="space-y-2 text-sm">
                    {files.map((f) => (
                      <li
                        key={f.id}
                        className="flex items-center justify-between rounded-md border border-border px-3 py-2"
                      >
                        <span>
                          <strong>{f.workbook.fileName}</strong>
                          <span className="text-muted-foreground">
                            {' '}
                            · {getSheet(f)?.rows.length ?? 0} rows
                            {getSheet(f)?.headers.length
                              ? ` · ${getSheet(f)!.headers.length} columns`
                              : ''}
                          </span>
                        </span>
                        <Button variant="ghost" size="sm" onClick={() => removeFile(f.id)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {step === 1 && files.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Source</CardTitle>
            <CardDescription>
              Same broker label applies to all {files.length} file{files.length === 1 ? '' : 's'} in
              this import
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {files.map((entry) =>
              entry.workbook.sheets.length > 1 ? (
                <div key={entry.id} className="space-y-2">
                  <Label>Worksheet for {entry.workbook.fileName}</Label>
                  <Select
                    value={entry.sheetName}
                    onValueChange={(v) => {
                      setFiles((prev) =>
                        prev.map((f) => (f.id === entry.id ? { ...f, sheetName: v } : f)),
                      )
                      if (entry.id === files[0]?.id) {
                        const sheet = entry.workbook.sheets.find((s) => s.name === v)
                        if (sheet) setMapping(suggestColumnMapping(sheet.headers))
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {entry.workbook.sheets.map((s) => (
                        <SelectItem key={s.name} value={s.name}>
                          {s.name} ({s.rows.length} rows)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null,
            )}
            <div className="space-y-2">
              <Label>Broker / source</Label>
              <Select value={source} onValueChange={(v) => setSource(v as BrokerSource)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Account nickname (optional)</Label>
              <Input
                placeholder="e.g. Main account"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>
            <ul className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              {files.map((f) => (
                <li key={f.id}>
                  {f.workbook.fileName} · {getSheet(f)?.rows.length ?? 0} rows
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {step === 2 && primarySheet && (
        <Card>
          <CardHeader>
            <CardTitle>Column mapping</CardTitle>
            <CardDescription>
              Map once — the same columns are applied to every uploaded file. Best when all
              year-chunks come from the same broker export format.
              {primarySheet.headerRowIndex != null && primarySheet.headerRowIndex > 0
                ? ` Detected header on Excel row ${primarySheet.headerRowIndex + 1}.`
                : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {primarySheet.headers.length === 0 && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                No column headers were detected in this sheet. Try another worksheet on the Source
                step, or export/save the file as CSV and upload again.
              </div>
            )}
            {headerMismatch && (
              <div className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
                Some files have different column headers. Mapping uses the first file; mismatched
                files may show more invalid rows in preview.
              </div>
            )}
            {primarySheet.headers.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Columns found: {primarySheet.headers.join(', ')}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Map either <strong>Price / share</strong> or <strong>Total value</strong> (or both).
              Groww order history uses Value — we convert it to price per share automatically.
            </p>
            {FIELDS.map((field) => (
              <div key={field.key} className="grid grid-cols-[1fr_1.2fr] items-center gap-3">
                <div>
                  <Label>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </Label>
                  {field.hint && (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{field.hint}</p>
                  )}
                </div>
                <Select
                  value={mapping[field.key] ?? '__none__'}
                  onValueChange={(v) =>
                    setMapping((m) => ({
                      ...m,
                      [field.key]: v === '__none__' ? undefined : v,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select column" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Not mapped —</SelectItem>
                    {primarySheet.headers.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
            <CardDescription>
              Combined validation across {files.length} file{files.length === 1 ? '' : 's'}. Overlaps
              between year files are treated as duplicates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="success">{counts.valid} valid</Badge>
              <Badge variant="warning">{counts.invalid} invalid</Badge>
              <Badge variant="secondary">{counts.duplicate} duplicates</Badge>
              <Badge variant="outline">{counts.unsupported} unsupported</Badge>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Date range: </span>
                {counts.dateRange}
              </p>
              <p>
                <span className="text-muted-foreground">Instruments: </span>
                {counts.instruments}
              </p>
            </div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {perFileValidated.map((f) => (
                <li key={f.entryId}>
                  {f.fileName}: {f.rows.filter((r) => r.status === 'valid').length} valid
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={excludeInvalid}
                onCheckedChange={(v) => setExcludeInvalid(Boolean(v))}
              />
              Exclude invalid and unsupported rows (recommended)
            </label>
            {validated.filter((r) => r.status !== 'valid').length > 0 && (
              <div className="max-h-48 overflow-auto rounded-md border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/60">
                    <tr>
                      <th className="px-3 py-2">File</th>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perFileValidated.flatMap((f) =>
                      f.rows
                        .filter((r) => r.status !== 'valid')
                        .slice(0, 20)
                        .map((r) => (
                          <tr key={`${f.entryId}-${r.rowIndex}`} className="border-t border-border">
                            <td className="px-3 py-2">{f.fileName}</td>
                            <td className="px-3 py-2">{r.rowIndex + 2}</td>
                            <td className="px-3 py-2">{r.status}</td>
                            <td className="px-3 py-2">{r.errors.join('; ')}</td>
                          </tr>
                        )),
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {step === 4 && result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-success" />
              Import complete
            </CardTitle>
            <CardDescription>Your portfolio has been rebuilt locally</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              <strong>{result.imported}</strong> transactions imported from{' '}
              <strong>{result.fileCount}</strong> file{result.fileCount === 1 ? '' : 's'}
            </p>
            <p>{result.duplicates} duplicate rows skipped</p>
            <p>{result.invalid + result.unsupported} invalid / unsupported rows skipped</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button onClick={() => navigate('/')}>Go to Home</Button>
              <Button
                variant="outline"
                onClick={() => {
                  setFiles([])
                  setMapping({})
                  setResult(null)
                  setStep(0)
                }}
              >
                Import more years
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step < 4 && (
        <div className="flex justify-between">
          <Button
            variant="outline"
            disabled={step === 0 || busy}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
          {step < 3 ? (
            <Button disabled={!canNext()} onClick={() => setStep((s) => s + 1)}>
              Continue
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button disabled={!canNext() || busy} onClick={() => void commitImport()}>
              {busy ? 'Importing…' : 'Import transactions'}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
