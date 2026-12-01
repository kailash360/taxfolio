import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { HelpCircle, Sparkles } from 'lucide-react'
import type { Holding, TaxRules } from '@/domain/types'
import { PortfolioTableTour } from '@/components/portfolio/PortfolioTableTour'
import { TaxfreeProfitBreakdown } from '@/components/portfolio/TaxfreeProfitBreakdown'
import {
  ltcgEligibleFromDate,
  upcomingLtcgByDate,
} from '@/domain/holdingPeriod'
import { computeTaxPosition } from '@/domain/taxSummary'
import { explainTaxfreeProfit, type TaxfreeProfitExplanation } from '@/domain/taxfreeProfit'
import { usePortfolioStore } from '@/store/portfolioStore'
import { formatINR, formatQty } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

export function PortfolioPage() {
  const snapshot = usePortfolioStore((s) => s.snapshot)
  const settings = usePortfolioStore((s) => s.settings)
  const transactions = usePortfolioStore((s) => s.transactions)
  const capitalLosses = usePortfolioStore((s) => s.capitalLosses)
  const markPortfolioTourSeen = usePortfolioStore((s) => s.markPortfolioTourSeen)
  const [q, setQ] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [tourOpen, setTourOpen] = useState(false)
  const asOf = new Date().toISOString().slice(0, 10)

  const holdings = useMemo(() => {
    const list = snapshot?.holdings ?? []
    if (!q.trim()) return list
    const needle = q.trim().toLowerCase()
    return list.filter(
      (h) =>
        h.instrument.toLowerCase().includes(needle) ||
        h.isin?.toLowerCase().includes(needle),
    )
  }, [snapshot, q])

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
          <CardDescription>Click a row to inspect purchase lots</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3 font-medium" data-tour="tour-col-instrument">
                  Instrument
                </th>
                <th className="pb-2 pr-3 font-medium" data-tour="tour-col-qty">
                  Qty
                </th>
                <th className="pb-2 pr-3 font-medium" data-tour="tour-col-avg-cost">
                  Avg cost
                </th>
                <th className="pb-2 pr-3 font-medium" data-tour="tour-col-cost-basis">
                  Total Value
                </th>
                <th className="pb-2 pr-3 font-medium" data-tour="tour-col-ltcg">
                  LTCG eligible
                </th>
                <th className="pb-2 font-medium whitespace-nowrap" data-tour="tour-col-taxfree">
                  Taxfree Profit
                </th>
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
        <td className="py-3 pr-3">
          <div className="font-medium">{h.instrument}</div>
          {h.isin && <div className="text-xs text-muted-foreground">{h.isin}</div>}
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
