import { describe, expect, it } from 'vitest'
import { buildCandidates, countCombinations } from './combinations'
import type { TokenSet } from './types'

const tokens: TokenSet = {
  families: ['Inter', 'Poppins'],
  weights: ['Regular', 'Medium', 'SemiBold', 'Bold'],
  scale: [
    { id: 'xs', name: 'xs', size: 12, lineHeightPercent: 133 },
    { id: 'sm', name: 'sm', size: 14, lineHeightPercent: 143 },
    { id: 'md', name: 'md', size: 16, lineHeightPercent: 150 },
    { id: 'lg', name: 'lg', size: 20, lineHeightPercent: 140 },
    { id: 'xl', name: 'xl', size: 24, lineHeightPercent: 133 },
    { id: '2xl', name: '2xl', size: 32, lineHeightPercent: 125 },
  ],
}

describe('buildCandidates', () => {
  it('produces the SPEC §1 arithmetic: 2 × 4 × 6 = 48, not 288', () => {
    expect(buildCandidates(tokens)).toHaveLength(48)
    expect(countCombinations(tokens)).toBe(48)
  })

  it('carries the whole step, so line height can never come from another size', () => {
    for (const candidate of buildCandidates(tokens)) {
      expect(candidate.step).toBe(tokens.scale[candidate.stepIndex])
    }
    const pairs = buildCandidates(tokens).map((c) => `${c.step.size}/${c.step.lineHeightPercent}`)
    expect(new Set(pairs)).toEqual(
      new Set(['12/133', '14/143', '16/150', '20/140', '24/133', '32/125']),
    )
  })

  it('leaves a step with no line height on auto rather than inventing one', () => {
    const auto = buildCandidates({ ...tokens, scale: [{ id: 'a', size: 16 }] })
    expect(auto[0].step.lineHeightPercent).toBeUndefined()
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
