import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { format, parseISO, subDays } from 'date-fns'
import { MemoryRouter } from 'react-router-dom'
import { reconstructPortfolio } from '@/domain/fifo'
import { ltcgEligibleFromDate } from '@/domain/holdingPeriod'
import { taxfreeProfitByHolding } from '@/domain/taxfreeProfit'
import type { Transaction } from '@/domain/types'
import { DEFAULT_TAX_RULES } from '@/domain/types'
import { formatINR } from '@/lib/utils'
import { usePortfolioStore } from '@/store/portfolioStore'
import { PortfolioPage } from './PortfolioPage'

function tx(
  partial: Omit<Transaction, 'fees' | 'source' | 'duplicateKey' | 'batchId'> &
    Partial<Pick<Transaction, 'fees'>>,
): Transaction {
  return {
    fees: 0,
    source: 'Generic CSV/Excel',
    batchId: 'b1',
    duplicateKey: `${partial.id}`,
    ...partial,
  }
}

describe('portfolio holdings table', () => {
  it('shows when short-term units become LTCG eligible', () => {
    const asOf = new Date().toISOString().slice(0, 10)
    const recent = format(subDays(new Date(), 20), 'yyyy-MM-dd')
    const transactions = [
      tx({
        id: 'st-1',
        date: recent,
        instrument: 'Recent Buy Co',
        type: 'BUY',
        quantity: 4,
        price: 50,
      }),
    ]
    const snapshot = reconstructPortfolio(transactions, DEFAULT_TAX_RULES, asOf)

    usePortfolioStore.setState({
      hydrated: true,
      snapshot,
      transactions,
      settings: {
        id: 'settings',
        selectedFyLabel: '2026–27',
        taxRules: { ...DEFAULT_TAX_RULES },
        onboardingComplete: true,
        portfolioTourSeen: true,
      },
    })

    render(
      <MemoryRouter>
        <PortfolioPage />
      </MemoryRouter>,
    )

    const eligibleDate = format(
      parseISO(ltcgEligibleFromDate(recent, DEFAULT_TAX_RULES)),
      'd MMM yyyy',
    )
    expect(screen.getByText('Recent Buy Co')).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`by ${eligibleDate}`))).toBeInTheDocument()
  })

  it('shows Taxfree Profit as the last column', async () => {
    const asOf = new Date().toISOString().slice(0, 10)
    const recent = format(subDays(new Date(), 20), 'yyyy-MM-dd')
    const transactions = [
      tx({
        id: '1',
        date: '2020-01-01',
        instrument: 'HDFC Bank',
        type: 'BUY',
        quantity: 10,
        price: 100,
      }),
      tx({
        id: '2',
        date: recent,
        instrument: 'HDFC Bank',
        type: 'BUY',
        quantity: 1,
        price: 180,
      }),
    ]
    const snapshot = reconstructPortfolio(transactions, DEFAULT_TAX_RULES, asOf)
    const expected = taxfreeProfitByHolding(
      snapshot.holdings,
      transactions,
      125000,
      asOf,
    )

    usePortfolioStore.setState({
      hydrated: true,
      snapshot,
      transactions,
      settings: {
        id: 'settings',
        selectedFyLabel: '2026–27',
        taxRules: { ...DEFAULT_TAX_RULES },
        onboardingComplete: true,
        portfolioTourSeen: true,
      },
    })

    render(
      <MemoryRouter>
        <PortfolioPage />
      </MemoryRouter>,
    )

    const headers = screen.getAllByRole('columnheader').map((el) => el.textContent)
    expect(headers).toContain('Total Value')
    expect(headers.at(-1)).toBe('Taxfree Profit')

    const profit = expected.get(snapshot.holdings[0].instrumentKey) ?? 0
    expect(profit).toBeGreaterThan(0)
    // Row value and totals footer both show the same amount for a single holding.
    expect(screen.getAllByText(formatINR(profit)).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Total')).toBeInTheDocument()

    await userEvent.click(screen.getByText('HDFC Bank'))
    expect(screen.getByText('Purchase lots')).toBeInTheDocument()
    expect(screen.getByText('How Taxfree Profit is calculated')).toBeInTheDocument()
    expect(screen.getByText(/10 × \(/)).toBeInTheDocument()
    expect(screen.getByText(/held under/)).toBeInTheDocument()
    expect(screen.getByText(/Taxfree Profit is the full/)).toBeInTheDocument()
  })
})
