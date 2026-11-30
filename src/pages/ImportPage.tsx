import { Link } from 'react-router-dom'
import { Trash2, Upload } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ImportGuide } from '@/components/import/ImportGuide'
import { useConfirmDialog } from '@/hooks/useConfirmDialog'
import { usePortfolioStore } from '@/store/portfolioStore'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export function ImportPage() {
  const batches = usePortfolioStore((s) => s.batches)
  const deleteBatch = usePortfolioStore((s) => s.deleteBatch)
  const { confirm, setBusy, dialogProps } = useConfirmDialog()

  async function onDelete(batchId: string, fileName: string) {
    const ok = await confirm({
      title: 'Delete this import?',
      description: `“${fileName}” and all transactions from this file will be removed. Your portfolio will be rebuilt from the remaining imports.`,
      confirmLabel: 'Delete import',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await deleteBatch(batchId)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Import</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload your broker trade history (CSV or Excel). Everything stays on your device.
          </p>
        </div>
        <Button asChild>
          <Link to="/import/wizard">
            <Upload className="h-4 w-4" />
            New import
          </Link>
        </Button>
      </div>

      <ImportGuide />

      <Card>
        <CardHeader>
          <CardTitle>Import history</CardTitle>
          <CardDescription>
            Deleting a batch removes its transactions and rebuilds your portfolio.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center">
              <p className="text-sm text-muted-foreground">No imports yet.</p>
              <Button asChild variant="outline" className="mt-4">
                <Link to="/import/wizard">Upload your first file</Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {batches.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-medium">{b.fileName}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="secondary">{b.source}</Badge>
                      {b.accountNickname && <span>{b.accountNickname}</span>}
                      <span>{b.rowCount} rows</span>
                      <span>{new Date(b.importedAt).toLocaleString('en-IN')}</span>
                      {b.skippedDuplicates > 0 && (
                        <span>{b.skippedDuplicates} duplicates skipped</span>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => void onDelete(b.id, b.fileName)}>
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog {...dialogProps} />
    </div>
  )
}
