import { describe, expect, it } from 'vitest'
import { prismWeights, swatchMetrics } from './prism-weights'

describe('Prism swatch inspector', () => {
  it('keeps all four Equinox shadows in order after 900', () => {
    expect(prismWeights).toHaveLength(25)
    expect(prismWeights.slice(-5).map(([weight]) => weight)).toEqual([
      '900',
      '925',
      '950',
      '975',
      '999',
    ])
  })

  it('measures the sRGB exports used for the three slider stops', () => {
    const mid = prismWeights.find(([weight]) => weight === '500')!
    const original = prismWeights.find(([weight]) => weight === '200')!
    expect(swatchMetrics(mid[1]).onWhite).toBe('4.47:1')
    expect(swatchMetrics(original[3])).toEqual({
      lightness: '81.52',
      onWhite: '1.63:1',
      onBlack: '12.88:1',
    })
    expect(swatchMetrics(mid[3]).onWhite).toBe('4.51:1')
  })

  it('includes the linear part of CIE lightness near black', () => {
    expect(swatchMetrics('#080808').lightness).toBe('2.19')
  })

  it('measures both ends of the Universal scale', () => {
    expect(swatchMetrics('#000000')).toEqual({
      lightness: '0.00',
      onWhite: '21.00:1',
      onBlack: '1.00:1',
    })
    expect(swatchMetrics('#ffffff')).toEqual({
      lightness: '100.00',
      onWhite: '1.00:1',
      onBlack: '21.00:1',
    })
  })
})
