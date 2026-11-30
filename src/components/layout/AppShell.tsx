import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard,
  Upload,
  Briefcase,
  Scissors,
  List,
  Settings,
} from 'lucide-react'

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.586 2 12.253c0 4.537 2.865 8.382 6.839 9.738.5.094.683-.222.683-.492 0-.243-.01-1.047-.014-1.9-2.782.618-3.37-1.37-3.37-1.37-.454-1.182-1.11-1.497-1.11-1.497-.908-.636.069-.623.069-.623 1.004.072 1.533 1.057 1.533 1.057.892 1.568 2.341 1.115 2.91.853.091-.663.35-1.115.636-1.372-2.22-.26-4.555-1.14-4.555-5.073 0-1.12.39-2.037 1.029-2.755-.103-.26-.447-1.305.098-2.72 0 0 .84-.275 2.75 1.05A9.35 9.35 0 0 1 12 7.16a9.35 9.35 0 0 1 2.504.345c1.909-1.325 2.748-1.05 2.748-1.05.546 1.415.202 2.46.1 2.72.64.718 1.028 1.634 1.028 2.755 0 3.943-2.338 4.81-4.566 5.064.359.317.679.943.679 1.902 0 1.373-.012 2.48-.012 2.817 0 .273.18.592.688.491A10.28 10.28 0 0 0 22 12.253C22 6.586 17.523 2 12 2Z" />
    </svg>
  )
}
import { cn } from '@/lib/utils'
import { usePortfolioStore } from '@/store/portfolioStore'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { listRecentFyLabels } from '@/domain/fy'
import { UpdateReminderBanner } from '@/components/UpdateReminderBanner'

const nav: Array<{
  to: string
  label: string
  icon: typeof LayoutDashboard
  end?: boolean
}> = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/import', label: 'Import', icon: Upload },
  { to: '/portfolio', label: 'Portfolio', icon: Briefcase },
  { to: '/harvest', label: 'Tax Harvesting', icon: Scissors },
  { to: '/transactions', label: 'Transactions', icon: List },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell() {
  const settings = usePortfolioStore((s) => s.settings)
  const setSelectedFy = usePortfolioStore((s) => s.setSelectedFy)
  const fyOptions = listRecentFyLabels(6)

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="border-b border-white/10 px-5 py-6">
          <div className="font-display text-2xl font-semibold tracking-tight">TaxFolio</div>
          <p className="mt-1 text-xs text-sidebar-foreground/70">Know your gains before you sell</p>
        </div>
        <div className="px-4 py-4">
          <p className="mb-1.5 text-[11px] uppercase tracking-wide text-sidebar-foreground/60">
            Financial year
          </p>
          <Select value={settings.selectedFyLabel} onValueChange={setSelectedFy}>
            <SelectTrigger className="border-white/15 bg-sidebar-muted text-sidebar-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fyOptions.map((fy) => (
                <SelectItem key={fy} value={fy}>
                  FY {fy}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 pb-6">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors',
                  isActive
                    ? 'bg-white/15 font-medium text-white'
                    : 'text-sidebar-foreground/80 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 px-5 py-4">
          <p className="text-xs text-sidebar-foreground/60">Data stays on your device</p>
          <a
            href="https://github.com/kailash360"
            target="_blank"
            rel="noopener noreferrer me"
            className="mt-3 inline-flex items-center gap-2 text-xs text-sidebar-foreground/80 transition hover:text-white"
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            github.com/kailash360
          </a>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col pb-20 md:pb-0">
        <header className="flex items-center justify-between border-b border-border bg-card/80 px-4 py-3 backdrop-blur md:hidden">
          <div>
            <div className="font-display text-lg font-semibold">TaxFolio</div>
            <div className="text-xs text-muted-foreground">FY {settings.selectedFyLabel}</div>
          </div>
          <Select value={settings.selectedFyLabel} onValueChange={setSelectedFy}>
            <SelectTrigger className="w-[120px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fyOptions.map((fy) => (
                <SelectItem key={fy} value={fy}>
                  FY {fy}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">
          <UpdateReminderBanner />
          <Outlet />
        </main>
        <footer className="border-t border-border px-4 py-3 text-xs text-muted-foreground md:hidden">
          <a
            href="https://github.com/kailash360"
            target="_blank"
            rel="noopener noreferrer me"
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            github.com/kailash360
          </a>
        </footer>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card/95 backdrop-blur md:hidden">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px]',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
