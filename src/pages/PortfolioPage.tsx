import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowDown, ArrowUp, ArrowUpDown, Download, HelpCircle, Sparkles } from 'lucide-react'
import type { Holding, TaxRules } from '@/domain/types'
import { PortfolioTableTour } from '@/components/portfolio/PortfolioTableTour'
import { TaxfreeProfitBreakdown } from '@/components/portfolio/TaxfreeProfitBreakdown'
import {
  ltcgEligibleFromDate,
  upcomingLtcgByDate,
} from '@/domain/holdingPeriod'
import {
  assetKindLabel,
  classifyAssetKind,
  type AssetKind,
} from '@/domain/instrument'
import { downloadPortfolioExcel } from '@/domain/portfolioExport'
import { computeTaxPosition } from '@/domain/taxSummary'
import { explainTaxfreeProfit, type TaxfreeProfitExplanation } from '@/domain/taxfreeProfit'
import { usePortfolioStore } from '@/store/portfolioStore'
import { cn, formatINR, formatQty } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

type SortColumn =
  | 'instrument'
  | 'qty'
  | 'avgCost'
  | 'totalValue'
  | 'ltcg'
  | 'taxfree'

type SortDirection = 'asc' | 'desc'

type SortState = { column: SortColumn; direction: SortDirection }

export function PortfolioPage() {
  const snapshot = usePortfolioStore((s) => s.snapshot)
  const settings = usePortfolioStore((s) => s.settings)
  const transactions = usePortfolioStore((s) => s.transactions)
  const capitalLosses = usePortfolioStore((s) => s.capitalLosses)
  const markPortfolioTourSeen = usePortfolioStore((s) => s.markPortfolioTourSeen)
  const [q, setQ] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [tourOpen, setTourOpen] = useState(false)
  const [sort, setSort] = useState<SortState>({ column: 'instrument', direction: 'asc' })
  const asOf = new Date().toISOString().slice(0, 10)

  const harvestInsight = useMemo(() => {
    const summary = computeTaxPosition(
      snapshot?.realised ?? [],
      settings.selectedFyLabel,
      settings.taxRules,
      capitalLosses,
    )
    const ltcgEligibleQty =
      snapshot?.holdings.reduce((s, h) => s + h.ltcgEligibleQty, 0) ?? 0
    const holdingsWithLtcg =
      snapshot?.holdings.filter((h) => h.ltcgEligibleQty > 0).length ?? 0
    const rate = settings.taxRules.ltcgRatePercent / 100
    const potentialTaxSave = summary.exemptionRemaining * rate
    return {
      exemptionRemaining: summary.exemptionRemaining,
      potentialTaxSave,
      ltcgEligibleQty,
      holdingsWithLtcg,
      ratePercent: settings.taxRules.ltcgRatePercent,
      fyLabel: settings.selectedFyLabel,
    }
  }, [snapshot, settings, capitalLosses])

  const taxfreeExplanations = useMemo(() => {
    return explainTaxfreeProfit(
      snapshot?.holdings ?? [],
      transactions,
      harvestInsight.exemptionRemaining,
      asOf,
      settings.taxRules,
    )
  }, [snapshot?.holdings, transactions, harvestInsight.exemptionRemaining, asOf, settings.taxRules])

  const holdings = useMemo(() => {
    const list = snapshot?.holdings ?? []
    const filtered = !q.trim()
      ? list
      : list.filter((h) => {
          const needle = q.trim().toLowerCase()
          return (
            h.instrument.toLowerCase().includes(needle) ||
            h.isin?.toLowerCase().includes(needle)
          )
        })

    const dir = sort.direction === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      const cmp = compareHoldings(
        a,
        b,
        sort.column,
        asOf,
        settings.taxRules,
        taxfreeExplanations.get(a.instrumentKey)?.taxfreeProfit ?? 0,
        taxfreeExplanations.get(b.instrumentKey)?.taxfreeProfit ?? 0,
      )
      if (cmp !== 0) return cmp * dir
      return a.instrument.localeCompare(b.instrument)
    })
  }, [snapshot, q, sort, asOf, settings.taxRules, taxfreeExplanations])

  const totals = useMemo(() => {
    let quantity = 0
    let totalCost = 0
    let ltcgEligibleQty = 0
    let taxfreeProfit = 0
    for (const h of holdings) {
      quantity += h.quantity
      totalCost += h.totalCost
      ltcgEligibleQty += h.ltcgEligibleQty
      taxfreeProfit += taxfreeExplanations.get(h.instrumentKey)?.taxfreeProfit ?? 0
    }
    return {
      quantity,
      totalCost,
      avgCost: quantity > 0 ? totalCost / quantity : 0,
      ltcgEligibleQty,
      taxfreeProfit,
    }
  }, [holdings, taxfreeExplanations])

  useEffect(() => {
    if (!snapshot?.holdings.length) return
    if (settings.portfolioTourSeen) return
    const timer = window.setTimeout(() => setTourOpen(true), 400)
    return () => window.clearTimeout(timer)
  }, [snapshot?.holdings.length, settings.portfolioTourSeen])

  async function finishTour() {
    setTourOpen(false)
    await markPortfolioTourSeen()
  }

  if (!snapshot || snapshot.holdings.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">No holdings yet</h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          Import buy transactions to reconstruct purchase lots.
        </p>
        <Button asChild className="mt-6">
          <Link to="/import/wizard">Import transactions</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Portfolio</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Open lots reconstructed with FIFO · LTCG after{' '}
            {settings.taxRules.ltcgHoldingDays} days
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTourOpen(true)}
          >
            <HelpCircle className="h-4 w-4" />
            Explain columns
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              downloadPortfolioExcel(
                holdings.map((holding) => ({
                  holding,
                  taxfreeProfit:
                    taxfreeExplanations.get(holding.instrumentKey)?.taxfreeProfit ?? 0,
                })),
                { asOf, taxRules: settings.taxRules },
              )
            }
          >
            <Download className="h-4 w-4" />
            Download Excel
          </Button>
          <Input
            className="max-w-xs"
            placeholder="Search instrument or ISIN"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <HarvestOpportunityBanner insight={harvestInsight} />

      <Card data-tour="tour-portfolio-intro">
        <CardHeader>
          <CardTitle>{holdings.length} holdings</CardTitle>
          <CardDescription>
            Click a column header to sort · click a row to inspect purchase lots
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <SortableTh
                  column="instrument"
                  sort={sort}
                  onSort={setSort}
                  tourId="tour-col-instrument"
                >
                  Instrument
                </SortableTh>
                <SortableTh column="qty" sort={sort} onSort={setSort} tourId="tour-col-qty">
                  Qty
                </SortableTh>
                <SortableTh
                  column="avgCost"
                  sort={sort}
                  onSort={setSort}
                  tourId="tour-col-avg-cost"
                >
                  Avg cost
                </SortableTh>
                <SortableTh
                  column="totalValue"
                  sort={sort}
                  onSort={setSort}
                  tourId="tour-col-cost-basis"
                >
                  Total Value
                </SortableTh>
                <SortableTh column="ltcg" sort={sort} onSort={setSort} tourId="tour-col-ltcg">
                  LTCG eligible
                </SortableTh>
                <SortableTh
                  column="taxfree"
                  sort={sort}
                  onSort={setSort}
                  tourId="tour-col-taxfree"
                  className="whitespace-nowrap"
                >
                  Taxfree Profit
                </SortableTh>
              </tr>
            </thead>
            <tbody data-tour="tour-portfolio-rows">
              {holdings.map((h) => (
                <HoldingRows
                  key={h.instrumentKey}
                  holding={h}
                  open={openKey === h.instrumentKey}
                  asOf={asOf}
                  taxRules={settings.taxRules}
                  taxfreeProfit={taxfreeExplanations.get(h.instrumentKey)?.taxfreeProfit ?? 0}
                  taxfreeExplanation={taxfreeExplanations.get(h.instrumentKey) ?? null}
                  onToggle={() =>
                    setOpenKey((k) => (k === h.instrumentKey ? null : h.instrumentKey))
                  }
                />
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/50 font-medium">
                <td className="py-3 pr-3">Total</td>
                <td className="py-3 pr-3 tabular-nums">{formatQty(totals.quantity)}</td>
                <td className="py-3 pr-3 tabular-nums text-muted-foreground">
                  {formatINR(totals.avgCost)}
                  <span className="ml-1 text-[10px] font-normal uppercase tracking-wide">
                    avg
                  </span>
                </td>
                <td className="py-3 pr-3 tabular-nums">{formatINR(totals.totalCost)}</td>
                <td className="py-3 pr-3">
                  {totals.ltcgEligibleQty > 0 ? (
                    <Badge variant="success">{formatQty(totals.ltcgEligibleQty)} units</Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="py-3 tabular-nums">
                  {totals.taxfreeProfit > 0 ? (
                    formatINR(totals.taxfreeProfit)
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      <PortfolioTableTour
        open={tourOpen}
        onComplete={() => void finishTour()}
        onSkip={() => void finishTour()}
      />
    </div>
  )
}

function holdingAssetKind(holding: Holding): AssetKind {
  return classifyAssetKind({
    isin: holding.isin,
    sources: holding.lots.map((lot) => lot.source),
  })
}

function compareHoldings(
  a: Holding,
  b: Holding,
  column: SortColumn,
  asOf: string,
  taxRules: TaxRules,
  taxfreeA: number,
  taxfreeB: number,
): number {
  switch (column) {
    case 'instrument':
      return a.instrument.localeCompare(b.instrument)
    case 'qty':
      return a.quantity - b.quantity
    case 'avgCost':
      return a.avgCost - b.avgCost
    case 'totalValue':
      return a.totalCost - b.totalCost
    case 'ltcg': {
      if (a.ltcgEligibleQty !== b.ltcgEligibleQty) {
        return a.ltcgEligibleQty - b.ltcgEligibleQty
      }
      const nextA = upcomingLtcgByDate(a.lots, asOf, taxRules)[0]?.eligibleFrom ?? '\uffff'
      const nextB = upcomingLtcgByDate(b.lots, asOf, taxRules)[0]?.eligibleFrom ?? '\uffff'
      return nextA.localeCompare(nextB)
    }
    case 'taxfree':
      return taxfreeA - taxfreeB
  }
}

function SortableTh({
  column,
  sort,
  onSort,
  children,
  tourId,
  className,
}: {
  column: SortColumn
  sort: SortState
  onSort: (next: SortState) => void
  children: ReactNode
  tourId?: string
  className?: string
}) {
  const active = sort.column === column
  const ariaSort = active
    ? sort.direction === 'asc'
      ? 'ascending'
      : 'descending'
    : 'none'

  function toggle() {
    if (!active) {
      onSort({ column, direction: 'asc' })
      return
    }
    onSort({
      column,
      direction: sort.direction === 'asc' ? 'desc' : 'asc',
    })
  }

  return (
    <th
      className={cn('pb-2 pr-3 font-medium', className)}
      data-tour={tourId}
      aria-sort={ariaSort}
    >
      <button
        type="button"
        onClick={toggle}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {children}
        {active ? (
          sort.direction === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : (
            <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
          )
        ) : (
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-40" aria-hidden />
        )}
      </button>
    </th>
  )
}

function HarvestOpportunityBanner({
  insight,
}: {
  insight: {
    exemptionRemaining: number
    potentialTaxSave: number
    ltcgEligibleQty: number
    holdingsWithLtcg: number
    ratePercent: number
    fyLabel: string
  }
}) {
  const {
    exemptionRemaining,
    potentialTaxSave,
    ltcgEligibleQty,
    holdingsWithLtcg,
    ratePercent,
    fyLabel,
  } = insight

  if (exemptionRemaining <= 0) {
    return (
      <div className="rounded-xl border border-border bg-muted/40 px-5 py-4">
        <p className="text-sm font-medium text-foreground">
          FY {fyLabel} LTCG exemption is fully used
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Further long-term gains this year may be taxed at {ratePercent}%. Review lots below before
          you sell more.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-primary/25 bg-gradient-to-br from-primary/[0.1] via-primary/[0.04] to-card px-5 py-5 shadow-sm">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">
            Harvesting opportunity · as of today
          </p>
          <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
            You could avoid about{' '}
            <span className="text-primary">{formatINR(potentialTaxSave)}</span> in LTCG tax
          </p>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            FY {fyLabel} still has{' '}
            <strong className="text-foreground">{formatINR(exemptionRemaining)}</strong> of
            long-term gain exemption left. If you realise gains within that band (instead of after
            the exemption is used up), tax at {ratePercent}% on that amount is roughly{' '}
            <strong className="text-foreground">{formatINR(potentialTaxSave)}</strong> you may not
            need to pay.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {ltcgEligibleQty > 0 ? (
              <Badge variant="success">
                {formatQty(ltcgEligibleQty)} LTCG-eligible units across {holdingsWithLtcg} holding
                {holdingsWithLtcg === 1 ? '' : 's'}
              </Badge>
            ) : (
              <Badge variant="secondary">
                No lots are LTCG-eligible yet — keep holding until they qualify
              </Badge>
            )}
            <Badge variant="outline">Estimate · not tax advice</Badge>
          </div>
        </div>
      </div>
    </div>
  )
}

function formatShortDate(isoDate: string): string {
  return format(parseISO(isoDate), 'd MMM yyyy')
}

function InstrumentMeta({ holding }: { holding: Holding }) {
  const kind = holdingAssetKind(holding)
  if (!holding.isin && kind === 'unknown') return null
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {holding.isin && (
        <span className="text-[13px] leading-none tabular-nums text-muted-foreground">
          {holding.isin}
        </span>
      )}
      <AssetKindBadge kind={kind} />
    </div>
  )
}

function AssetKindBadge({ kind }: { kind: AssetKind }) {
  if (kind === 'unknown') return null
  return (
    <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium leading-none text-foreground/80">
      {assetKindLabel(kind)}
    </span>
  )
}

function LtcgEligibleCell({
  holding,
  asOf,
  taxRules,
}: {
  holding: Holding
  asOf: string
  taxRules: TaxRules
}) {
  if (holding.ltcgEligibleQty > 0) {
    return <Badge variant="success">{formatQty(holding.ltcgEligibleQty)} units</Badge>
  }

  const upcoming = upcomingLtcgByDate(holding.lots, asOf, taxRules)
  const next = upcoming[0]
  if (!next) {
    return <span className="text-muted-foreground">—</span>
  }

  return (
    <div className="text-xs leading-snug text-muted-foreground">
      <span className="font-medium tabular-nums text-foreground">
        {formatQty(next.quantity)}
      </span>{' '}
      by {formatShortDate(next.eligibleFrom)}
    </div>
  )
}

function HoldingRows({
  holding: h,
  open,
  asOf,
  taxRules,
  taxfreeProfit,
  taxfreeExplanation,
  onToggle,
}: {
  holding: Holding
  open: boolean
  asOf: string
  taxRules: TaxRules
  taxfreeProfit: number
  taxfreeExplanation: TaxfreeProfitExplanation | null
  onToggle: () => void
}) {
  const ltcgDays = taxRules.ltcgHoldingDays
  return (
    <Fragment>
      <tr
        className="cursor-pointer border-b border-border/70 hover:bg-muted/40"
        onClick={onToggle}
      >
        <td className="py-3.5 pr-4">
          <div className="text-[15px] font-semibold leading-snug tracking-tight text-foreground">
            {h.instrument}
          </div>
          <InstrumentMeta holding={h} />
        </td>
        <td className="py-3 pr-3 tabular-nums">{formatQty(h.quantity)}</td>
        <td className="py-3 pr-3 tabular-nums">{formatINR(h.avgCost)}</td>
        <td className="py-3 pr-3 tabular-nums">{formatINR(h.totalCost)}</td>
        <td className="py-3 pr-3">
          <LtcgEligibleCell holding={h} asOf={asOf} taxRules={taxRules} />
        </td>
        <td className="py-3 tabular-nums">
          {taxfreeProfit > 0 ? (
            formatINR(taxfreeProfit)
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6} className="bg-muted/30 px-3 py-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Purchase lots
            </p>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="pb-1 pr-2">Buy date</th>
                  <th className="pb-1 pr-2">Qty left</th>
                  <th className="pb-1 pr-2">Buy price</th>
                  <th className="pb-1 pr-2">Days held</th>
                  <th className="pb-1 pr-2">Source</th>
                  <th className="pb-1">Status</th>
                </tr>
              </thead>
              <tbody>
                {h.lots.map((lot) => {
                  const days = differenceInCalendarDays(parseISO(asOf), parseISO(lot.buyDate))
                  const eligible = days >= ltcgDays
                  const eligibleFrom = eligible
                    ? null
                    : ltcgEligibleFromDate(lot.buyDate, taxRules)
                  return (
                    <tr key={lot.id} className="border-t border-border/50">
                      <td className="py-1.5 pr-2">{lot.buyDate}</td>
                      <td className="py-1.5 pr-2 tabular-nums">{formatQty(lot.remainingQty)}</td>
                      <td className="py-1.5 pr-2 tabular-nums">{formatINR(lot.buyPrice)}</td>
                      <td className="py-1.5 pr-2 tabular-nums">{days}</td>
                      <td className="py-1.5 pr-2">{lot.source}</td>
                      <td className="py-1.5">
                        {eligible ? (
                          <Badge variant="success">LTCG eligible</Badge>
                        ) : (
                          <Badge variant="secondary">
                            STCG · LTCG from {formatShortDate(eligibleFrom!)}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {taxfreeExplanation && (
              <TaxfreeProfitBreakdown explanation={taxfreeExplanation} ltcgDays={ltcgDays} />
            )}
          </td>
        </tr>
      )}
    </Fragment>
  )
}
