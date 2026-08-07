import { describe, expect, it } from 'vitest'
import { PRESETS, formatName, formatNames, normaliseStyleName, parsePattern, stepLabel } from './naming'
import { buildCandidates } from './combinations'
import type { ParsedPattern } from './naming'
import type { ScaleStep, StyleCandidate } from './types'

function parsed(pattern: string): ParsedPattern {
  const result = parsePattern(pattern)
  if ('errors' in result) throw new Error(`expected a valid pattern, got: ${JSON.stringify(result.errors)}`)
  return result
}

function candidate(overrides: Partial<StyleCandidate> = {}): StyleCandidate {
  const step: ScaleStep = { id: 'xs', name: 'xs', size: 12, lineHeightPercent: 133 }
  return { key: 'k', family: 'Inter', weight: 'Regular', step, stepIndex: 0, ...overrides }
}

describe('parsePattern', () => {
  it('accepts every SPEC §3 preset', () => {
    for (const preset of PRESETS) {
      expect(parsePattern(preset.pattern)).not.toHaveProperty('errors')
    }
  })

  it('rejects an unknown token instead of emitting an empty segment', () => {
    const result = parsePattern('{family}/{wieght}/{step}')
    expect(result).toHaveProperty('errors')
    if (!('errors' in result)) return
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].message).toContain('wieght')
    expect(result.errors[0].index).toBe('{family}/'.length)
  })

  it('rejects an unknown filter', () => {
    const result = parsePattern('{family|titlecase}')
    expect(result).toHaveProperty('errors')
    if (!('errors' in result)) return
    expect(result.errors[0].message).toContain('titlecase')
  })

  it('rejects an empty placeholder', () => {
    const result = parsePattern('{}')
    expect(result).toHaveProperty('errors')
    if (!('errors' in result)) return
    expect(result.errors[0].message).toBe('Empty placeholder')
  })

  it('rejects more than one filter on a token', () => {
    const result = parsePattern('{family|lower|upper}')
    expect(result).toHaveProperty('errors')
  })

  it('rejects an unmatched brace', () => {
    const result = parsePattern('{family}/{weight')
    expect(result).toHaveProperty('errors')
    if (!('errors' in result)) return
    expect(result.errors[0].message).toBe('Unmatched brace')
  })

  it('reports every problem at once, not just the first', () => {
    const result = parsePattern('{nope}/{alsoNope}')
    expect(result).toHaveProperty('errors')
    if (!('errors' in result)) return
    expect(result.errors).toHaveLength(2)
  })

  it('tolerates whitespace inside a placeholder', () => {
    expect(formatName(parsed('{ family | lower }'), candidate())).toBe('inter')
  })
})

describe('formatName', () => {
  it('renders the SPEC §3 preset examples', () => {
    const c = candidate({ step: { id: 'x', name: undefined, size: 14, lineHeightPercent: 143 } })
    expect(formatName(parsed('{family}/{weight}/{step}'), c)).toBe('Inter/Regular/14')
    expect(formatName(parsed('{weight} {step}'), c)).toBe('Regular 14')
    expect(formatName(parsed('Typography/{family}/{weight}/{step}'), c)).toBe('Typography/Inter/Regular/14')
  })

  it('applies case filters', () => {
    const c = candidate({ step: { id: 'xs', name: 'xs', size: 12, lineHeightPercent: 133 } })
    expect(formatName(parsed('{family|lower}'), c)).toBe('inter')
    expect(formatName(parsed('{step|upper}'), c)).toBe('XS')
    expect(formatName(parsed('{step|capitalize}'), c)).toBe('Xs')
  })

  it('exposes size and lineHeight separately from step', () => {
    const c = candidate({ step: { id: 'md', name: 'md', size: 16, lineHeightPercent: 150 } })
    expect(formatName(parsed('{step} {size}/{lineHeight}'), c)).toBe('md 16/150')
  })

  it('renders a step left on automatic line height as "auto"', () => {
    const c = candidate({ step: { id: 'md', name: 'md', size: 16 } })
    expect(formatName(parsed('{size}/{lineHeight}'), c)).toBe('16/auto')
  })

  it('keeps a slash inside a step name so it nests as a folder', () => {
    const c = candidate({ step: { id: 'Heading/H4', name: 'Heading/H4', size: 20, lineHeightPercent: 140 } })
    expect(formatName(parsed('{family}/{step}'), c)).toBe('Inter/Heading/H4')
  })
})

describe('stepLabel', () => {
  it('falls back to the size when no name is given', () => {
    expect(stepLabel({ id: 'x', size: 14, lineHeightPercent: 143 })).toBe('14')
  })

  it('falls back to the size when the name is only whitespace', () => {
    expect(stepLabel({ id: '   ', name: '   ', size: 14, lineHeightPercent: 143 })).toBe('14')
  })

  it('prefers the name when present', () => {
    expect(stepLabel({ id: 'sm', name: 'sm', size: 14, lineHeightPercent: 143 })).toBe('sm')
  })
})

describe('normaliseStyleName', () => {
  it('collapses empty path segments rather than creating a nameless folder', () => {
    expect(normaliseStyleName('Inter//14')).toBe('Inter/14')
    expect(normaliseStyleName('/Inter/14/')).toBe('Inter/14')
  })

  it('trims whitespace around each segment', () => {
    expect(normaliseStyleName('Inter / Regular / 14')).toBe('Inter/Regular/14')
  })
})

describe('formatNames', () => {
  it('names a full token set, one per combination', () => {
    const names = formatNames(
      parsed('{family}/{weight}/{step}'),
      buildCandidates({
        families: ['Inter'],
        weights: ['Regular', 'Bold'],
        scale: [
          { id: 'xs', name: 'xs', size: 12, lineHeightPercent: 133 },
          { id: 'sm', name: 'sm', size: 14, lineHeightPercent: 143 },
        ],
      }),
    )
    expect(names).toEqual(['Inter/Regular/xs', 'Inter/Regular/sm', 'Inter/Bold/xs', 'Inter/Bold/sm'])
  })
})
