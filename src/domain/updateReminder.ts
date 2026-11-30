import type { UpdateReminderCadence, UpdateReminderSettings } from './types'
import { DEFAULT_UPDATE_REMINDER } from './types'

export function normalizeUpdateReminder(
  partial?: Partial<UpdateReminderSettings> | null,
): UpdateReminderSettings {
  return {
    ...DEFAULT_UPDATE_REMINDER,
    ...partial,
    yearlyMonthDay: normalizeMonthDay(partial?.yearlyMonthDay ?? DEFAULT_UPDATE_REMINDER.yearlyMonthDay),
  }
}

function normalizeMonthDay(value: string): string {
  const match = value.trim().match(/^(\d{1,2})-(\d{1,2})$/)
  if (!match) return DEFAULT_UPDATE_REMINDER.yearlyMonthDay
  const month = Math.min(12, Math.max(1, Number(match[1])))
  const maxDay = daysInMonth(2024, month) // leap-safe Feb 29 allowed in pattern
  const day = Math.min(maxDay, Math.max(1, Number(match[2])))
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function formatYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayYmd(asOf: Date = new Date()): string {
  return formatYmd(asOf)
}

/** First calendar day of the period that contains `asOf` for this cadence. */
export function periodStartYmd(
  cadence: UpdateReminderCadence,
  yearlyMonthDay: string,
  asOf: Date = new Date(),
): string | null {
  if (cadence === 'off') return null
  if (cadence === 'daily') return formatYmd(asOf)

  if (cadence === 'monthly') {
    return formatYmd(new Date(asOf.getFullYear(), asOf.getMonth(), 1))
  }

  // yearly
  const md = normalizeMonthDay(yearlyMonthDay)
  const [mm, dd] = md.split('-').map(Number)
  let year = asOf.getFullYear()
  const thisYear = new Date(year, mm - 1, Math.min(dd, daysInMonth(year, mm)))
  if (asOf < startOfDay(thisYear)) {
    year -= 1
  }
  const day = Math.min(dd, daysInMonth(year, mm))
  return formatYmd(new Date(year, mm - 1, day))
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/**
 * Due when cadence is on and the user has not acknowledged on/after the current period start.
 * Monthly: due from the 1st onward until acknowledged that month.
 * Yearly: due from the selected date onward until acknowledged for that cycle.
 */
export function isUpdateReminderDue(
  settings: UpdateReminderSettings,
  asOf: Date = new Date(),
): boolean {
  const reminder = normalizeUpdateReminder(settings)
  if (reminder.cadence === 'off') return false

  // Monthly/yearly: only due on/after the anchor day of the period
  if (reminder.cadence === 'monthly' && asOf.getDate() < 1) return false
  if (reminder.cadence === 'yearly') {
    const start = periodStartYmd('yearly', reminder.yearlyMonthDay, asOf)
    if (!start) return false
    if (formatYmd(asOf) < start) return false
  }

  const start = periodStartYmd(reminder.cadence, reminder.yearlyMonthDay, asOf)
  if (!start) return false
  if (!reminder.lastAcknowledgedOn) return true
  return reminder.lastAcknowledgedOn < start
}

export function describeUpdateReminder(settings: UpdateReminderSettings): string {
  const reminder = normalizeUpdateReminder(settings)
  switch (reminder.cadence) {
    case 'daily':
      return 'Remind me every day to update holdings'
    case 'monthly':
      return 'Remind me on the 1st of each month'
    case 'yearly': {
      const [mm, dd] = normalizeMonthDay(reminder.yearlyMonthDay).split('-').map(Number)
      const label = new Date(2024, mm - 1, dd).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
      })
      return `Remind me once a year on ${label}`
    }
    default:
      return 'Reminders are off'
  }
}

export function nextUpdateReminderDate(
  settings: UpdateReminderSettings,
  asOf: Date = new Date(),
): Date | null {
  const reminder = normalizeUpdateReminder(settings)
  if (reminder.cadence === 'off') return null

  if (isUpdateReminderDue(reminder, asOf)) {
    return startOfDay(asOf)
  }

  if (reminder.cadence === 'daily') {
    const next = startOfDay(asOf)
    next.setDate(next.getDate() + 1)
    return next
  }

  if (reminder.cadence === 'monthly') {
    return new Date(asOf.getFullYear(), asOf.getMonth() + 1, 1)
  }

  const md = normalizeMonthDay(reminder.yearlyMonthDay)
  const [mm, dd] = md.split('-').map(Number)
  let year = asOf.getFullYear()
  const candidate = new Date(year, mm - 1, Math.min(dd, daysInMonth(year, mm)))
  if (startOfDay(asOf) >= startOfDay(candidate) && reminder.lastAcknowledgedOn) {
    const periodStart = periodStartYmd('yearly', md, asOf)
    if (periodStart && reminder.lastAcknowledgedOn >= periodStart) {
      year += 1
    }
  } else if (startOfDay(asOf) > startOfDay(candidate)) {
    year += 1
  }
  return new Date(year, mm - 1, Math.min(dd, daysInMonth(year, mm)))
}

/** Minimal .ics for calendar apps (monthly/yearly). Daily calendars are noisy — skip. */
export function buildUpdateReminderIcs(settings: UpdateReminderSettings): string | null {
  const reminder = normalizeUpdateReminder(settings)
  if (reminder.cadence !== 'monthly' && reminder.cadence !== 'yearly') return null

  const next = nextUpdateReminderDate(reminder) ?? new Date()
  const y = next.getFullYear()
  const m = String(next.getMonth() + 1).padStart(2, '0')
  const d = String(next.getDate()).padStart(2, '0')
  const dt = `${y}${m}${d}`
  const rrule =
    reminder.cadence === 'monthly'
      ? 'RRULE:FREQ=MONTHLY;BYMONTHDAY=1'
      : `RRULE:FREQ=YEARLY;BYMONTH=${Number(m)};BYMONTHDAY=${Number(d)}`

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TaxFolio//Update Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:taxfolio-update-${reminder.cadence}@local`,
    `DTSTAMP:${dt}T090000Z`,
    `DTSTART;VALUE=DATE:${dt}`,
    'SUMMARY:Update TaxFolio holdings',
    'DESCRIPTION:Re-import broker tradebooks so TaxFolio lots and tax estimates stay current.',
    rrule,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
