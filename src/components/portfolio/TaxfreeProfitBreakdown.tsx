import type { TaxfreeLotLine, TaxfreeProfitExplanation } from '@/domain/taxfreeProfit'
import { formatINR, formatQty } from '@/lib/utils'

function unitCost(lot: TaxfreeLotLine) {
  return lot.buyPrice + lot.feesPerUnit
}

export function TaxfreeProfitBreakdown({
  explanation,
  ltcgDays,
}: {
  explanation: TaxfreeProfitExplanation
  ltcgDays: number
}) {
  const eligible = explanation.lots.filter((lot) => lot.eligible)
  const skipped = explanation.lots.length - eligible.length
  const hasFees = explanation.lots.some((lot) => lot.feesPerUnit > 0)
  const gain = explanation.unrealizedLtcg
  const profit = explanation.taxfreeProfit
  const shared = profit > 0 && gain - profit > 0.5
  const summary = conclusion(explanation, skipped, shared)

  return (
    <div className="mt-4 rounded-lg border border-border bg-card px-3 py-3 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        How Taxfree Profit is calculated
      </p>
      <p className="mt-2 text-muted-foreground">
        {explanation.markPrice == null || explanation.markDate == null ? (
          'No trade price is on file for this holding, so Taxfree Profit is left blank.'
        ) : (
          <>
            Marked to the latest price in your trades,{' '}
            <strong className="text-foreground">{formatINR(explanation.markPrice)}</strong> on{' '}
            {explanation.markDate}. This is not a live market quote. Only lots held at least{' '}
            {ltcgDays} days are included.
          </>
        )}
      </p>

      {explanation.markPrice != null && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {explanation.lots.map((lot) => (
            <li key={lot.lotId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
              {lot.eligible ? (
                <>
                  <span className="text-muted-foreground">
                    {lot.buyDate} · {formatQty(lot.remainingQty)} × (
                    {formatINR(explanation.markPrice!)} − {formatINR(unitCost(lot))})
                  </span>
                  <span className="tabular-nums">{formatINR(lot.gain)}</span>
                </>
              ) : (
                <span className="text-muted-foreground">
                  {lot.buyDate} · {formatQty(lot.remainingQty)} units — held under {ltcgDays} days,
                  left out
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {hasFees && (
        <p className="mt-2 text-xs text-muted-foreground">
          The price subtracted above includes allocated buy fees.
        </p>
      )}

      {summary && <p className="mt-3 leading-relaxed text-foreground">{summary}</p>}
      {shared && explanation.markPrice != null && (
        <p className="mt-1 tabular-nums text-muted-foreground">
          {formatINR(gain)} × {formatINR(explanation.exemptionRemaining)} /{' '}
          {formatINR(explanation.allHoldingsLtcg)} = {formatINR(profit)}
        </p>
      )}
    </div>
  )
}

function conclusion(
  explanation: TaxfreeProfitExplanation,
  skipped: number,
  shared: boolean,
): string {
  const gain = explanation.unrealizedLtcg
  const profit = explanation.taxfreeProfit
  const skippedNote =
    skipped > 0 ? ` ${skipped} short-term lot${skipped === 1 ? '' : 's'} ${skipped === 1 ? 'is' : 'are'} left out.` : ''

  if (explanation.markPrice == null) return ''

  if (explanation.lots.every((lot) => !lot.eligible)) {
    return 'Nothing here is long-term yet, so Taxfree Profit is blank.'
  }

  if (gain <= 0) {
    return `Those long-term lots add up to ${formatINR(gain)} at that price, which is not a profit. Taxfree Profit is blank.${skippedNote}`
  }

  if (explanation.exemptionRemaining <= 0) {
    return `Long-term gain is ${formatINR(gain)}. This year’s exemption is already used, so none of it is tax-free.${skippedNote}`
  }

  if (!shared) {
    const others =
      explanation.allHoldingsLtcg - gain > 0.5
        ? ` Other holdings have long-term gains too, and together they still fit inside the ${formatINR(explanation.exemptionRemaining)} exemption left.`
        : ` That sits inside the ${formatINR(explanation.exemptionRemaining)} exemption still left this year.`
    return `Long-term gain is ${formatINR(gain)}.${others} Taxfree Profit is the full ${formatINR(profit)}.${skippedNote}`
  }

  return `Long-term gain on this holding is ${formatINR(gain)}. All holdings together have ${formatINR(explanation.allHoldingsLtcg)} of long-term gain, and only ${formatINR(explanation.exemptionRemaining)} of exemption is left. This row’s tax-free share is its gain times that exemption, divided by the total gain.${skippedNote}`
}
