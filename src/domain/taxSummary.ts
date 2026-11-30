import { isDateInFy } from './fy'
import type { FyTaxSummary, RealisedMatch, TaxRules } from './types'
import { DEFAULT_TAX_RULES } from './types'

export function summariseFy(
  realised: RealisedMatch[],
  fyLabel: string,
  rules: TaxRules = DEFAULT_TAX_RULES,
): FyTaxSummary {
  const matches = realised.filter((m) => isDateInFy(m.sellDate, fyLabel))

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

  const netLtcg = realisedLtcg - realisedLtcl
  const netStcg = realisedStcg - realisedStcl
  const positiveLtcgForExemption = Math.max(0, netLtcg)
  const exemptionUsed = Math.min(rules.ltcgExemptionLimit, positiveLtcgForExemption)
  const exemptionRemaining = Math.max(0, rules.ltcgExemptionLimit - exemptionUsed)
  const taxableLtcg = Math.max(0, positiveLtcgForExemption - exemptionUsed)

  return {
    fyLabel,
    realisedLtcg,
    realisedStcg,
    realisedLtcl,
    realisedStcl,
    netLtcg,
    netStcg,
    exemptionUsed,
    exemptionRemaining,
    taxableLtcg,
    matchCount: matches.length,
  }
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
