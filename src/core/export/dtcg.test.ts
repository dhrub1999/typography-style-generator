import { describe, expect, it } from 'vitest'
import { importJson, isJsonImportFailure } from '../adapters/json'
import { buildDtcg, exportToDtcg } from './dtcg'
import type { TokenSet } from '../types'

function roundTrip(tokens: TokenSet): TokenSet {
  const result = importJson(exportToDtcg(tokens))
  if (isJsonImportFailure(result)) {
    throw new Error(`re-import failed: ${JSON.stringify(result.errors)}`)
  }
  return result.tokens
}

describe('exportToDtcg', () => {
  it('emits primitives rather than the family × weight × step product', () => {
    const document = buildDtcg({
      families: ['Inter', 'Poppins'],
      weights: ['Regular', 'Bold'],
      scale: [
        { name: 'sm', size: 14, lineHeight: 20 },
        { name: 'md', size: 16, lineHeight: 24 },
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
      lineHeight: {
        sm: { $type: 'dimension', $value: '20px' },
        md: { $type: 'dimension', $value: '24px' },
      },
    })
  })

  it('emits valid JSON', () => {
    const text = exportToDtcg({ families: ['Inter'], weights: ['Bold'], scale: [{ size: 16, lineHeight: 24 }] })
    expect(() => JSON.parse(text)).not.toThrow()
  })

  it('nests a slashed step name as a group, so folders survive', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ name: 'Heading/H4', size: 20, lineHeight: 28 }],
    })
    expect(document.fontSize).toEqual({ heading: { h4: { $type: 'dimension', $value: '20px' } } })
  })

  it('disambiguates steps that slug to the same key', () => {
    const document = buildDtcg({
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { name: 'Body MD', size: 16, lineHeight: 24 },
        { name: 'body-md', size: 18, lineHeight: 26 },
      ],
    })
    expect(Object.keys(document.fontSize as object)).toEqual(['body-md', 'body-md-2'])
  })

  it('falls back to the size when a step has no name', () => {
    const document = buildDtcg({ families: ['Inter'], weights: ['Bold'], scale: [{ size: 16, lineHeight: 24 }] })
    expect(document.fontSize).toEqual({ '16': { $type: 'dimension', $value: '16px' } })
  })

  it('omits letterSpacing entirely when no step defines it', () => {
    const document = buildDtcg({ families: ['Inter'], weights: ['Bold'], scale: [{ size: 16, lineHeight: 24 }] })
    expect(document.letterSpacing).toBeUndefined()
  })
})

describe('round trip', () => {
  it('is lossless for a full token set', () => {
    const tokens: TokenSet = {
      families: ['Inter', 'Poppins'],
      weights: ['Regular', 'Medium', 'Bold'],
      scale: [
        { name: 'xs', size: 12, lineHeight: 16 },
        { name: 'sm', size: 14, lineHeight: 20 },
        { name: 'md', size: 16, lineHeight: 24 },
        { name: 'lg', size: 20, lineHeight: 28 },
      ],
    }
    expect(roundTrip(tokens)).toEqual(tokens)
  })

  it('pairs by name on re-import rather than falling back to index order', () => {
    // Sizes ascend while their line heights do not, so an index-order fallback
    // would visibly scramble the pairs.
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Regular'],
      scale: [
        { name: 'a', size: 12, lineHeight: 40 },
        { name: 'b', size: 16, lineHeight: 20 },
        { name: 'c', size: 20, lineHeight: 30 },
      ],
    }
    expect(roundTrip(tokens)).toEqual(tokens)
  })

  it('preserves letter spacing', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ name: 'caps', size: 12, lineHeight: 16, letterSpacing: 0.5 }],
    }
    expect(roundTrip(tokens)).toEqual(tokens)
  })

  it('preserves folder nesting in a step name', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { name: 'body/md', size: 16, lineHeight: 24 },
        { name: 'heading/h4', size: 20, lineHeight: 28 },
      ],
    }
    expect(roundTrip(tokens)).toEqual(tokens)
  })

  it('normalises the scale to ascending size, which reorders an unsorted input', () => {
    const unsorted: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [
        { name: 'lg', size: 20, lineHeight: 28 },
        { name: 'sm', size: 14, lineHeight: 20 },
      ],
    }
    expect(roundTrip(unsorted).scale.map((step) => step.name)).toEqual(['sm', 'lg'])
  })

  it('treats zero letter spacing as absent on both sides', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ name: 'md', size: 16, lineHeight: 24, letterSpacing: 0 }],
    }
    expect(roundTrip(tokens).scale[0].letterSpacing).toBeUndefined()
  })

  it('does not carry textTransform or paragraphSpacing, which DTCG cannot model', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Bold'],
      scale: [{ name: 'md', size: 16, lineHeight: 24, textTransform: 'uppercase', paragraphSpacing: 8 }],
    }
    const step = roundTrip(tokens).scale[0]
    expect(step.textTransform).toBeUndefined()
    expect(step.paragraphSpacing).toBeUndefined()
  })

  it('survives a second trip unchanged', () => {
    const tokens: TokenSet = {
      families: ['Inter'],
      weights: ['Regular'],
      scale: [{ name: 'md', size: 16, lineHeight: 24 }],
    }
    expect(roundTrip(roundTrip(tokens))).toEqual(tokens)
  })
})
