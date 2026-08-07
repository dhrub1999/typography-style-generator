import { describe, expect, it } from 'vitest'
import { buildCandidates, countCombinations } from './combinations'
import type { TokenSet } from './types'

const tokens: TokenSet = {
  families: ['Inter', 'Poppins'],
  weights: ['Regular', 'Medium', 'SemiBold', 'Bold'],
  scale: [
    { name: 'xs', size: 12, lineHeight: 16 },
    { name: 'sm', size: 14, lineHeight: 20 },
    { name: 'md', size: 16, lineHeight: 24 },
    { name: 'lg', size: 20, lineHeight: 28 },
    { name: 'xl', size: 24, lineHeight: 32 },
    { name: '2xl', size: 32, lineHeight: 40 },
  ],
}

describe('buildCandidates', () => {
  it('produces the SPEC §1 arithmetic: 2 × 4 × 6 = 48, not 288', () => {
    expect(buildCandidates(tokens)).toHaveLength(48)
    expect(countCombinations(tokens)).toBe(48)
  })

  it('never pairs a size with a line height from another step', () => {
    for (const candidate of buildCandidates(tokens)) {
      expect(candidate.step).toBe(tokens.scale[candidate.stepIndex])
    }
    // 14px text on 32px leading is the failure this model rules out.
    const sizes = buildCandidates(tokens).map((c) => `${c.step.size}/${c.step.lineHeight}`)
    expect(new Set(sizes)).toEqual(new Set(['12/16', '14/20', '16/24', '20/28', '24/32', '32/40']))
  })

  it('gives every combination a unique key', () => {
    const keys = buildCandidates(tokens).map((c) => c.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('returns nothing when any axis is empty', () => {
    expect(buildCandidates({ ...tokens, families: [] })).toHaveLength(0)
    expect(buildCandidates({ ...tokens, weights: [] })).toHaveLength(0)
    expect(buildCandidates({ ...tokens, scale: [] })).toHaveLength(0)
  })
})
