import { describe, expect, it } from 'vitest'
import { classifyVariables, pairVariables, stringValues, type VariableRow } from './variables'

function row(overrides: Partial<VariableRow> & Pick<VariableRow, 'id' | 'name' | 'value'>): VariableRow {
  return {
    resolvedType: typeof overrides.value === 'number' ? 'FLOAT' : 'STRING',
    collectionId: 'c1',
    collectionName: 'Primitives',
    ...overrides,
  }
}

describe('classifyVariables', () => {
  it('reads line height before size, so "line-height" is not caught by the size rules', () => {
    const rows = [
      row({ id: '1', name: 'font-size/md', value: 16 }),
      row({ id: '2', name: 'line-height/md', value: 24 }),
      row({ id: '3', name: 'leading/lg', value: 28 }),
      row({ id: '4', name: 'lineHeight/sm', value: 20 }),
    ]
    const { roles } = classifyVariables(rows)
    expect(roles).toEqual({ '1': 'size', '2': 'lineHeight', '3': 'lineHeight', '4': 'lineHeight' })
  })

  it('separates families from weights', () => {
    const rows = [
      row({ id: '1', name: 'font-family/sans', value: 'Inter' }),
      row({ id: '2', name: 'font-weight/bold', value: 'Bold' }),
      row({ id: '3', name: 'typeface/display', value: 'Poppins' }),
      row({ id: '4', name: 'text-style/regular', value: 'Regular' }),
    ]
    const { roles } = classifyVariables(rows)
    expect(roles).toEqual({ '1': 'family', '2': 'weight', '3': 'family', '4': 'weight' })
  })

  it('leaves an ambiguous variable unassigned rather than guessing a bucket', () => {
    const rows = [
      row({ id: '1', name: 'spacing/md', value: 16 }),
      row({ id: '2', name: 'brand/primary', value: 'Whatever' }),
    ]
    const { roles } = classifyVariables(rows)
    expect(roles).toEqual({ '1': 'unassigned', '2': 'unassigned' })
  })

  it('uses the collection name as evidence too', () => {
    const rows = [row({ id: '1', name: 'md', value: 16, collectionName: 'Font Size' })]
    expect(classifyVariables(rows).roles['1']).toBe('size')
  })

  it('splits rows by type for the pickers', () => {
    const rows = [row({ id: '1', name: 'a', value: 16 }), row({ id: '2', name: 'b', value: 'Inter' })]
    const { strings, numbers } = classifyVariables(rows)
    expect(strings.map((r) => r.id)).toEqual(['2'])
    expect(numbers.map((r) => r.id)).toEqual(['1'])
  })
})

describe('stringValues', () => {
  it('trims, drops blanks, and deduplicates', () => {
    const rows = [
      row({ id: '1', name: 'a', value: ' Inter ' }),
      row({ id: '2', name: 'b', value: 'Inter' }),
      row({ id: '3', name: 'c', value: '  ' }),
      row({ id: '4', name: 'd', value: 'Poppins' }),
    ]
    expect(stringValues(rows)).toEqual(['Inter', 'Poppins'])
  })
})

describe('pairVariables', () => {
  it('pairs only the variables the user assigned to size and line height', () => {
    const rows = [
      row({ id: 's1', name: 'font-size/sm', value: 14 }),
      row({ id: 's2', name: 'font-size/md', value: 16 }),
      row({ id: 'l1', name: 'line-height/sm', value: 20 }),
      row({ id: 'l2', name: 'line-height/md', value: 24 }),
      row({ id: 'x', name: 'spacing/md', value: 8 }),
    ]
    const { roles } = classifyVariables(rows)
    const result = pairVariables(rows, roles, {})

    expect(result.steps.map((s) => [s.sizeVar.value, s.lineHeightVar?.value, s.provenance])).toEqual([
      [14, 20, 'matched'],
      [16, 24, 'matched'],
    ])
    // The unassigned spacing variable never enters the scale.
    expect(result.steps.some((s) => s.sizeVar.id === 'x')).toBe(false)
  })

  it('honours a saved mapping over the name match', () => {
    const rows = [
      row({ id: 's1', name: 'font-size/sm', value: 14 }),
      row({ id: 'l1', name: 'line-height/sm', value: 20 }),
      row({ id: 'l2', name: 'line-height/lg', value: 32 }),
    ]
    const { roles } = classifyVariables(rows)
    const result = pairVariables(rows, roles, { s1: 'l2' })
    expect(result.steps[0].provenance).toBe('saved')
    expect(result.steps[0].lineHeightVar?.value).toBe(32)
  })
})
