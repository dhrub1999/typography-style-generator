import { describe, expect, it } from 'vitest'
import { classifyVariables, stringValues, variableScale, type VariableRow } from './variables'

function row(overrides: Partial<VariableRow> & Pick<VariableRow, 'id' | 'name' | 'value'>): VariableRow {
  return {
    resolvedType: typeof overrides.value === 'number' ? 'FLOAT' : 'STRING',
    collectionId: 'c1',
    collectionName: 'Primitives',
    ...overrides,
  }
}

describe('classifyVariables', () => {
  it('keeps leading tokens out of the size bucket', () => {
    const rows = [
      row({ id: '1', name: 'font-size/md', value: 16 }),
      row({ id: '2', name: 'line-height/md', value: 24 }),
      row({ id: '3', name: 'leading/lg', value: 28 }),
      row({ id: '4', name: 'lineHeight/sm', value: 20 }),
    ]
    const { roles } = classifyVariables(rows)
    // Leading is recognised only in order to exclude it: line height is a
    // percentage now, and a 24px leading token read as a size would put a
    // phantom step in the scale.
    expect(roles).toEqual({ '1': 'size', '2': 'unassigned', '3': 'unassigned', '4': 'unassigned' })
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

describe('variableScale', () => {
  it('builds the scale from the size variables alone, ascending', () => {
    const rows = [
      row({ id: 's2', name: 'font-size/md', value: 16 }),
      row({ id: 's1', name: 'font-size/sm', value: 14 }),
      row({ id: 'x', name: 'spacing/md', value: 8 }),
    ]
    const { roles } = classifyVariables(rows)
    expect(variableScale(rows, roles)).toEqual([
      { id: 's1', name: 'sm', size: 14 },
      { id: 's2', name: 'md', size: 16 },
    ])
  })

  it('leaves every step on automatic line height', () => {
    const rows = [row({ id: 's1', name: 'font-size/md', value: 16 })]
    const { roles } = classifyVariables(rows)
    expect(variableScale(rows, roles)[0].lineHeightPercent).toBeUndefined()
  })

  it('uses the variable id as the step id, so a rename cannot break a reference', () => {
    const rows = [row({ id: 's1', name: 'fonts/font-sizes/base-sm', value: 14 })]
    const { roles } = classifyVariables(rows)
    const [step] = variableScale(rows, roles)
    expect(step.id).toBe('s1')
    expect(step.name).toBe('base-sm')
  })

  it('keeps a leading variable out of the scale', () => {
    // A line-height token is a number that looks exactly like a size; letting it
    // through would put a 24px step in the scale.
    const rows = [
      row({ id: 's1', name: 'font-size/md', value: 16 }),
      row({ id: 'l1', name: 'line-height/md', value: 24 }),
    ]
    const { roles } = classifyVariables(rows)
    expect(variableScale(rows, roles).map((step) => step.id)).toEqual(['s1'])
  })
})
