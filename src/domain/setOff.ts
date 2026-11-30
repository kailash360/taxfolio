import { isDateInFy } from './fy'
import { clampMoney, roundMoney } from './money'
import { getTaxRulePack } from './taxRulesFy'
import type {
  CapitalLossRecord,
  FyTaxPosition,
  LossUtilisationLine,
  RealisedMatch,
  TaxRules,
} from './types'
import { DEFAULT_TAX_RULES } from './types'

export interface SetOffInput {
  realised: RealisedMatch[]
  fyLabel: string
  rules?: TaxRules
  /** Eligible prior-year losses with remaining balance. */
  carryForward?: CapitalLossRecord[]
}

function sumKinds(matches: RealisedMatch[]) {
  let realisedLtcg = 0
  let realisedStcg = 0
  let realisedLtcl = 0
  let realisedStcl = 0
  for (const m of matches) {
    switch (m.kind) {
      case 'LTCG':
        realisedLtcg += m.gain
        break
      case 'STCG':
        realisedStcg += m.gain
        break
      case 'LTCL':
        realisedLtcl += Math.abs(m.gain)
        break
      case 'STCL':
        realisedStcl += Math.abs(m.gain)
        break
    }
  }
  return {
    realisedLtcg: roundMoney(realisedLtcg),
    realisedStcg: roundMoney(realisedStcg),
    realisedLtcl: roundMoney(realisedLtcl),
    realisedStcl: roundMoney(realisedStcl),
  }
}

/**
 * Apply Indian-style capital-loss set-off for listed equity (simplified, FY-scoped):
 * 1) Current-year STCL → STCG, then → LTCG
 * 2) Current-year LTCL → LTCG only
 * 3) Carry-forward STCL → remaining STCG, then → LTCG (oldest origin first)
 * 4) Carry-forward LTCL → remaining LTCG only
 * 5) Section 112A exemption on remaining positive LTCG
 *
 * LTCL is never applied to STCG.
 */
export function computeFyTaxPosition(input: SetOffInput): FyTaxPosition {
  const rules = input.rules ?? DEFAULT_TAX_RULES
  const pack = getTaxRulePack(input.fyLabel)
  const matches = input.realised.filter((m) => isDateInFy(m.sellDate, input.fyLabel))
  const { realisedLtcg, realisedStcg, realisedLtcl, realisedStcl } = sumKinds(matches)

  let stcg = realisedStcg
  let ltcg = realisedLtcg
  let stcl = realisedStcl
  let ltcl = realisedLtcl

  const utilisations: LossUtilisationLine[] = []

  // Current-year STCL
  const stclToStcg = Math.min(stcl, stcg)
  stcl -= stclToStcg
  stcg -= stclToStcg
  if (stclToStcg > 0) {
    utilisations.push({
      source: 'current-year',
      lossType: 'STCL',
      against: 'STCG',
      amount: roundMoney(stclToStcg),
    })
  }
  const stclToLtcg = Math.min(stcl, ltcg)
  stcl -= stclToLtcg
  ltcg -= stclToLtcg
  if (stclToLtcg > 0) {
    utilisations.push({
      source: 'current-year',
      lossType: 'STCL',
      against: 'LTCG',
      amount: roundMoney(stclToLtcg),
    })
  }

  // Current-year LTCL → LTCG only
  const ltclToLtcg = Math.min(ltcl, ltcg)
  ltcl -= ltclToLtcg
  ltcg -= ltclToLtcg
  if (ltclToLtcg > 0) {
    utilisations.push({
      source: 'current-year',
      lossType: 'LTCL',
      against: 'LTCG',
      amount: roundMoney(ltclToLtcg),
    })
  }

  // Carry-forward: oldest origin first; skip ineligible / expired / zero remaining
  const carry = [...(input.carryForward ?? [])]
    .filter((r) => r.carryForwardEligible && r.remainingAmount > 0)
    // Expiry FY is the last year the loss may be used (inclusive).
    .filter((r) => fyStartYear(r.expiryFyLabel) >= fyStartYear(input.fyLabel))
    .sort((a, b) => fyStartYear(a.originFyLabel) - fyStartYear(b.originFyLabel))

  for (const record of carry) {
    let remaining = record.remainingAmount
    if (record.lossType === 'STCL') {
      const toStcg = Math.min(remaining, stcg)
      if (toStcg > 0) {
        remaining -= toStcg
        stcg -= toStcg
        utilisations.push({
          source: 'carry-forward',
          lossType: 'STCL',
          against: 'STCG',
          amount: roundMoney(toStcg),
          originFyLabel: record.originFyLabel,
          recordId: record.id,
        })
      }
      const toLtcg = Math.min(remaining, ltcg)
      if (toLtcg > 0) {
        remaining -= toLtcg
        ltcg -= toLtcg
        utilisations.push({
          source: 'carry-forward',
          lossType: 'STCL',
          against: 'LTCG',
          amount: roundMoney(toLtcg),
          originFyLabel: record.originFyLabel,
          recordId: record.id,
        })
      }
    } else {
      const toLtcg = Math.min(remaining, ltcg)
      if (toLtcg > 0) {
        remaining -= toLtcg
        ltcg -= toLtcg
        utilisations.push({
          source: 'carry-forward',
          lossType: 'LTCL',
          against: 'LTCG',
          amount: roundMoney(toLtcg),
          originFyLabel: record.originFyLabel,
          recordId: record.id,
        })
      }
    }
  }

  const netStcgAfterSetOff = roundMoney(stcg)
  const netLtcgAfterSetOff = roundMoney(ltcg)
  const unusedCurrentStcl = roundMoney(stcl)
  const unusedCurrentLtcl = roundMoney(ltcl)

  const positiveLtcg = Math.max(0, netLtcgAfterSetOff)
  const exemptionUsed = clampMoney(Math.min(rules.ltcgExemptionLimit, positiveLtcg))
  const exemptionRemaining = clampMoney(rules.ltcgExemptionLimit - exemptionUsed)
  const taxableLtcg = clampMoney(positiveLtcg - exemptionUsed)
  const taxableStcg = clampMoney(Math.max(0, netStcgAfterSetOff))

  const estimatedTaxLtcg = roundMoney(taxableLtcg * (rules.ltcgRatePercent / 100))
  const estimatedTaxStcg = roundMoney(taxableStcg * (rules.stcgRatePercent / 100))
  const estimatedTax = roundMoney(estimatedTaxLtcg + estimatedTaxStcg)

  return {
    fyLabel: input.fyLabel,
    realisedLtcg,
    realisedStcg,
    realisedLtcl,
    realisedStcl,
    netLtcg: roundMoney(realisedLtcg - realisedLtcl),
    netStcg: roundMoney(realisedStcg - realisedStcl),
    netStcgAfterSetOff,
    netLtcgAfterSetOff,
    unusedCurrentStcl,
    unusedCurrentLtcl,
    exemptionUsed,
    exemptionRemaining,
    taxableLtcg,
    taxableStcg,
    estimatedTaxLtcg,
    estimatedTaxStcg,
    estimatedTax,
    utilisations,
    matchCount: matches.length,
    ruleNotes: pack.notes,
  }
}

function fyStartYear(label: string): number {
  const m = label.match(/^(\d{4})/)
  return m ? Number(m[1]) : 0
}
