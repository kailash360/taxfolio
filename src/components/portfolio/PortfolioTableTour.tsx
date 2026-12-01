import { useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'

export interface TourStep {
  target: string
  title: string
  body: string
}

const STEPS: TourStep[] = [
  {
    target: 'tour-portfolio-intro',
    title: 'Your holdings at a glance',
    body: 'Each row is one stock or fund you still hold. We’ll walk through the columns so the numbers feel familiar — takes under a minute.',
  },
  {
    target: 'tour-col-instrument',
    title: 'Instrument',
    body: 'The company or fund name. Underneath: ISIN (when available) and the instrument type — stock, mutual fund, bond, govt security, and related — inferred from the Indian ISIN or a mutual-fund statement import.',
  },
  {
    target: 'tour-col-qty',
    title: 'Qty',
    body: 'How many shares or units you still own after all buys and sells, using FIFO lot matching.',
  },
  {
    target: 'tour-col-avg-cost',
    title: 'Avg cost',
    body: 'Your average purchase price per unit for what you still hold — weighted across open lots.',
  },
  {
    target: 'tour-col-cost-basis',
    title: 'Total Value',
    body: 'Total value still invested in this holding — quantity × average cost, including allocated fees. This is what you put in, not today’s market price.',
  },
  {
    target: 'tour-col-ltcg',
    title: 'LTCG eligible',
    body: 'Units held long enough to count as long-term if you sold today. If none qualify yet, this shows the next tranche that will become LTCG-eligible and when — expand the row for every lot.',
  },
  {
    target: 'tour-col-taxfree',
    title: 'Taxfree Profit',
    body: 'Long-term gain on those eligible lots, marked to the latest price in your trades, that still fits inside this year’s unused LTCG exemption. When the total gain is larger than the exemption, holdings share it in proportion to their gain.',
  },
  {
    target: 'tour-portfolio-rows',
    title: 'Click a row for lots',
    body: 'Open any row to see each purchase lot, and the working for Taxfree Profit: latest trade price, which lots count, and how the exemption is applied.',
  },
]

interface PortfolioTableTourProps {
  open: boolean
  onComplete: () => void
  onSkip: () => void
}

export function PortfolioTableTour({ open, onComplete, onSkip }: PortfolioTableTourProps) {
  const [step, setStep] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)

  useEffect(() => {
    if (!open) setStep(0)
  }, [open])

  useLayoutEffect(() => {
    if (!open) return

    function measure() {
      const current = STEPS[step]
      const el = document.querySelector(`[data-tour="${current.target}"]`)
      if (el) {
        setRect(el.getBoundingClientRect())
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
      } else {
        setRect(null)
      }
    }

    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open, step])

  if (!open) return null

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1
  const pad = 8

  const cardStyle = (() => {
    if (!rect) {
      return { top: '30%', left: '50%', transform: 'translateX(-50%)' } as const
    }
    const below = rect.bottom + 16
    const spaceBelow = window.innerHeight - below
    const top = spaceBelow > 220 ? below : Math.max(16, rect.top - 200)
    const left = Math.min(Math.max(16, rect.left), window.innerWidth - 360)
    return { top, left }
  })()

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Portfolio tour">
      <div className="absolute inset-0 bg-foreground/50" onClick={onSkip} />

      {rect && (
        <div
          className="pointer-events-none absolute rounded-md ring-2 ring-primary ring-offset-2 ring-offset-transparent shadow-[0_0_0_9999px_rgba(15,28,26,0.55)]"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
          }}
        />
      )}

      <div
        className="absolute w-[min(100%-2rem,22rem)] rounded-lg border border-border bg-card p-4 shadow-xl"
        style={cardStyle}
      >
        <p className="text-[11px] font-medium uppercase tracking-wide text-primary">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 className="mt-1 font-display text-lg font-semibold">{current.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{current.body}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onSkip}>
            Skip tour
          </Button>
          <div className="flex gap-2">
            {step > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) onComplete()
                else setStep((s) => s + 1)
              }}
            >
              {isLast ? 'Got it' : 'Next'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
