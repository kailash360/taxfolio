import { describe, expect, it } from 'vitest'
import { assetKindLabel, classifyAssetKind } from './instrument'

describe('classifyAssetKind', () => {
  it('classifies equity shares (INE…01…)', () => {
    expect(classifyAssetKind({ isin: 'INE040A01034' })).toBe('stock')
    expect(classifyAssetKind({ isin: 'INE258B01014' })).toBe('stock')
  })

  it('classifies mutual fund units (INF…)', () => {
    expect(classifyAssetKind({ isin: 'INF179K01BE2' })).toBe('mutual_fund')
    expect(classifyAssetKind({ isin: 'INF789F01XA0' })).toBe('mutual_fund')
  })

  it('classifies company bonds and debentures by security type', () => {
    expect(classifyAssetKind({ isin: 'INE085A07022' })).toBe('bond')
    expect(classifyAssetKind({ isin: 'INE002A08018' })).toBe('bond')
    expect(classifyAssetKind({ isin: 'INE467B05029' })).toBe('bond')
  })

  it('classifies preference shares, warrants, and money-market paper', () => {
    expect(classifyAssetKind({ isin: 'INE040A03034' })).toBe('preference_share')
    expect(classifyAssetKind({ isin: 'INE040A13034' })).toBe('warrant')
    expect(classifyAssetKind({ isin: 'INE040A14034' })).toBe('money_market')
    expect(classifyAssetKind({ isin: 'INE040A16034' })).toBe('money_market')
  })

  it('classifies government / municipal issuer types as govt security', () => {
    expect(classifyAssetKind({ isin: 'IN002025Y123' })).toBe('government_security')
    expect(classifyAssetKind({ isin: 'INA123456789' })).toBe('government_security')
  })

  it('uses mutual fund statement source when ISIN is missing', () => {
    expect(
      classifyAssetKind({ sources: ['Mutual fund statement', 'Zerodha'] }),
    ).toBe('mutual_fund')
  })

  it('returns unknown when nothing matches', () => {
    expect(classifyAssetKind({ isin: undefined, sources: ['Zerodha'] })).toBe('unknown')
  })

  it('labels every kind for the UI', () => {
    expect(assetKindLabel('bond')).toBe('Bond')
    expect(assetKindLabel('government_security')).toBe('Govt security')
    expect(assetKindLabel('preference_share')).toBe('Preference share')
    expect(assetKindLabel('money_market')).toBe('Money market')
    expect(assetKindLabel('unknown')).toBe('—')
  })
})
