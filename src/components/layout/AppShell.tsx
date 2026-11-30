import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard,
  Upload,
  Briefcase,
  Scissors,
  List,
  Settings,
} from 'lucide-react'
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

const nav: Array<{
  to: string
  label: string
  icon: typeof LayoutDashboard
  end?: boolean
}> = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/import', label: 'Import', icon: Upload },
  { to: '/portfolio', label: 'Portfolio', icon: Briefcase },
  { to: '/harvest', label: 'Harvest', icon: Scissors },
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
        <div className="border-t border-white/10 px-5 py-4 text-xs text-sidebar-foreground/60">
          Data stays on your device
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
          <Outlet />
        </main>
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
