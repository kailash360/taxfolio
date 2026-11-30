import { isDateInFy } from './fy'
import { computeFyTaxPosition } from './setOff'
import type {
  CapitalLossRecord,
  FyTaxPosition,
  FyTaxSummary,
  RealisedMatch,
  TaxRules,
} from './types'
import { DEFAULT_TAX_RULES } from './types'

/** Backward-compatible FY summary (same-bucket net + §112A). Prefer computeTaxPosition. */
export function summariseFy(
  realised: RealisedMatch[],
  fyLabel: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): FyTaxSummary {
  const position = computeTaxPosition(realised, fyLabel, rules)
  return {
    fyLabel: position.fyLabel,
    realisedLtcg: position.realisedLtcg,
    realisedStcg: position.realisedStcg,
    realisedLtcl: position.realisedLtcl,
    realisedStcl: position.realisedStcl,
    netLtcg: position.netLtcg,
    netStcg: position.netStcg,
    exemptionUsed: position.exemptionUsed,
    exemptionRemaining: position.exemptionRemaining,
    taxableLtcg: position.taxableLtcg,
    matchCount: position.matchCount,
  }
}

export function computeTaxPosition(
  realised: RealisedMatch[],
  fyLabel: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
  carryForward: CapitalLossRecord[] = [],
): FyTaxPosition {
  return computeFyTaxPosition({ realised, fyLabel, rules, carryForward })
}

export function topInstrumentsByGain(
  realised: RealisedMatch[],
  fyLabel: string,
  limit = 5,
): Array<{ instrument: string; gain: number }> {
  const matches = realised.filter((m) => isDateInFy(m.sellDate, fyLabel))
  const map = new Map<string, number>()
  for (const m of matches) {
    map.set(m.instrument, (map.get(m.instrument) ?? 0) + m.gain)
  }
  return [...map.entries()]
    .map(([instrument, gain]) => ({ instrument, gain }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, limit)
}
