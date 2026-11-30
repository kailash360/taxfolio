import { useRef, useState } from 'react'
import type { BackupPayload } from '@/db/schema'
import { listRecentFyLabels } from '@/domain/fy'
import {
  buildUpdateReminderIcs,
  describeUpdateReminder,
  normalizeUpdateReminder,
} from '@/domain/updateReminder'
import type { UpdateReminderCadence } from '@/domain/types'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useConfirmDialog } from '@/hooks/useConfirmDialog'
import { usePortfolioStore } from '@/store/portfolioStore'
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

export function SettingsPage() {
  const settings = usePortfolioStore((s) => s.settings)
  const setSelectedFy = usePortfolioStore((s) => s.setSelectedFy)
  const updateTaxRules = usePortfolioStore((s) => s.updateTaxRules)
  const updateReminderSettings = usePortfolioStore((s) => s.updateReminderSettings)
  const clearAll = usePortfolioStore((s) => s.clearAll)
  const downloadBackup = usePortfolioStore((s) => s.downloadBackup)
  const restoreBackup = usePortfolioStore((s) => s.restoreBackup)
  const reminder = normalizeUpdateReminder(settings.updateReminder)
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { confirm, setBusy, dialogProps } = useConfirmDialog()

  async function onRestore(file: File | undefined) {
    if (!file) return
    const ok = await confirm({
      title: 'Replace local data?',
      description:
        'Restoring this backup will overwrite your current transactions, imports, and settings in this browser.',
      confirmLabel: 'Restore backup',
      destructive: true,
    })
    if (!ok) {
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    setBusy(true)
    try {
      const text = await file.text()
      const payload = JSON.parse(text) as BackupPayload
      await restoreBackup(payload)
      setMessage('Backup restored successfully.')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Restore failed')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function onClearAll() {
    const ok = await confirm({
      title: 'Clear all local data?',
      description:
        'This permanently deletes transactions, import history, and portfolio data stored in this browser. Download a backup first if you may need it later.',
      confirmLabel: 'Clear all data',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await clearAll()
      setMessage('All local data cleared.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Financial year, tax rules, and local data controls
        </p>
      </div>

      {message && (
        <div className="rounded-md border border-border bg-muted/50 px-4 py-3 text-sm">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Financial year</CardTitle>
          <CardDescription>Used across Home and filters</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={settings.selectedFyLabel} onValueChange={setSelectedFy}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {listRecentFyLabels(8).map((fy) => (
                <SelectItem key={fy} value={fy}>
                  FY {fy}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tax rules</CardTitle>
          <CardDescription>
            Defaults follow latest Indian listed-equity rules. Adjust if your situation differs.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>LTCG holding days</Label>
            <Input
              type="number"
              value={settings.taxRules.ltcgHoldingDays}
              onChange={(e) =>
                void updateTaxRules({ ltcgHoldingDays: Number(e.target.value) || 365 })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>LTCG exemption (₹)</Label>
            <Input
              type="number"
              value={settings.taxRules.ltcgExemptionLimit}
              onChange={(e) =>
                void updateTaxRules({
                  ltcgExemptionLimit: Number(e.target.value) || 0,
                })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>LTCG rate (%)</Label>
            <Input
              type="number"
              step="0.1"
              value={settings.taxRules.ltcgRatePercent}
              onChange={(e) =>
                void updateTaxRules({ ltcgRatePercent: Number(e.target.value) || 0 })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>STCG rate (%)</Label>
            <Input
              type="number"
              step="0.1"
              value={settings.taxRules.stcgRatePercent}
              onChange={(e) =>
                void updateTaxRules({ stcgRatePercent: Number(e.target.value) || 0 })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Update reminders</CardTitle>
          <CardDescription>
            Local nudge to re-import tradebooks so holdings stay current. Works offline in this
            browser; optional OS notification if you allow it.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Schedule</Label>
            <Select
              value={reminder.cadence}
              onValueChange={(v) =>
                void updateReminderSettings({ cadence: v as UpdateReminderCadence })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Off</SelectItem>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="monthly">Monthly on the 1st</SelectItem>
                <SelectItem value="yearly">Yearly on a selected date</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{describeUpdateReminder(reminder)}</p>
          </div>

          {reminder.cadence === 'yearly' && (
            <div className="space-y-2">
              <Label>Yearly date</Label>
              <Input
                type="date"
                value={`2024-${reminder.yearlyMonthDay}`}
                onChange={(e) => {
                  const value = e.target.value
                  // HTML date → keep MM-DD only (year is a placeholder)
                  const md = value.slice(5)
                  if (md.length === 5) void updateReminderSettings({ yearlyMonthDay: md })
                }}
              />
              <p className="text-xs text-muted-foreground">
                Reminds you on this month and day every year (e.g. 1 Apr for the new FY).
              </p>
            </div>
          )}

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={reminder.browserNotifications}
              onChange={(e) => {
                const checked = e.target.checked
                void (async () => {
                  if (checked && typeof Notification !== 'undefined') {
                    const permission = await Notification.requestPermission()
                    if (permission !== 'granted') {
                      setMessage(
                        'Browser notifications were not granted. You will still see an in-app reminder.',
                      )
                      await updateReminderSettings({ browserNotifications: false })
                      return
                    }
                  }
                  await updateReminderSettings({ browserNotifications: checked })
                })()
              }}
            />
            <span>
              Also show a browser notification when TaxFolio is open and a reminder is due
            </span>
          </label>

          {(reminder.cadence === 'monthly' || reminder.cadence === 'yearly') && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const ics = buildUpdateReminderIcs(reminder)
                if (!ics) return
                const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `taxfolio-update-reminder-${reminder.cadence}.ics`
                a.click()
                URL.revokeObjectURL(url)
              }}
            >
              Download calendar (.ics) reminder
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Backup & data</CardTitle>
          <CardDescription>Everything stays in this browser’s IndexedDB</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => void downloadBackup()}>
            Download JSON backup
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            Restore backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void onRestore(e.target.files?.[0])}
          />
          <Button variant="destructive" onClick={() => void onClearAll()}>
            Clear all data
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog {...dialogProps} />
    </div>
  )
}
