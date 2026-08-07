import { describe, expect, it } from 'vitest'
import { parsePattern, type ParsedPattern } from './naming'
import { resolveStyles, unavailablePairs } from './resolve'
import type { TokenSet } from './types'

function parsed(pattern: string): ParsedPattern {
  const result = parsePattern(pattern)
  if ('errors' in result) throw new Error('expected a valid pattern')
  return result
}

const tokens: TokenSet = {
  families: ['Inter', 'Poppins'],
  weights: ['Regular', 'Light'],
  scale: [
    { id: 'xs', name: 'xs', size: 12, lineHeightPercent: 133 },
    { id: 'sm', name: 'sm', size: 14, lineHeightPercent: 143 },
  ],
}

const fonts = {
  Inter: ['Regular', 'Light', 'Bold'],
  Poppins: ['Regular', 'Bold'], // no Light
}

describe('resolveStyles', () => {
  it('names every combination', () => {
    const { styles } = resolveStyles(tokens, parsed('{family}/{weight}/{step}'))
    expect(styles).toHaveLength(8)
    expect(styles[0].name).toBe('Inter/Regular/xs')
  })

  it('flags a missing family × weight face with a reason', () => {
    const { styles } = resolveStyles(tokens, parsed('{family}/{weight}/{step}'), fonts)
    const poppinsLight = styles.filter((s) => s.family === 'Poppins' && s.weight === 'Light')
    expect(poppinsLight).toHaveLength(2)
    for (const style of poppinsLight) {
      expect(style.unavailableReason).toBe('Poppins has no Light weight')
    }
  })

  it('flags an entirely missing family', () => {
    const { styles } = resolveStyles({ ...tokens, families: ['Nonesuch'] }, parsed('{family}'), fonts)
    expect(styles[0].unavailableReason).toBe('Nonesuch is not available')
  })

  it('marks nothing unavailable before the font index has loaded', () => {
    const { styles } = resolveStyles(tokens, parsed('{family}/{weight}/{step}'), undefined)
    expect(styles.every((s) => s.unavailableReason === undefined)).toBe(true)
  })

  it('reports names that more than one combination produces', () => {
    // No {family} in the pattern: Inter and Poppins collapse onto the same names.
    const { duplicateNames } = resolveStyles(tokens, parsed('{weight}/{step}'), fonts)
    expect(duplicateNames.sort()).toEqual(['Light/sm', 'Light/xs', 'Regular/sm', 'Regular/xs'])
  })

  it('reports no duplicates for a pattern that distinguishes every axis', () => {
    const { duplicateNames } = resolveStyles(tokens, parsed('{family}/{weight}/{step}'), fonts)
    expect(duplicateNames).toEqual([])
  })
})

describe('unavailablePairs', () => {
  it('groups by face and counts the styles each one costs', () => {
    const { styles } = resolveStyles(tokens, parsed('{family}/{weight}/{step}'), fonts)
    expect(unavailablePairs(styles)).toEqual([
      { pair: 'Poppins / Light', reason: 'Poppins has no Light weight', count: 2 },
    ])
  })

  it('returns nothing when every face exists', () => {
    const { styles } = resolveStyles({ ...tokens, families: ['Inter'] }, parsed('{family}'), fonts)
    expect(unavailablePairs(styles)).toEqual([])
  })
})
