import { Download, FileSpreadsheet, CircleHelp } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const BROKERS = [
  {
    name: 'Zerodha (Kite / Console)',
    steps: [
      'Open Console (console.zerodha.com) and sign in.',
      'Go to Reports → Tradebook (or Portfolio → Holdings / Tax P&L related exports).',
      'Choose a date range that covers your buys and sells, then download CSV/Excel.',
      'Prefer the tradebook / transaction history — one row per buy or sell.',
    ],
  },
  {
    name: 'Groww',
    steps: [
      'Open the Groww app or website and sign in.',
      'For stocks: go to Stocks → profile/reports area and look for Trade history / Orders export.',
      'For mutual funds: open the fund → Transactions (or Reports) and download statement.',
      'Export as CSV or Excel if offered; otherwise copy into our sample template.',
    ],
  },
  {
    name: 'Upstox / Angel One / others',
    steps: [
      'Open your broker’s Reports, Statements, or Tradebook section.',
      'Download equity trade history / order book for the period you care about.',
      'If the file layout looks unfamiliar, map columns in the next wizard step — or paste into our template.',
    ],
  },
]

export function ImportGuide({ compact = false }: { compact?: boolean }) {
  return (
    <div className="space-y-4">
      <Card className="border-primary/20 bg-primary/[0.03]">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CircleHelp className="h-4 w-4 text-primary" />
            What file should I upload?
          </CardTitle>
          <CardDescription>
            Upload a <strong className="text-foreground">buy/sell transaction history</strong> from
            your broker — not a holdings snapshot, not a tax PDF, and not a P&amp;L summary alone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div>
            <p className="font-medium text-foreground">Each row should be one trade, with:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                <strong className="text-foreground">Date</strong> of the buy or sell
              </li>
              <li>
                <strong className="text-foreground">Stock / fund name</strong> (ISIN helps if you have
                it)
              </li>
              <li>
                <strong className="text-foreground">Buy or Sell</strong>
              </li>
              <li>
                <strong className="text-foreground">Quantity</strong> and either{' '}
                <strong className="text-foreground">price per share</strong> or{' '}
                <strong className="text-foreground">total value</strong> (Groww-style — we derive
                price as value ÷ quantity)
              </li>
            </ul>
          </div>

          <div className="rounded-md border border-primary/25 bg-card px-3 py-3 text-muted-foreground">
            <p className="font-medium text-foreground">Which years should I download?</p>
            <p className="mt-1">
              Upload <strong className="text-foreground">all years you have been buying</strong> —
              not only this financial year. TaxFolio rebuilds purchase lots with FIFO, so older buys
              still sitting in your holdings must be in the file. Include every sell too, or past
              exits won’t show in realised gains.
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                Many brokers only allow about <strong className="text-foreground">365 days per Excel/CSV</strong>. That is fine — download overlapping or back-to-back chunks (e.g. FY-wise) and{' '}
                <strong className="text-foreground">select all those files together</strong> in the upload step.
              </li>
              <li>
                TaxFolio merges them, skips duplicate rows if date ranges overlap, and rebuilds one portfolio.
              </li>
              <li>
                You can also import more files later; each upload adds to the same local ledger.
              </li>
              <li>
                Still missing old buys? Add them manually using our sample template so open lots are complete.
              </li>
            </ul>
          </div>

          <div className="rounded-md border border-border bg-card px-3 py-2 text-muted-foreground">
            <p className="font-medium text-foreground">New here?</p>
            <p className="mt-1">
              Download our sample CSV, open it in Excel/Google Sheets, and either try importing that
              sample first — or replace the rows with your own trades using the same column headers.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-3">
              <a href="/templates/taxfolio-transactions.csv" download>
                <Download className="h-3.5 w-3.5" />
                Download sample template
              </a>
            </Button>
          </div>

          {!compact && (
            <>
              <div className="pt-1">
                <p className="mb-3 flex items-center gap-2 font-medium text-foreground">
                  <FileSpreadsheet className="h-4 w-4 text-primary" />
                  How to get the file from your broker
                </p>
                <div className="grid gap-3 md:grid-cols-3">
                  {BROKERS.map((b) => (
                    <div
                      key={b.name}
                      className="rounded-lg border border-border bg-card p-3"
                    >
                      <h3 className="text-sm font-semibold">{b.name}</h3>
                      <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-muted-foreground">
                        {b.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Skip these files</p>
                <p className="mt-1">
                  Holdings-only screenshots, contract notes as PDF, AIS/ITR downloads, and F&amp;O
                  statements alone won’t work well. TaxFolio needs a simple list of equity / equity
                  mutual-fund buys and sells. Menu names differ by broker and change over time —
                  look for “tradebook”, “trade history”, or “transactions”.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
