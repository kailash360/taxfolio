import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Plus, RotateCcw, Scissors, Trash2 } from 'lucide-react'
import { findHarvestingOpportunities } from '@/domain/opportunities'
import { previewFifoLots, runSimulation } from '@/domain/simulation'
import { computeTaxPosition } from '@/domain/taxSummary'
import { listRecentFyLabels } from '@/domain/fy'
import { latestMarkByKey } from '@/domain/taxfreeProfit'
import type { HarvestingOpportunity } from '@/domain/opportunities'
import type { CapitalLossRecord, LossFilingStatus, SimulationSale } from '@/domain/types'
import { formatINR, formatQty } from '@/lib/utils'
import { usePortfolioStore } from '@/store/portfolioStore'
import { Badge } from '@/components/ui/badge'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

/** Flip to true when the harvesting simulator ships. */
const SIMULATOR_ENABLED = false

export function HarvestPage() {
  const settings = usePortfolioStore((s) => s.settings)
  const snapshot = usePortfolioStore((s) => s.snapshot)
  const transactions = usePortfolioStore((s) => s.transactions)
  const capitalLosses = usePortfolioStore((s) => s.capitalLosses)
  const priceSnapshots = usePortfolioStore((s) => s.priceSnapshots)
  const simulation = usePortfolioStore((s) => s.simulation)
  const addSimulationSale = usePortfolioStore((s) => s.addSimulationSale)
  const updateSimulationSale = usePortfolioStore((s) => s.updateSimulationSale)
  const removeSimulationSale = usePortfolioStore((s) => s.removeSimulationSale)
  const resetSimulation = usePortfolioStore((s) => s.resetSimulation)
  const upsertCapitalLoss = usePortfolioStore((s) => s.upsertCapitalLoss)
  const deleteCapitalLoss = usePortfolioStore((s) => s.deleteCapitalLoss)
  const upsertPriceSnapshot = usePortfolioStore((s) => s.upsertPriceSnapshot)

  const [tab, setTab] = useState('overview')
  const [oppFilter, setOppFilter] = useState<'ALL' | 'STCL' | 'LTCL' | 'MIXED'>('ALL')
  const [oppQuery, setOppQuery] = useState('')

  const asOf = new Date().toISOString().slice(0, 10)
  const fy = settings.selectedFyLabel
  const rules = settings.taxRules

  const position = useMemo(
    () => computeTaxPosition(snapshot?.realised ?? [], fy, rules, capitalLosses),
    [snapshot, fy, rules, capitalLosses],
  )

  const opportunities = useMemo(() => {
    if (!snapshot?.holdings.length) return []
    return findHarvestingOpportunities({
      holdings: snapshot.holdings,
      transactions,
      position,
      rules,
      snapshots: priceSnapshots,
      asOfDate: asOf,
    })
  }, [snapshot, transactions, position, rules, priceSnapshots, asOf])

  const filteredOpps = opportunities.filter((o) => {
    if (oppFilter !== 'ALL' && o.lossType !== oppFilter) return false
    if (!oppQuery.trim()) return true
    const q = oppQuery.trim().toLowerCase()
    return (
      o.instrument.toLowerCase().includes(q) ||
      o.isin?.toLowerCase().includes(q) ||
      o.instrumentKey.toLowerCase().includes(q)
    )
  })

  const harvestableLosses = opportunities.reduce((s, o) => s + o.potentialRealisedLoss, 0)

  const simOutcome = useMemo(() => {
    if (!SIMULATOR_ENABLED) return null
    return runSimulation({
      transactions,
      sales: simulation.sales,
      fyLabel: fy,
      rules,
      carryForward: capitalLosses,
      asOfDate: asOf,
    })
  }, [transactions, simulation.sales, fy, rules, capitalLosses, asOf])

  async function addOppToSim(opp: HarvestingOpportunity) {
    if (!SIMULATOR_ENABLED) return
    await addSimulationSale({
      instrumentKey: opp.instrumentKey,
      instrument: opp.instrument,
      isin: opp.isin,
      quantity: opp.harvestableQuantity,
      price: opp.currentPrice,
      priceDate: opp.priceDate,
      priceSource: opp.priceSource,
    })
    setTab('simulator')
  }

  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">Tax Harvesting</h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          Import transactions first to review capital gains, loss opportunities and carry-forward
          losses.
        </p>
        <Button asChild className="mt-6">
          <Link to="/import/wizard">Import transactions</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Tax Harvesting</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          FY {fy} · Loss opportunities and carry-forward — estimates only, not tax advice
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Realised LTCG"
          value={formatINR(position.realisedLtcg)}
          hint="Gross long-term gains this FY (before set-off)"
        />
        <Metric
          label="Realised STCG"
          value={formatINR(position.realisedStcg)}
          hint="Gross short-term gains this FY (before set-off)"
        />
        <Metric
          label="Remaining LTCG exemption"
          value={formatINR(position.exemptionRemaining)}
          hint="After set-off and §112A"
          accent
        />
        <Metric
          label="Harvestable losses"
          value={formatINR(harvestableLosses)}
          hint="Unrealised losses on open holdings"
        />
      </div>

      <Disclaimer />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="opportunities">Opportunities</TabsTrigger>
          {SIMULATOR_ENABLED && <TabsTrigger value="simulator">Simulator</TabsTrigger>}
          <TabsTrigger value="carry">Carry-forward</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <OverviewPanel
            position={position}
            opportunityCount={opportunities.length}
            carryCount={capitalLosses.filter((c) => c.remainingAmount > 0).length}
            onOpenOpps={() => setTab('opportunities')}
            onOpenSim={SIMULATOR_ENABLED ? () => setTab('simulator') : undefined}
            simulatorEnabled={SIMULATOR_ENABLED}
          />
        </TabsContent>

        <TabsContent value="opportunities" className="space-y-4">
          <OpportunitiesExplainer />

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>Search</Label>
              <Input
                className="w-56"
                placeholder="Instrument or ISIN"
                value={oppQuery}
                onChange={(e) => setOppQuery(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Loss type</Label>
              <Select value={oppFilter} onValueChange={(v) => setOppFilter(v as typeof oppFilter)}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All</SelectItem>
                  <SelectItem value="STCL">STCL</SelectItem>
                  <SelectItem value="LTCL">LTCL</SelectItem>
                  <SelectItem value="MIXED">Mixed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredOpps.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No unrealised-loss opportunities with a usable mark price. Add a manual price on a
                holding, or wait until ledger trades imply a mark below cost.
              </CardContent>
            </Card>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Security</th>
                    <th className="px-3 py-2">Qty</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Unrealised P&amp;L</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Est. tax impact</th>
                    <th className="px-3 py-2">Why</th>
                    {SIMULATOR_ENABLED && <th className="px-3 py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {filteredOpps.map((o) => (
                    <tr key={o.instrumentKey} className="border-t border-border align-top">
                      <td className="px-3 py-3">
                        <div className="font-medium">{o.instrument}</div>
                        <div className="text-xs text-muted-foreground">{o.isin ?? o.instrumentKey}</div>
                      </td>
                      <td className="px-3 py-3 tabular-nums">{formatQty(o.quantityHeld)}</td>
                      <td className="px-3 py-3">
                        <div className="tabular-nums">{formatINR(o.currentPrice)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {o.priceDate} · {o.priceSource === 'ledger-latest' ? 'ledger mark' : o.priceSource}
                          {o.priceSource === 'ledger-latest' ? ' (not live)' : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-destructive">
                        {formatINR(o.unrealisedPnL)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="secondary">{o.lossType}</Badge>
                      </td>
                      <td className="px-3 py-3 tabular-nums">{formatINR(o.estimatedTaxImpact)}</td>
                      <td className="max-w-xs px-3 py-3 text-xs text-muted-foreground">
                        {o.explanation}
                      </td>
                      {SIMULATOR_ENABLED && (
                        <td className="px-3 py-3">
                          <Button size="sm" variant="outline" onClick={() => void addOppToSim(o)}>
                            <Plus className="h-3.5 w-3.5" />
                            Simulate
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <ManualPriceForm
            holdings={snapshot?.holdings ?? []}
            onSave={(row) => void upsertPriceSnapshot(row)}
          />
        </TabsContent>

        {SIMULATOR_ENABLED && simOutcome && (
          <TabsContent value="simulator" className="space-y-4">
            <SimulatorPanel
              holdings={snapshot?.holdings ?? []}
              transactions={transactions}
              sales={simulation.sales}
              outcome={simOutcome}
              asOf={asOf}
              rules={rules}
              onAdd={(sale) => void addSimulationSale(sale)}
              onUpdate={(id, patch) => void updateSimulationSale(id, patch)}
              onRemove={(id) => void removeSimulationSale(id)}
              onReset={() => void resetSimulation()}
            />
          </TabsContent>
        )}

        <TabsContent value="carry" className="space-y-4">
          <CarryForwardPanel
            records={capitalLosses}
            onSave={(r) => void upsertCapitalLoss(r)}
            onDelete={(id) => void deleteCapitalLoss(id)}
          />
        </TabsContent>
      </Tabs>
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
  hint?: string
  accent?: boolean
}) {
  return (
    <Card className={accent ? 'border-primary/30 bg-primary/5' : undefined}>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint ? (
        <CardContent>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </CardContent>
      ) : null}
    </Card>
  )
}

function Disclaimer() {
  return (
    <div className="flex gap-3 rounded-lg border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-muted-foreground">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
      <div>
        Estimates only — not tax advice. Prices may be stale or user-provided. TaxFolio does not
        execute trades. A harvesting opportunity is not a recommendation to sell. Carry-forward
        losses require eligibility and timely filing under applicable law.
      </div>
    </div>
  )
}

function OpportunitiesExplainer() {
  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/[0.06] to-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 font-display text-xl">
          <Scissors className="h-5 w-5 text-primary" />
          What are harvesting opportunities?
        </CardTitle>
        <CardDescription className="max-w-3xl text-sm leading-relaxed text-foreground/85">
          These are holdings that currently show an <strong className="font-medium text-foreground">unrealised
          loss</strong> (mark price below FIFO cost). If you sold them, that loss could become an
          STCL or LTCL and may offset eligible capital gains this year — reducing tax you might
          otherwise pay.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <ul className="grid gap-2 sm:grid-cols-2">
          <li className="rounded-lg border border-border/80 bg-card/80 px-3 py-2.5">
            <span className="font-medium text-foreground">STCL</span> — short-term loss. Can offset
            STCG first, then eligible LTCG.
          </li>
          <li className="rounded-lg border border-border/80 bg-card/80 px-3 py-2.5">
            <span className="font-medium text-foreground">LTCL</span> — long-term loss. Can offset
            eligible LTCG only (not STCG).
          </li>
          <li className="rounded-lg border border-border/80 bg-card/80 px-3 py-2.5">
            <span className="font-medium text-foreground">Est. tax impact</span> — rough tax that
            could be avoided if the loss is usable against your current gains — not “largest loss
            wins.”
          </li>
          <li className="rounded-lg border border-border/80 bg-card/80 px-3 py-2.5">
            <span className="font-medium text-foreground">Price source</span> — ledger mark or a
            price you entered, with its date. Never treated as a live market quote.
          </li>
        </ul>
        <p className="text-xs">
          This list helps you spot candidates. It does not tell you to sell — investment and tax
          decisions remain yours.
        </p>
      </CardContent>
    </Card>
  )
}

function OverviewPanel({
  position,
  opportunityCount,
  carryCount,
  onOpenOpps,
  onOpenSim,
  simulatorEnabled,
}: {
  position: ReturnType<typeof computeTaxPosition>
  opportunityCount: number
  carryCount: number
  onOpenOpps: () => void
  onOpenSim?: () => void
  simulatorEnabled: boolean
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Tax position</CardTitle>
          <CardDescription className="leading-relaxed">
            Gross gains are what you realised this FY. Losses are then set off (STCL can reduce STCG
            then LTCG; LTCL only reduces LTCG). What remains may use the §112A exemption before tax
            is estimated.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <PositionSection
            title="Short-term"
            blurb="STCG after short-term losses. Leftover STCL may also reduce LTCG below."
          >
            <Row
              label="Realised STCG (gross)"
              value={formatINR(position.realisedStcg)}
              hint="Sum of short-term gains before set-off"
            />
            <Row
              label="Realised STCL"
              value={formatINR(position.realisedStcl)}
              hint="Short-term losses this FY (STCG first, then LTCG)"
            />
            <Row
              label="Net STCG after set-off"
              value={formatINR(position.netStcgAfterSetOff)}
              hint="STCG left after STCL is applied"
            />
            <Row
              label="Taxable STCG"
              value={formatINR(position.taxableStcg)}
              hint="Same as net STCG after set-off for listed equity"
            />
          </PositionSection>

          <PositionSection
            title="Long-term"
            blurb="Listed equity LTCG after long-term losses and any leftover STCL."
          >
            <Row
              label="Realised LTCG (gross)"
              value={formatINR(position.realisedLtcg)}
              hint="Sum of long-term gains before any loss set-off"
            />
            <Row
              label="Realised LTCL"
              value={formatINR(position.realisedLtcl)}
              hint="Long-term losses this FY (offset LTCG only)"
            />
            <Row
              label="Net LTCG after set-off"
              value={formatINR(position.netLtcgAfterSetOff)}
              hint="LTCG left after LTCL and eligible STCL are applied"
            />
            <Row
              label="§112A exemption used"
              value={formatINR(position.exemptionUsed)}
              hint="Portion of the yearly LTCG exemption applied to the net above"
            />
            <Row
              label="Exemption remaining"
              value={formatINR(position.exemptionRemaining)}
              hint="Unused §112A headroom still available this FY"
            />
            <Row
              label="Taxable LTCG"
              value={formatINR(position.taxableLtcg)}
              hint="Net LTCG after set-off, minus exemption used"
            />
          </PositionSection>

          <div className="border-t border-border pt-3">
            <Row
              label="Estimated CGT"
              value={formatINR(position.estimatedTax)}
              hint="Taxable STCG × STCG rate + taxable LTCG × LTCG rate (estimate, not advice)"
              strong
            />
          </div>

          {position.netLtcgAfterSetOff === 0 &&
            position.netStcgAfterSetOff === 0 &&
            (position.realisedLtcg > 0 || position.realisedStcg > 0) && (
              <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                Gross gains are non-zero, but losses fully offset them — so net gains, taxable
                amounts, and estimated tax are ₹0. See “Set-off applied” for the exact allocation.
              </p>
            )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-primary" />
            Next steps
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            {opportunityCount} loss-harvesting opportunit{opportunityCount === 1 ? 'y' : 'ies'} ·{' '}
            {carryCount} carry-forward balance{carryCount === 1 ? '' : 's'} on file.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={onOpenOpps}>View opportunities</Button>
            {simulatorEnabled && onOpenSim ? (
              <Button variant="outline" onClick={onOpenSim}>
                Open simulator
              </Button>
            ) : null}
          </div>
          {position.utilisations.length > 0 && (
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Set-off applied
              </p>
              <ul className="space-y-1 text-xs">
                {position.utilisations.map((u, i) => (
                  <li key={`${u.lossType}-${u.against}-${i}`}>
                    {u.source === 'carry-forward' ? `CF ${u.originFyLabel}` : 'Current year'}{' '}
                    {u.lossType} → {u.against}: {formatINR(u.amount)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function PositionSection({
  title,
  blurb,
  children,
}: {
  title: string
  blurb: string
  children: ReactNode
}) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{blurb}</p>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function Row({
  label,
  value,
  hint,
  strong,
}: {
  label: string
  value: string
  hint?: string
  strong?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span className={strong ? 'font-medium text-foreground' : 'text-muted-foreground'}>
          {label}
        </span>
        {hint ? <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/90">{hint}</p> : null}
      </div>
      <span className={`shrink-0 tabular-nums ${strong ? 'font-semibold' : 'font-medium'}`}>
        {value}
      </span>
    </div>
  )
}

function ManualPriceForm({
  holdings,
  onSave,
}: {
  holdings: Array<{ instrumentKey: string; instrument: string; isin?: string }>
  onSave: (row: {
    instrumentKey: string
    instrument: string
    isin?: string
    price: number
    asOfDate: string
    source: 'manual'
  }) => void
}) {
  const [key, setKey] = useState(holdings[0]?.instrumentKey ?? '')
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const holding = holdings.find((h) => h.instrumentKey === key)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manual price snapshot</CardTitle>
        <CardDescription>
          Offline-first: enter a mark when the ledger price is missing or stale. Always shown with
          date/source — never labelled as live.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label>Holding</Label>
          <Select value={key} onValueChange={setKey}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectContent>
              {holdings.map((h) => (
                <SelectItem key={h.instrumentKey} value={h.instrumentKey}>
                  {h.instrument}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Price</Label>
          <Input
            className="w-32"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label>As of</Label>
          <Input className="w-40" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Button
          disabled={!holding || !Number(price)}
          onClick={() => {
            if (!holding) return
            onSave({
              instrumentKey: holding.instrumentKey,
              instrument: holding.instrument,
              isin: holding.isin,
              price: Number(price),
              asOfDate: date,
              source: 'manual',
            })
            setPrice('')
          }}
        >
          Save price
        </Button>
      </CardContent>
    </Card>
  )
}

function SimulatorPanel({
  holdings,
  transactions,
  sales,
  outcome,
  asOf,
  rules,
  onAdd,
  onUpdate,
  onRemove,
  onReset,
}: {
  holdings: Array<{
    instrumentKey: string
    instrument: string
    isin?: string
    quantity: number
    lots: Parameters<typeof previewFifoLots>[0]
  }>
  transactions: Parameters<typeof latestMarkByKey>[0]
  sales: SimulationSale[]
  outcome: ReturnType<typeof runSimulation>
  asOf: string
  rules: Parameters<typeof previewFifoLots>[4]
  onAdd: (sale: Omit<SimulationSale, 'id'>) => void
  onUpdate: (id: string, patch: Partial<SimulationSale>) => void
  onRemove: (id: string) => void
  onReset: () => void
}) {
  const [key, setKey] = useState(holdings[0]?.instrumentKey ?? '')
  const holding = holdings.find((h) => h.instrumentKey === key)
  const marks = latestMarkByKey(transactions)
  const mark = key ? marks.get(key) : undefined
  const [qty, setQty] = useState(holding ? String(holding.quantity) : '')
  const [price, setPrice] = useState(mark ? String(mark.price) : '')
  const [priceDate, setPriceDate] = useState(mark?.date ?? asOf)

  const preview =
    holding && Number(qty) > 0 && Number(price) > 0
      ? previewFifoLots(holding.lots, Number(qty), Number(price), priceDate || asOf, rules)
      : []

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Harvesting simulator</CardTitle>
            <CardDescription>
              Hypothetical sales only — original ledger is never modified.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={onReset} disabled={sales.length === 0}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>Security</Label>
              <Select
                value={key}
                onValueChange={(v) => {
                  setKey(v)
                  const h = holdings.find((x) => x.instrumentKey === v)
                  const m = marks.get(v)
                  setQty(h ? String(h.quantity) : '')
                  setPrice(m ? String(m.price) : '')
                  setPriceDate(m?.date ?? asOf)
                }}
              >
                <SelectTrigger className="w-56">
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {holdings.map((h) => (
                    <SelectItem key={h.instrumentKey} value={h.instrumentKey}>
                      {h.instrument}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Qty to sell</Label>
              <Input className="w-28" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Sim price</Label>
              <Input className="w-28" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Price date</Label>
              <Input
                className="w-40"
                type="date"
                value={priceDate}
                onChange={(e) => setPriceDate(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!holding}
                onClick={() => holding && setQty(String(Math.floor(holding.quantity / 2)))}
              >
                50%
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!holding}
                onClick={() => holding && setQty(String(holding.quantity))}
              >
                All
              </Button>
            </div>
            <Button
              disabled={!holding || !(Number(qty) > 0) || !(Number(price) > 0)}
              onClick={() => {
                if (!holding) return
                onAdd({
                  instrumentKey: holding.instrumentKey,
                  instrument: holding.instrument,
                  isin: holding.isin,
                  quantity: Number(qty),
                  price: Number(price),
                  priceDate,
                  priceSource: mark ? 'ledger-latest' : 'manual',
                })
              }}
            >
              <Plus className="h-4 w-4" />
              Add to scenario
            </Button>
          </div>

          {preview.length > 0 && (
            <div className="rounded-md border border-border bg-muted/20 p-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                FIFO lot preview
              </p>
              <ul className="space-y-1 text-xs">
                {preview.map((l) => (
                  <li key={l.lotId}>
                    {l.buyDate}: {formatQty(l.quantity)} @ {formatINR(l.buyPrice)} → {l.kindIfSold}{' '}
                    {formatINR(l.gain)} ({l.daysHeld}d)
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {sales.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Scenario sales</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Security</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Result</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => {
                  const line = outcome.sales.find((s) => s.sale.id === sale.id)
                  return (
                    <tr key={sale.id} className="border-t border-border">
                      <td className="py-2 font-medium">{sale.instrument}</td>
                      <td>
                        <Input
                          className="h-8 w-24"
                          value={String(sale.quantity)}
                          onChange={(e) =>
                            onUpdate(sale.id, { quantity: Number(e.target.value) || 0 })
                          }
                        />
                      </td>
                      <td className="tabular-nums">
                        {formatINR(sale.price)}
                        <div className="text-[11px] text-muted-foreground">
                          {sale.priceDate} · {sale.priceSource}
                        </div>
                      </td>
                      <td className="text-xs text-muted-foreground">
                        {line
                          ? `${formatINR(line.realisedGain)} · ST ${formatINR(line.stcg - line.stcl)} / LT ${formatINR(line.ltcg - line.ltcl)}`
                          : '—'}
                      </td>
                      <td>
                        <Button size="icon" variant="ghost" onClick={() => onRemove(sale.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Before simulation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Taxable STCG" value={formatINR(outcome.before.taxableStcg)} />
            <Row label="Taxable LTCG" value={formatINR(outcome.before.taxableLtcg)} />
            <Row label="Est. tax" value={formatINR(outcome.before.estimatedTax)} strong />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>After simulation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Taxable STCG" value={formatINR(outcome.after.taxableStcg)} />
            <Row label="Taxable LTCG" value={formatINR(outcome.after.taxableLtcg)} />
            <Row label="Est. tax" value={formatINR(outcome.after.estimatedTax)} strong />
            <Row
              label="Tax difference"
              value={formatINR(outcome.taxDifference)}
              strong
            />
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">{outcome.disclaimer}</p>
    </div>
  )
}

function CarryForwardPanel({
  records,
  onSave,
  onDelete,
}: {
  records: CapitalLossRecord[]
  onSave: (r: {
    id?: string
    originFyLabel: string
    lossType: 'STCL' | 'LTCL'
    originalAmount: number
    previouslyUtilised: number
    filingStatus: LossFilingStatus
    carryForwardEligible: boolean
    notes?: string
  }) => void
  onDelete: (id: string) => void
}) {
  const fys = listRecentFyLabels(10)
  const [originFyLabel, setOrigin] = useState(fys[1] ?? fys[0])
  const [lossType, setLossType] = useState<'STCL' | 'LTCL'>('STCL')
  const [originalAmount, setOriginal] = useState('')
  const [previouslyUtilised, setPrev] = useState('0')
  const [filingStatus, setFiling] = useState<LossFilingStatus>('filed-on-time')
  const [eligible, setEligible] = useState(true)
  const [notes, setNotes] = useState('')

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Add previous-year loss</CardTitle>
          <CardDescription>
            You confirm eligibility and filing status. TaxFolio does not assume losses exist.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label>Origin FY</Label>
            <Select value={originFyLabel} onValueChange={setOrigin}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {fys.map((fy) => (
                  <SelectItem key={fy} value={fy}>
                    FY {fy}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Type</Label>
            <Select value={lossType} onValueChange={(v) => setLossType(v as 'STCL' | 'LTCL')}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="STCL">STCL</SelectItem>
                <SelectItem value="LTCL">LTCL</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Original ₹</Label>
            <Input
              className="w-32"
              value={originalAmount}
              onChange={(e) => setOriginal(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Already used ₹</Label>
            <Input className="w-32" value={previouslyUtilised} onChange={(e) => setPrev(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Filing</Label>
            <Select value={filingStatus} onValueChange={(v) => setFiling(v as LossFilingStatus)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="filed-on-time">Filed on time</SelectItem>
                <SelectItem value="not-filed">Not filed</SelectItem>
                <SelectItem value="unknown">Unknown</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={eligible}
              onChange={(e) => setEligible(e.target.checked)}
            />
            Eligible to carry forward
          </label>
          <Input
            className="w-48"
            placeholder="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button
            disabled={!(Number(originalAmount) > 0)}
            onClick={() => {
              onSave({
                originFyLabel,
                lossType,
                originalAmount: Number(originalAmount),
                previouslyUtilised: Number(previouslyUtilised) || 0,
                filingStatus,
                carryForwardEligible: eligible && filingStatus === 'filed-on-time',
                notes: notes || undefined,
              })
              setOriginal('')
              setPrev('0')
              setNotes('')
            }}
          >
            Add loss
          </Button>
        </CardContent>
      </Card>

      {records.length === 0 ? (
        <p className="text-sm text-muted-foreground">No carry-forward losses recorded yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {records.map((r) => (
            <Card key={r.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  FY {r.originFyLabel} · {r.lossType}
                </CardTitle>
                <CardDescription>
                  Expires FY {r.expiryFyLabel} · {r.filingStatus}
                  {!r.carryForwardEligible ? ' · not eligible' : ''}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Available balance</p>
                  <p className="text-xl font-semibold tabular-nums">
                    {formatINR(r.remainingAmount)}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => onDelete(r.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
