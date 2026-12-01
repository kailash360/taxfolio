import { describe, expect, it } from 'vitest'
import { DEFAULT_TAX_RULES } from './types'
import {
  ltcgEligibleFromDate,
  upcomingLtcgByDate,
} from './holdingPeriod'

describe('upcoming LTCG eligibility', () => {
  it('computes eligible-from as buy date plus holding days', () => {
    expect(ltcgEligibleFromDate('2025-01-01', DEFAULT_TAX_RULES)).toBe('2026-01-01')
  })

  it('groups short-term lots by eligibility date', () => {
    const upcoming = upcomingLtcgByDate(
      [
        { buyDate: '2026-03-01', remainingQty: 5 },
        { buyDate: '2026-03-01', remainingQty: 2 },
        { buyDate: '2026-06-15', remainingQty: 8 },
        { buyDate: '2024-01-01', remainingQty: 10 }, // already long-term as of asOf
      ],
      '2026-12-01',
      DEFAULT_TAX_RULES,
    )
    expect(upcoming).toEqual([
      { eligibleFrom: '2027-03-01', quantity: 7 },
      { eligibleFrom: '2027-06-15', quantity: 8 },
    ])
  })
})
