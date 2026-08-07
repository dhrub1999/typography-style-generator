import { describe, expect, it } from 'vitest'
import { importJson, isJsonImportFailure } from '../adapters/json'
import { buildDtcg, exportToDtcg } from './dtcg'
import type { TokenSet } from '../types'

/**
 * Round trips compare *values*, not ids. A step's id is where it came from —
 * a variable id, a token path — and re-importing legitimately re-derives it.
 */
function roundTrip(tokens: TokenSet): TokenSet {
  const result = importJson(exportToDtcg(tokens))
  if (isJsonImportFailure(result)) {
    throw new Error(`re-import failed: ${JSON.stringify(result.errors)}`)
  }
  return stripIds(result.tokens)
}

function stripIds(tokens: TokenSet): TokenSet {
  return {
    ...tokens,
    scale: tokens.scale.map((step) => {
      const copy = { ...step }
      delete (copy as Partial<typeof copy>).id
      return copy
    }),
  }
}

function expectRoundTrip(tokens: TokenSet) {
  expect(roundTrip(tokens)).toEqual(stripIds(tokens))
}

describe('exportToDtcg', () => {
  it('emits primitives rather than the family × weight × step product', () => {
    const document = buildDtcg({
      families: ['Inter', 'Poppins'],
      weights: ['Regular', 'Bold'],
      scale: [
        { id: 'sm', name: 'sm', size: 14, lineHeightPercent: 143 },
        { id: 'md', name: 'md', size: 16, lineHeightPercent: 150 },
      ],
    })
    expect(document).toEqual({
      fontFamily: {
        inter: { $type: 'fontFamily', $value: 'Inter' },
        poppins: { $type: 'fontFamily', $value: 'Poppins' },
      },
      fontWeight: {
        regular: { $type: 'fontWeight', $value: 'Regular' },
        bold: { $type: 'fontWeight', $value: 'Bold' },
      },
      fontSize: {
        sm: { $type: 'dimension', $value: '14px' },
        md: { $type: 'dimension', $value: '16px' },
      },
      // DTCG's unitless multiplier, which is what the spec types lineHeight as.
      lineHeight: {
        sm: { $type: 'number', $value: 1.43 },
        md: { $type: 'number', $value: 1.5 },
      },
    })
  })

  it('omits lineHeight entirely when every step is on auto', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'md', name: 'md', size: 16 }],
    })
    expect(document.lineHeight).toBeUndefined()
    expect(document.fontSize).toEqual({ md: { $type: 'dimension', $value: '16px' } })
  })

  it('emits valid JSON', () => {
    const text = exportToDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'x', size: 16, lineHeightPercent: 150 }],
    })
    expect(() => JSON.parse(text)).not.toThrow()
  })

  it('nests a slashed step name as a group, so folders survive', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'h4', name: 'Heading/H4', size: 20, lineHeightPercent: 140 }],
    })
    expect(document.fontSize).toEqual({ heading: { h4: { $type: 'dimension', $value: '20px' } } })
  })

  it('disambiguates steps that slug to the same key', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { id: 'a', name: 'Body MD', size: 16 },
        { id: 'b', name: 'body-md', size: 18 },
      ],
    })
    expect(Object.keys(document.fontSize as object)).toEqual(['body-md', 'body-md-2'])
  })

  it('falls back to the size when a step has no name', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'x', size: 16 }],
    })
    expect(document.fontSize).toEqual({ '16': { $type: 'dimension', $value: '16px' } })
  })

  it('omits letterSpacing entirely when no step defines it', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'x', size: 16 }],
    })
    expect(document.letterSpacing).toBeUndefined()
  })
})

describe('round trip', () => {
  it('is lossless for a full token set', () => {
    expectRoundTrip({
      families: ['Inter', 'Poppins'],
      weights: ['Regular', 'Medium', 'Bold'],
      scale: [
        { id: 'xs', name: 'xs', size: 12, lineHeightPercent: 133 },
        { id: 'sm', name: 'sm', size: 14, lineHeightPercent: 143 },
        { id: 'md', name: 'md', size: 16, lineHeightPercent: 150 },
        { id: 'lg', name: 'lg', size: 20, lineHeightPercent: 140 },
      ],
    })
  })

  it('keeps a step on auto rather than inventing a percentage for it', () => {
    expectRoundTrip({
      families: ['Inter'],
      weights: ['Regular'],
      scale: [
        { id: 'a', name: 'a', size: 16 },
        { id: 'b', name: 'b', size: 32, lineHeightPercent: 120 },
      ],
    })
  })

  it('matches line height to size by name, not by position', () => {
    // Sizes ascend while their leading does not, so pairing by order would
    // visibly scramble them.
    expectRoundTrip({
      families: ['Inter'],
      weights: ['Regular'],
      scale: [
        { id: 'a', name: 'a', size: 12, lineHeightPercent: 300 },
        { id: 'b', name: 'b', size: 16, lineHeightPercent: 125 },
        { id: 'c', name: 'c', size: 20, lineHeightPercent: 150 },
      ],
    })
  })

  it('preserves letter spacing', () => {
    expectRoundTrip({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'caps', name: 'caps', size: 12, lineHeightPercent: 133, letterSpacing: 0.5 }],
    })
  })

  it('preserves folder nesting in a step name', () => {
    expectRoundTrip({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { id: 'a', name: 'body/md', size: 16, lineHeightPercent: 150 },
        { id: 'b', name: 'heading/h4', size: 20, lineHeightPercent: 140 },
      ],
    })
  })

  it('normalises the scale to ascending size, which reorders an unsorted input', () => {
    const unsorted: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { id: 'lg', name: 'lg', size: 20 },
        { id: 'sm', name: 'sm', size: 14 },
      ],
    }
    expect(roundTrip(unsorted).scale.map((step) => step.name)).toEqual(['sm', 'lg'])
  })

  it('treats zero letter spacing as absent on both sides', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ id: 'md', name: 'md', size: 16, letterSpacing: 0 }],
    }
    expect(roundTrip(tokens).scale[0].letterSpacing).toBeUndefined()
  })

  it('does not carry textTransform or paragraphSpacing, which DTCG cannot model', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { id: 'md', name: 'md', size: 16, textTransform: 'uppercase', paragraphSpacing: 8 },
      ],
    }
    const step = roundTrip(tokens).scale[0]
    expect(step.textTransform).toBeUndefined()
    expect(step.paragraphSpacing).toBeUndefined()
  })

  it('survives a second trip unchanged', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Regular'],
      scale: [{ id: 'md', name: 'md', size: 16, lineHeightPercent: 150 }],
    }
    expect(roundTrip(roundTrip(tokens) as TokenSet)).toEqual(stripIds(tokens))
  })
})
