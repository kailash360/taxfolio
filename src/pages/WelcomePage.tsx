import { Link } from 'react-router-dom'
import { Shield, FileSpreadsheet, Layers } from 'lucide-react'
import { LtcgHarvestingSection } from '@/components/home/LtcgHarvestingSection'
import { Button } from '@/components/ui/button'

export function WelcomePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-12 py-8">
      <div className="max-w-3xl">
        <p className="mb-3 text-sm font-medium uppercase tracking-[0.18em] text-primary">
          TaxFolio
        </p>
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-foreground md:text-5xl">
          Know your gains before you sell.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          Import your broker buy/sell trade history (CSV or Excel). Automatically track purchase
          lots, realised gains and potential tax-harvesting opportunities — entirely in your
          browser.
        </p>
        <p className="mt-3 max-w-xl text-sm text-muted-foreground">
          Not sure which file? On the Import screen we explain how to download a tradebook from
          Zerodha, Groww and others — or start with the sample template below.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Shield,
              title: 'Your data stays on your device',
              body: 'No accounts. No cloud uploads. Files never leave this browser.',
            },
            {
              icon: FileSpreadsheet,
              title: 'CSV and Excel supported',
              body: 'Map columns once and combine statements from any broker.',
            },
            {
              icon: Layers,
              title: 'Multiple brokers, one ledger',
              body: 'Reconstruct lots with FIFO and see LTCG eligibility clearly.',
            },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-lg border border-border/80 bg-card/60 p-4">
              <Icon className="mb-3 h-5 w-5 text-primary" />
              <h2 className="text-sm font-semibold">{title}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/import/wizard">Import my transactions</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <a href="/templates/taxfolio-transactions.csv" download>
              Download sample template
            </a>
          </Button>
        </div>
      </div>

      <LtcgHarvestingSection />
    </div>
  )
}
