import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { isDateInFy } from '@/domain/fy'
import { usePortfolioStore } from '@/store/portfolioStore'
import { formatINR, formatQty } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'

export function TransactionsPage() {
  const transactions = usePortfolioStore((s) => s.transactions)
  const batches = usePortfolioStore((s) => s.batches)
  const settings = usePortfolioStore((s) => s.settings)
  const [q, setQ] = useState('')
  const [type, setType] = useState<'ALL' | 'BUY' | 'SELL'>('ALL')
  const [fyOnly, setFyOnly] = useState(false)

  const batchName = useMemo(() => {
    const map = new Map(batches.map((b) => [b.id, b.fileName]))
    return (id: string) => map.get(id) ?? id.slice(0, 8)
  }, [batches])

  const rows = useMemo(() => {
    return [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((t) => {
        if (type !== 'ALL' && t.type !== type) return false
        if (fyOnly && !isDateInFy(t.date, settings.selectedFyLabel)) return false
        if (!q.trim()) return true
        const needle = q.trim().toLowerCase()
        return (
          t.instrument.toLowerCase().includes(needle) ||
          t.isin?.toLowerCase().includes(needle) ||
          t.source.toLowerCase().includes(needle)
        )
      })
  }, [transactions, type, fyOnly, q, settings.selectedFyLabel])

  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">No transactions</h1>
        <Button asChild className="mt-6">
          <Link to="/import/wizard">Import transactions</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Transactions</h1>
        <p className="mt-1 text-sm text-muted-foreground">Consolidated local ledger</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Input
          className="max-w-xs"
          placeholder="Search instrument, ISIN, source"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            <SelectItem value="BUY">Buy</SelectItem>
            <SelectItem value="SELL">Sell</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant={fyOnly ? 'default' : 'outline'}
          onClick={() => setFyOnly((v) => !v)}
        >
          FY {settings.selectedFyLabel} only
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{rows.length} transactions</CardTitle>
          <CardDescription>Traceable to import batches</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3 font-medium">Date</th>
                <th className="pb-2 pr-3 font-medium">Instrument</th>
                <th className="pb-2 pr-3 font-medium">Type</th>
                <th className="pb-2 pr-3 font-medium">Qty</th>
                <th className="pb-2 pr-3 font-medium">Price</th>
                <th className="pb-2 pr-3 font-medium">Source</th>
                <th className="pb-2 font-medium">Import</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b border-border/70">
                  <td className="py-2.5 pr-3 tabular-nums">{t.date}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{t.instrument}</div>
                    {t.isin && <div className="text-xs text-muted-foreground">{t.isin}</div>}
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={t.type === 'BUY' ? 'secondary' : 'warning'}>{t.type}</Badge>
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">{formatQty(t.quantity)}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{formatINR(t.price)}</td>
                  <td className="py-2.5 pr-3">{t.source}</td>
                  <td className="py-2.5 text-xs text-muted-foreground">
                    {batchName(t.batchId)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
