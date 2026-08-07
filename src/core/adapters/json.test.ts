import { describe, expect, it } from 'vitest'
import { importJson, isJsonImportFailure, type JsonImportSuccess } from './json'
import { parseDimension, parseLineHeightPercent, toFontFamily, toFontStyleName } from './json-common'
import { commonPathPrefix } from './json-common'

function ok(text: string): JsonImportSuccess {
  const result = importJson(text)
  if (isJsonImportFailure(result)) {
    throw new Error(`expected success, got: ${JSON.stringify(result.errors)}`)
  }
  return result
}

function fail(text: string) {
  const result = importJson(text)
  if (!isJsonImportFailure(result)) throw new Error('expected failure')
  return result.errors
}

describe('parseDimension', () => {
  it('reads every spelling the two formats produce', () => {
    expect(parseDimension(16)).toBe(16)
    expect(parseDimension('16px')).toBe(16)
    expect(parseDimension('16')).toBe(16)
    expect(parseDimension(' 16 px ')).toBe(16)
    expect(parseDimension({ value: 16, unit: 'px' })).toBe(16)
  })

  it('converts rem at the 16px browser default', () => {
    expect(parseDimension('1.5rem')).toBe(24)
    expect(parseDimension({ value: 2, unit: 'rem' })).toBe(32)
  })

  it('returns undefined for anything it cannot read', () => {
    expect(parseDimension('large')).toBeUndefined()
    expect(parseDimension(null)).toBeUndefined()
    expect(parseDimension({})).toBeUndefined()
    expect(parseDimension(Number.NaN)).toBeUndefined()
  })
})

describe('parseLineHeightPercent', () => {
  it('reads a bare number under 4 as a multiplier', () => {
    expect(parseLineHeightPercent(1.5, 16)).toBe(150)
    expect(parseLineHeightPercent('1.5', 16)).toBe(150)
  })

  it('reads an explicit percentage as itself', () => {
    expect(parseLineHeightPercent('150%', 16)).toBe(150)
    expect(parseLineHeightPercent('120 %', 20)).toBe(120)
  })

  it('converts an absolute length against the size it sits on', () => {
    expect(parseLineHeightPercent('24px', 16)).toBe(150)
    expect(parseLineHeightPercent({ value: 24, unit: 'px' }, 16)).toBe(150)
    expect(parseLineHeightPercent(24, 16)).toBe(150)
  })

  it('returns undefined when there is nothing to read', () => {
    expect(parseLineHeightPercent(undefined, 16)).toBeUndefined()
    expect(parseLineHeightPercent('normal', 16)).toBeUndefined()
  })

  it('returns undefined rather than dividing by a missing size', () => {
    expect(parseLineHeightPercent('24px', 0)).toBeUndefined()
  })
})

describe('toFontStyleName', () => {
  it('maps numeric weights to Figma style names', () => {
    expect(toFontStyleName(400)).toBe('Regular')
    expect(toFontStyleName(700)).toBe('Bold')
    expect(toFontStyleName('600')).toBe('SemiBold')
  })

  it('maps keyword weights, ignoring separators and case', () => {
    expect(toFontStyleName('regular')).toBe('Regular')
    expect(toFontStyleName('semi-bold')).toBe('SemiBold')
    expect(toFontStyleName('Extra Light')).toBe('ExtraLight')
  })

  it('passes an unrecognised style through instead of snapping to a near weight', () => {
    // Figma style names are open-ended; substituting here would be a silent lie.
    expect(toFontStyleName('Condensed Bold')).toBe('Condensed Bold')
    expect(toFontStyleName('Oblique')).toBe('Oblique')
    expect(toFontStyleName(450)).toBe('450')
  })
})

describe('toFontFamily', () => {
  it('takes the first entry of a font stack, since Figma needs exactly one', () => {
    expect(toFontFamily(['Inter', 'Helvetica', 'sans-serif'])).toBe('Inter')
    expect(toFontFamily('Inter')).toBe('Inter')
  })
})

describe('commonPathPrefix', () => {
  it('finds the shared prefix without consuming a name', () => {
    expect(commonPathPrefix(['typography.heading.h4', 'typography.body.md'])).toEqual(['typography'])
    expect(commonPathPrefix(['a.b.c', 'a.b.d'])).toEqual(['a', 'b'])
  })

  it('never consumes the only segment of a path', () => {
    expect(commonPathPrefix(['body', 'heading'])).toEqual([])
    expect(commonPathPrefix(['a.b'])).toEqual(['a'])
  })
})

describe('importJson — DTCG composite tokens', () => {
  const file = JSON.stringify({
    font: {
      family: { sans: { $type: 'fontFamily', $value: 'Inter' } },
      weight: {
        regular: { $type: 'fontWeight', $value: 400 },
        bold: { $type: 'fontWeight', $value: 700 },
      },
      size: {
        $type: 'dimension',
        sm: { $value: '14px' },
        md: { $value: '16px' },
      },
      lineHeight: {
        $type: 'dimension',
        sm: { $value: '20px' },
        md: { $value: '24px' },
      },
    },
    typography: {
      body: {
        sm: {
          $type: 'typography',
          $value: {
            fontFamily: '{font.family.sans}',
            fontWeight: '{font.weight.regular}',
            fontSize: '{font.size.sm}',
            lineHeight: '{font.lineHeight.sm}',
          },
        },
        md: {
          $type: 'typography',
          $value: {
            fontFamily: '{font.family.sans}',
            fontWeight: '{font.weight.bold}',
            fontSize: '{font.size.md}',
            lineHeight: '{font.lineHeight.md}',
          },
        },
      },
    },
  })

  it('detects the format and resolves aliases', () => {
    const { format, tokens, warnings } = ok(file)
    expect(format).toBe('dtcg')
    expect(warnings).toEqual([])
    expect(tokens.families).toEqual(['Inter'])
    expect(tokens.weights).toEqual(['Regular', 'Bold'])
  })

  it('takes the size and line height that the composite says belong together', () => {
    const { tokens } = ok(file)
    // Every token sits under typography.body, so that whole prefix is noise.
    expect(tokens.scale).toEqual([
      { id: 'typography.body.sm', name: 'sm', size: 14, lineHeightPercent: 142.86 },
      { id: 'typography.body.md', name: 'md', size: 16, lineHeightPercent: 150 },
    ])
  })

  it('keeps the part of the path that distinguishes steps, as Figma folders', () => {
    const grouped = JSON.stringify({
      typography: {
        body: {
          md: {
            $type: 'typography',
            $value: { fontFamily: 'Inter', fontWeight: 400, fontSize: '16px', lineHeight: '24px' },
          },
        },
        heading: {
          h4: {
            $type: 'typography',
            $value: { fontFamily: 'Inter', fontWeight: 700, fontSize: '20px', lineHeight: '28px' },
          },
        },
      },
    })
    expect(ok(grouped).tokens.scale.map((step) => step.name)).toEqual(['body/md', 'heading/h4'])
  })

  it('inherits $type from the enclosing group', () => {
    // font.size.sm declares no $type of its own.
    expect(ok(file).tokens.scale[0].size).toBe(14)
  })

  it('collapses composites that differ only by family or weight into one step', () => {
    const twoFamilies = JSON.stringify({
      type: {
        a: {
          $type: 'typography',
          $value: { fontFamily: 'Inter', fontWeight: 400, fontSize: '16px', lineHeight: '24px' },
        },
        b: {
          $type: 'typography',
          $value: { fontFamily: 'Poppins', fontWeight: 700, fontSize: '16px', lineHeight: '24px' },
        },
      },
    })
    const { tokens } = ok(twoFamilies)
    expect(tokens.families).toEqual(['Inter', 'Poppins'])
    expect(tokens.weights).toEqual(['Regular', 'Bold'])
    expect(tokens.scale).toHaveLength(1)
  })
})

describe('importJson — DTCG primitives only', () => {
  it('matches loose primitives by name', () => {
    const file = JSON.stringify({
      fontFamily: { sans: { $type: 'fontFamily', $value: 'Inter' } },
      fontWeight: { regular: { $type: 'fontWeight', $value: 'Regular' } },
      fontSize: { $type: 'dimension', sm: { $value: '14px' }, md: { $value: '16px' } },
      lineHeight: { $type: 'dimension', sm: { $value: '20px' }, md: { $value: '24px' } },
    })
    const { tokens, warnings } = ok(file)
    expect(tokens.scale).toEqual([
      { id: 'fontSize.sm', name: 'sm', size: 14, lineHeightPercent: 142.86 },
      { id: 'fontSize.md', name: 'md', size: 16, lineHeightPercent: 150 },
    ])
    expect(warnings).toEqual([])
  })

  it('leaves a size on auto when no leading token shares its name', () => {
    // Pairing these by sorted order is exactly what used to produce a 14px step
    // on 32px leading. Auto is the honest answer when the file never said.
    const file = JSON.stringify({
      fontSize: { $type: 'dimension', alpha: { $value: '14px' }, beta: { $value: '16px' } },
      lineHeight: { $type: 'dimension', gamma: { $value: '20px' }, delta: { $value: '24px' } },
    })
    const { tokens } = ok(file)
    expect(tokens.scale.every((step) => step.lineHeightPercent === undefined)).toBe(true)
  })
})

describe('importJson — Tokens Studio', () => {
  const file = JSON.stringify({
    $metadata: { tokenSetOrder: ['global'] },
    global: {
      fontSize: { md: { value: '16', type: 'fontSizes' } },
      lineHeight: { md: { value: '24', type: 'lineHeights' } },
      typography: {
        body: {
          value: {
            fontFamily: 'Inter',
            fontWeight: 'Medium',
            fontSize: '{fontSize.md}',
            lineHeight: '{lineHeight.md}',
            letterSpacing: '0.5',
          },
          type: 'typography',
        },
      },
    },
  })

  it('detects the format and drops the token-set layer from paths', () => {
    const { format, tokens } = ok(file)
    expect(format).toBe('tokens-studio')
    expect(tokens.families).toEqual(['Inter'])
    expect(tokens.weights).toEqual(['Medium'])
    expect(tokens.scale).toEqual([
      { id: 'typography.body', name: 'body', size: 16, lineHeightPercent: 150, letterSpacing: 0.5 },
    ])
  })

  it('ignores $metadata and $themes', () => {
    expect(ok(file).tokens.scale).toHaveLength(1)
  })
})

describe('importJson — failures name the offending path', () => {
  it('rejects malformed JSON', () => {
    expect(fail('{ not json')[0].message).toContain('Not valid JSON')
  })

  it('rejects an empty document', () => {
    expect(fail('')[0].message).toBe('Nothing to import')
  })

  it('rejects a file in neither format', () => {
    expect(fail(JSON.stringify({ colors: { red: '#f00' } }))[0].message).toContain('Unrecognised')
  })

  it('rejects a token file with no sizes', () => {
    const file = JSON.stringify({ fontFamily: { sans: { $type: 'fontFamily', $value: 'Inter' } } })
    expect(fail(file)[0].message).toContain('No font sizes')
  })

  it('reports the path that used an unresolvable reference, not the missing one', () => {
    const file = JSON.stringify({
      typography: {
        body: {
          $type: 'typography',
          $value: { fontFamily: 'Inter', fontSize: '16px', lineHeight: '{nope.missing}' },
        },
      },
    })
    const { warnings } = ok(file)
    expect(warnings[0].path).toBe('typography.body')
    expect(warnings[0].message).toContain('{nope.missing}')
  })

  it('survives a circular reference instead of hanging', () => {
    const file = JSON.stringify({
      a: { $type: 'dimension', $value: '{b}' },
      b: { $type: 'dimension', $value: '{a}' },
      fontSize: { md: { $type: 'dimension', $value: '16px' } },
    })
    const { warnings } = ok(file)
    expect(warnings.some((w) => w.message.includes('Circular'))).toBe(true)
  })
})
