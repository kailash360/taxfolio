import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { LtcgHarvestingSection } from '@/components/home/LtcgHarvestingSection'
import { formatFyRange } from '@/domain/fy'
import { computeTaxPosition, topInstrumentsByGain } from '@/domain/taxSummary'
import { formatINR } from '@/lib/utils'
import { usePortfolioStore } from '@/store/portfolioStore'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
export function OverviewPage() {
  const settings = usePortfolioStore((s) => s.settings)
  const snapshot = usePortfolioStore((s) => s.snapshot)
  const batches = usePortfolioStore((s) => s.batches)
  const rebuilding = usePortfolioStore((s) => s.rebuilding)
  const transactions = usePortfolioStore((s) => s.transactions)
  const capitalLosses = usePortfolioStore((s) => s.capitalLosses)

  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">No transactions yet</h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          Import a broker CSV or Excel file to reconstruct lots and see your FY gains.
        </p>
        <Button asChild className="mt-6">
          <Link to="/import/wizard">Import transactions</Link>
        </Button>
      </div>
    )
  }

  const realised = snapshot?.realised ?? []
  const summary = computeTaxPosition(
    realised,
    settings.selectedFyLabel,
    settings.taxRules,
    capitalLosses,
  )
  const top = topInstrumentsByGain(realised, settings.selectedFyLabel)
  const holdingsCount = snapshot?.holdings.length ?? 0
  const ltcgQty = snapshot?.holdings.reduce((s, h) => s + h.ltcgEligibleQty, 0) ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Home</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            FY {settings.selectedFyLabel} · {formatFyRange(settings.selectedFyLabel)}
            {rebuilding ? ' · Rebuilding…' : ''}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/import/wizard">Add import</Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Realised LTCG"
          value={formatINR(summary.realisedLtcg)}
          hint="Gross long-term gains this FY"
        />
        <Metric
          label="Realised STCG"
          value={formatINR(summary.realisedStcg)}
          hint="Gross short-term gains this FY"
        />
        <Metric
          label="Realised LTCL"
          value={formatINR(summary.realisedLtcl)}
          hint="Long-term losses (offset LTCG only)"
        />
        <Metric
          label="Realised STCL"
          value={formatINR(summary.realisedStcl)}
          hint="Short-term losses (STCG first, then LTCG)"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Net LTCG after set-off"
          value={formatINR(summary.netLtcgAfterSetOff)}
          hint="Gross LTCG minus LTCL and leftover STCL"
        />
        <Metric
          label="Net STCG after set-off"
          value={formatINR(summary.netStcgAfterSetOff)}
          hint="Gross STCG minus STCL"
        />
        <Metric
          label="Exemption remaining"
          value={formatINR(summary.exemptionRemaining)}
          hint={`of ${formatINR(settings.taxRules.ltcgExemptionLimit)} · applies to net LTCG`}
          accent
        />
        <Metric
          label="Taxable LTCG"
          value={formatINR(summary.taxableLtcg)}
          hint="Net LTCG after set-off and §112A exemption"
        />
      </div>

      {summary.realisedLtcg > 0 &&
        summary.netLtcgAfterSetOff === 0 &&
        summary.exemptionRemaining === settings.taxRules.ltcgExemptionLimit && (
          <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            Gross LTCG is {formatINR(summary.realisedLtcg)}, but losses fully offset it — so net LTCG
            is ₹0 and the full §112A exemption ({formatINR(settings.taxRules.ltcgExemptionLimit)}) is
            still unused. See Tax Harvesting for the set-off breakdown.
          </p>
        )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Top instruments by realised gain</CardTitle>
            <CardDescription>Matched sales in the selected financial year</CardDescription>
          </CardHeader>
          <CardContent>
            {top.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No realised sales in this FY yet.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d0ddd8" />
                    <XAxis dataKey="instrument" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => formatINR(v, { compact: true })}
                    />
                    <Tooltip formatter={(v) => formatINR(Number(v))} />
                    <Bar dataKey="gain" fill="#0d6e63" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Portfolio snapshot</CardTitle>
            <CardDescription>From your local ledger</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <Row label="Holdings" value={String(holdingsCount)} />
            <Row label="Open lots" value={String(snapshot?.lots.length ?? 0)} />
            <Row label="LTCG-eligible units" value={ltcgQty.toLocaleString('en-IN')} />
            <Row label="Transactions" value={String(transactions.length)} />
            <Row label="Import batches" value={String(batches.length)} />
            <Row
              label="Last import"
              value={
                batches[0]
                  ? new Date(batches[0].importedAt).toLocaleDateString('en-IN')
                  : '—'
              }
            />
          </CardContent>
        </Card>
      </div>

      <LtcgHarvestingSection
        exemptionRemaining={summary.exemptionRemaining}
        exemptionLimit={settings.taxRules.ltcgExemptionLimit}
        showActions={false}
      />
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/portfolio">
            See eligible lots
            {ltcgQty > 0 ? ` (${ltcgQty.toLocaleString('en-IN')} units)` : ''}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/harvest">Open Harvest</Link>
        </Button>
      </div>
    </div>
  )
}

function Metric({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value: string
  hint: string
  accent?: boolean
}) {
  return (
    <Card className={accent ? 'border-primary/30 bg-primary/5' : undefined}>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  )
}
