import { describe, expect, it } from 'vitest'
import {
  normaliseVariableName,
  pairSizesToLineHeights,
  toSavedPairing,
  toScaleSteps,
  type NumericVariable,
} from './pairing'

function v(id: string, name: string, value: number): NumericVariable {
  return { id, name, value }
}

describe('normaliseVariableName', () => {
  it('reduces the SPEC §2.1 examples to a common key', () => {
    expect(normaliseVariableName('Size/md')).toBe('md')
    expect(normaliseVariableName('Leading/md')).toBe('md')
    expect(normaliseVariableName('body-md')).toBe('bodymd')
    expect(normaliseVariableName('16')).toBe('16')
  })

  it('strips both hyphenated and camelCase category spellings', () => {
    expect(normaliseVariableName('font-size/lg')).toBe('lg')
    expect(normaliseVariableName('fontSize/lg')).toBe('lg')
    expect(normaliseVariableName('line-height/lg')).toBe('lg')
    expect(normaliseVariableName('lineHeight/lg')).toBe('lg')
    expect(normaliseVariableName('text/lg')).toBe('lg')
  })

  it('reduces a name that is only category words to an empty key', () => {
    expect(normaliseVariableName('size')).toBe('')
    expect(normaliseVariableName('line-height')).toBe('')
  })

  it('keeps distinct names distinct', () => {
    expect(normaliseVariableName('size/md')).not.toBe(normaliseVariableName('size/lg'))
    expect(normaliseVariableName('body-md')).not.toBe(normaliseVariableName('heading-md'))
  })
})

describe('pairSizesToLineHeights — priority order', () => {
  const sizes = [v('s1', 'size/sm', 14), v('s2', 'size/md', 16)]
  const lineHeights = [v('l1', 'leading/sm', 20), v('l2', 'leading/md', 24)]

  it('matches on normalised names', () => {
    const { steps, hasInferred } = pairSizesToLineHeights(sizes, lineHeights)
    expect(steps.map((s) => [s.sizeVar.id, s.lineHeightVar?.id, s.provenance])).toEqual([
      ['s1', 'l1', 'matched'],
      ['s2', 'l2', 'matched'],
    ])
    expect(hasInferred).toBe(false)
  })

  it('prefers a saved mapping over a name match', () => {
    // The user previously said size/sm pairs with leading/md. Honour it verbatim.
    const { steps } = pairSizesToLineHeights(sizes, lineHeights, { s1: 'l2' })
    const sm = steps.find((s) => s.sizeVar.id === 's1')
    expect(sm?.lineHeightVar?.id).toBe('l2')
    expect(sm?.provenance).toBe('saved')
  })

  it('survives a rename, because the mapping is keyed by variable ID', () => {
    const renamed = [v('s1', 'size/small', 14), v('s2', 'size/medium', 16)]
    const { steps } = pairSizesToLineHeights(renamed, lineHeights, { s1: 'l1', s2: 'l2' })
    expect(steps.every((s) => s.provenance === 'saved')).toBe(true)
    expect(steps.map((s) => s.lineHeightVar?.id)).toEqual(['l1', 'l2'])
  })

  it('ignores a saved mapping pointing at a variable that no longer exists', () => {
    const { steps } = pairSizesToLineHeights(sizes, lineHeights, { s1: 'deleted' })
    expect(steps.find((s) => s.sizeVar.id === 's1')?.provenance).toBe('matched')
  })

  it('falls back to ascending index order only for what is left', () => {
    const mixed = [v('s1', 'size/sm', 14), v('s2', 'oddball', 16)]
    const heights = [v('l1', 'leading/sm', 20), v('l2', 'totally-different', 24)]
    const { steps, hasInferred } = pairSizesToLineHeights(mixed, heights)
    expect(steps.find((s) => s.sizeVar.id === 's1')?.provenance).toBe('matched')
    const oddball = steps.find((s) => s.sizeVar.id === 's2')
    expect(oddball?.provenance).toBe('inferred')
    expect(oddball?.lineHeightVar?.id).toBe('l2')
    expect(hasInferred).toBe(true)
  })

  it('pairs by ascending value, not by input order, in the index fallback', () => {
    const unordered = [v('s1', 'a', 20), v('s2', 'b', 12), v('s3', 'c', 16)]
    const heights = [v('l1', 'x', 28), v('l2', 'y', 16), v('l3', 'z', 24)]
    const { steps } = pairSizesToLineHeights(unordered, heights)
    expect(steps.map((s) => [s.sizeVar.value, s.lineHeightVar?.value])).toEqual([
      [12, 16],
      [16, 24],
      [20, 28],
    ])
  })
})

describe('pairSizesToLineHeights — refusing to guess', () => {
  it('does not name-match when the normalised name is ambiguous on the size side', () => {
    // Both reduce to `md`; picking one would be a guess wearing a `matched` badge.
    const sizes = [v('s1', 'size/md', 16), v('s2', 'font-size/md', 17)]
    const lineHeights = [v('l1', 'leading/md', 24)]
    const { steps } = pairSizesToLineHeights(sizes, lineHeights)
    expect(steps.every((s) => s.provenance === 'inferred')).toBe(true)
  })

  it('does not name-match when the normalised name is ambiguous on the line-height side', () => {
    const sizes = [v('s1', 'size/md', 16)]
    const lineHeights = [v('l1', 'leading/md', 24), v('l2', 'line-height/md', 26)]
    const { steps } = pairSizesToLineHeights(sizes, lineHeights)
    expect(steps[0].provenance).toBe('inferred')
  })

  it('never matches two names that both reduce to nothing', () => {
    const sizes = [v('s1', 'size', 16)]
    const lineHeights = [v('l1', 'line-height', 24)]
    const { steps } = pairSizesToLineHeights(sizes, lineHeights)
    // Paired by index, but badged as the guess it is — not as a name match.
    expect(steps[0].provenance).toBe('inferred')
  })
})

describe('pairSizesToLineHeights — unbalanced lists', () => {
  it('leaves a size unpaired when line heights run out', () => {
    const sizes = [v('s1', 'a', 12), v('s2', 'b', 16)]
    const { steps } = pairSizesToLineHeights(sizes, [v('l1', 'x', 20)])
    expect(steps[1].lineHeightVar).toBeUndefined()
  })

  it('reports line heights nothing claimed', () => {
    const { unusedLineHeights } = pairSizesToLineHeights(
      [v('s1', 'size/md', 16)],
      [v('l1', 'leading/md', 24), v('l2', 'leading/lg', 28)],
    )
    expect(unusedLineHeights.map((v) => v.id)).toEqual(['l2'])
  })

  it('handles empty inputs', () => {
    expect(pairSizesToLineHeights([], []).steps).toEqual([])
    expect(pairSizesToLineHeights([], [v('l1', 'x', 20)]).unusedLineHeights).toHaveLength(1)
  })
})

describe('toScaleSteps', () => {
  it('uses the last path segment as the step name', () => {
    const result = pairSizesToLineHeights([v('s1', 'size/md', 16)], [v('l1', 'leading/md', 24)])
    expect(toScaleSteps(result)).toEqual([{ name: 'md', size: 16, lineHeight: 24 }])
  })

  it('falls back to the size when a line height is unresolved, so it looks wrong rather than plausible', () => {
    const result = pairSizesToLineHeights([v('s1', 'size/md', 16)], [])
    expect(toScaleSteps(result)).toEqual([{ name: 'md', size: 16, lineHeight: 16 }])
  })
})

describe('toSavedPairing', () => {
  it('round-trips through the saved mapping so guesswork happens at most once', () => {
    const sizes = [v('s1', 'alpha', 14), v('s2', 'beta', 16)]
    const heights = [v('l1', 'gamma', 20), v('l2', 'delta', 24)]

    const first = pairSizesToLineHeights(sizes, heights)
    expect(first.hasInferred).toBe(true)

    const second = pairSizesToLineHeights(sizes, heights, toSavedPairing(first.steps))
    expect(second.hasInferred).toBe(false)
    expect(second.steps.every((s) => s.provenance === 'saved')).toBe(true)
    expect(second.steps.map((s) => s.lineHeightVar?.id)).toEqual(
      first.steps.map((s) => s.lineHeightVar?.id),
    )
  })

  it('omits steps that have no line height', () => {
    const result = pairSizesToLineHeights([v('s1', 'a', 16)], [])
    expect(toSavedPairing(result.steps)).toEqual({})
  })
})
