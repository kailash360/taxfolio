import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Bell, X } from 'lucide-react'
import {
  describeUpdateReminder,
  isUpdateReminderDue,
  normalizeUpdateReminder,
} from '@/domain/updateReminder'
import { usePortfolioStore } from '@/store/portfolioStore'
import { Button } from '@/components/ui/button'

export function UpdateReminderBanner() {
  const settings = usePortfolioStore((s) => s.settings)
  const acknowledgeUpdateReminder = usePortfolioStore((s) => s.acknowledgeUpdateReminder)
  const reminder = normalizeUpdateReminder(settings.updateReminder)
  const due = isUpdateReminderDue(reminder)
  const notifiedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!due || !reminder.browserNotifications) return
    if (typeof Notification === 'undefined') return
    if (Notification.permission !== 'granted') return

    const key = `${reminder.cadence}:${reminder.lastAcknowledgedOn ?? 'never'}`
    if (notifiedRef.current === key) return
    notifiedRef.current = key

    try {
      new Notification('TaxFolio — update holdings', {
        body: `${describeUpdateReminder(reminder)}. Re-import your broker tradebooks to keep lots current.`,
        tag: 'taxfolio-update-reminder',
      })
    } catch {
      // Ignore notification failures (unsupported / blocked mid-session).
    }
  }, [due, reminder])

  if (!due) return null

  return (
    <div className="mb-6 flex flex-wrap items-start gap-3 rounded-xl border border-primary/25 bg-primary/[0.07] px-4 py-3">
      <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">Time to update your holdings</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {describeUpdateReminder(reminder)}. Import the latest tradebooks so FIFO lots and tax
          estimates stay accurate.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/import/wizard">Import now</Link>
          </Button>
          <Button size="sm" variant="outline" onClick={() => void acknowledgeUpdateReminder()}>
            I&apos;ve updated
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link to="/settings">Reminder settings</Link>
          </Button>
        </div>
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 shrink-0"
        aria-label="Dismiss reminder"
        onClick={() => void acknowledgeUpdateReminder()}
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  )
}
