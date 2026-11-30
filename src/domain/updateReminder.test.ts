import { describe, expect, it } from 'vitest'
import {
  isUpdateReminderDue,
  normalizeUpdateReminder,
  periodStartYmd,
} from './updateReminder'

describe('update reminders', () => {
  it('daily is due until acknowledged today', () => {
    const asOf = new Date(2026, 11, 1) // 1 Dec 2026
    expect(
      isUpdateReminderDue(
        normalizeUpdateReminder({ cadence: 'daily', lastAcknowledgedOn: '2026-11-30' }),
        asOf,
      ),
    ).toBe(true)
    expect(
      isUpdateReminderDue(
        normalizeUpdateReminder({ cadence: 'daily', lastAcknowledgedOn: '2026-12-01' }),
        asOf,
      ),
    ).toBe(false)
  })

  it('monthly is due from the 1st until acknowledged this month', () => {
    const asOf = new Date(2026, 11, 15)
    expect(periodStartYmd('monthly', '04-01', asOf)).toBe('2026-12-01')
    expect(
      isUpdateReminderDue(
        normalizeUpdateReminder({ cadence: 'monthly', lastAcknowledgedOn: '2026-11-20' }),
        asOf,
      ),
    ).toBe(true)
    expect(
      isUpdateReminderDue(
        normalizeUpdateReminder({ cadence: 'monthly', lastAcknowledgedOn: '2026-12-02' }),
        asOf,
      ),
    ).toBe(false)
  })

  it('yearly uses the selected month-day', () => {
    const asOf = new Date(2026, 3, 2) // 2 Apr 2026
    expect(periodStartYmd('yearly', '04-01', asOf)).toBe('2026-04-01')
    expect(
      isUpdateReminderDue(
        normalizeUpdateReminder({
          cadence: 'yearly',
          yearlyMonthDay: '04-01',
          lastAcknowledgedOn: '2025-04-01',
        }),
        asOf,
      ),
    ).toBe(true)
    expect(
      isUpdateReminderDue(
        normalizeUpdateReminder({
          cadence: 'yearly',
          yearlyMonthDay: '04-01',
          lastAcknowledgedOn: '2026-04-01',
        }),
        asOf,
      ),
    ).toBe(false)
  })
})
