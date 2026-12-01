import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { AppShell } from '@/components/layout/AppShell'
import { WelcomePage } from '@/pages/WelcomePage'
import { OverviewPage } from '@/pages/OverviewPage'
import { ImportPage } from '@/pages/ImportPage'
import { ImportWizardPage } from '@/pages/ImportWizardPage'
import { PortfolioPage } from '@/pages/PortfolioPage'
import { TransactionsPage } from '@/pages/TransactionsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { HarvestPage } from '@/pages/HarvestPage'
import { usePortfolioStore } from '@/store/portfolioStore'

function HomePage() {
  const transactions = usePortfolioStore((s) => s.transactions)
  if (transactions.length === 0) return <WelcomePage />
  return <OverviewPage />
}

export default function App() {
  const hydrate = usePortfolioStore((s) => s.hydrate)
  const hydrated = usePortfolioStore((s) => s.hydrated)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading TaxFolio…
      </div>
    )
  }

  return (
    <>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="overview" element={<Navigate to="/" replace />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="import/wizard" element={<ImportWizardPage />} />
          <Route path="portfolio" element={<PortfolioPage />} />
          <Route path="harvest" element={<HarvestPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <Analytics />
    </>
  )
}
