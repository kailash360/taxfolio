import { Link } from 'react-router-dom'
import { CheckCircle2, Sprout } from 'lucide-react'
import { formatINR } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const BENEFITS = [
  {
    title: 'Use the tax-free band you already have',
    body: 'Listed equity LTCG usually gets a yearly exemption (commonly ₹1.25 lakh). If you never sell, that year’s allowance can go unused.',
  },
  {
    title: 'Avoid a bigger tax bill later',
    body: 'If prices keep rising, tomorrow’s sale may create a larger gain. Booking some long-term gain this year can keep more of it inside the exemption.',
  },
  {
    title: 'Sell with a plan, not a guess',
    body: 'You see how much exemption is left, which lots are already long-term, and what a sale might realise — before you place an order with your broker.',
  },
  {
    title: 'Stay in control of your data',
    body: 'TaxFolio only helps you decide. It does not trade for you, and your statements stay on your device.',
  },
]

interface LtcgHarvestingSectionProps {
  exemptionRemaining?: number
  exemptionLimit?: number
  showActions?: boolean
}

export function LtcgHarvestingSection({
  exemptionRemaining,
  exemptionLimit = 125000,
  showActions = true,
}: LtcgHarvestingSectionProps) {
  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/[0.06] to-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display text-2xl">
          <Sprout className="h-6 w-6 text-primary" />
          What is LTCG harvesting?
        </CardTitle>
        <CardDescription className="max-w-3xl text-base leading-relaxed text-foreground/85">
          LTCG harvesting means <strong className="font-medium text-foreground">intentionally
          selling some shares you have held long enough</strong> (typically a year or more) so you
          use this year’s long-term capital gains exemption — instead of leaving it unused or
          paying more tax on a larger gain later.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">
            How it benefits you
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {BENEFITS.map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-border/80 bg-card/80 p-4"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card/90 px-4 py-3 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Simple example</p>
          <p className="mt-1">
            Suppose the yearly LTCG exemption is {formatINR(exemptionLimit)}.
            {exemptionRemaining != null ? (
              <>
                {' '}
                You still have{' '}
                <strong className="text-foreground">{formatINR(exemptionRemaining)}</strong> left
                this year.
              </>
            ) : (
              <> If you have not used it yet, that full amount can still work for you.</>
            )}{' '}
            Selling long-term lots with about that much unrealised gain can use the allowance.
            Waiting another year — after prices rise — may mean a larger taxable gain.
          </p>
        </div>

        {showActions && (
          <div className="flex flex-wrap gap-3 border-t border-border/70 pt-4">
            <Button asChild>
              <Link to="/import/wizard">Import trades to get started</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/portfolio">View holdings & lots</Link>
            </Button>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          TaxFolio is a planning aid, not tax advice. Rules can change — confirm with your CA before
          you file.
        </p>
      </CardContent>
    </Card>
  )
}
