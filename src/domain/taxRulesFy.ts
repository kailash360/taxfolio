import type { TaxRules } from './types'
import { DEFAULT_TAX_RULES } from './types'

/**
 * FY-versioned listed-equity tax packs (Section 112A-style LTCG + STCG).
 * User settings may override rates/limits; this module is the default source of truth.
 */
export interface FyTaxRulePack extends TaxRules {
  fyLabel: string
  /** Years STCL/LTCL may be carried forward (Indian capital-loss carry typically 8 FYs). */
  carryForwardYears: number
  notes: string
}

const PACK_2024_25: FyTaxRulePack = {
  fyLabel: '2024–25',
  ltcgHoldingDays: 365,
  ltcgExemptionLimit: 125000,
  ltcgRatePercent: 12.5,
  stcgRatePercent: 20,
  carryForwardYears: 8,
  notes: 'Listed equity: LTCG §112A 12.5% above ₹1.25L; STCG 20%. Validate against applicable law.',
}

const PACK_2025_26: FyTaxRulePack = {
  ...PACK_2024_25,
  fyLabel: '2025–26',
}

const PACK_2026_27: FyTaxRulePack = {
  ...PACK_2024_25,
  fyLabel: '2026–27',
}

const BY_FY: Record<string, FyTaxRulePack> = {
  '2024–25': PACK_2024_25,
  '2025–26': PACK_2025_26,
  '2026–27': PACK_2026_27,
}

export function getTaxRulePack(fyLabel: string): FyTaxRulePack {
  if (BY_FY[fyLabel]) return BY_FY[fyLabel]
  // Fallback: current defaults with requested label
  return {
    fyLabel,
    ...DEFAULT_TAX_RULES,
    carryForwardYears: 8,
    notes: 'Fallback pack — rates mirror DEFAULT_TAX_RULES; confirm for this FY.',
  }
}

/** Merge user overrides onto the FY pack (UI settings win). */
export function resolveTaxRules(fyLabel: string, overrides?: Partial<TaxRules>): TaxRules {
  const pack = getTaxRulePack(fyLabel)
  return {
    ltcgHoldingDays: overrides?.ltcgHoldingDays ?? pack.ltcgHoldingDays,
    ltcgExemptionLimit: overrides?.ltcgExemptionLimit ?? pack.ltcgExemptionLimit,
    ltcgRatePercent: overrides?.ltcgRatePercent ?? pack.ltcgRatePercent,
    stcgRatePercent: overrides?.stcgRatePercent ?? pack.stcgRatePercent,
  }
}

export function carryForwardExpiryFy(originFyLabel: string, years = 8): string {
  const match = originFyLabel.match(/^(\d{4})/)
  if (!match) return originFyLabel
  const start = Number(match[1]) + years
  return `${start}–${String(start + 1).slice(-2)}`
}
