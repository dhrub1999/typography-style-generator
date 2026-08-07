import { describe, expect, it } from 'vitest'
import {
  buildBindingIndex,
  classifyVariables,
  variableScale,
  type VariableRow,
} from './adapters/variables'
import { bindingsFor, boundFields } from './bindings'
import { resolveStyles } from './resolve'
import { parsePattern, type ParsedPattern } from './naming'

function parsed(pattern: string): ParsedPattern {
  const result = parsePattern(pattern)
  if ('errors' in result) throw new Error('expected a valid pattern')
  return result
}

const rows: VariableRow[] = [
  { id: 'f1', name: 'font-family/sans', resolvedType: 'STRING', collectionId: 'c', collectionName: 'P', value: 'Inter' },
  { id: 'w1', name: 'font-weight/regular', resolvedType: 'STRING', collectionId: 'c', collectionName: 'P', value: 'Regular' },
  { id: 'w2', name: 'font-weight/bold', resolvedType: 'STRING', collectionId: 'c', collectionName: 'P', value: 'Bold' },
  { id: 's1', name: 'font-size/sm', resolvedType: 'FLOAT', collectionId: 'c', collectionName: 'P', value: 14 },
  { id: 's2', name: 'font-size/md', resolvedType: 'FLOAT', collectionId: 'c', collectionName: 'P', value: 16 },
]

function setup(source = rows) {
  const { roles } = classifyVariables(source)
  const index = buildBindingIndex(source, roles)
  const tokens = {
    families: ['Inter'],
    weights: ['Regular', 'Bold'],
    scale: variableScale(source, roles),
  }
  const { styles } = resolveStyles(tokens, parsed('{family}/{weight}/{step}'))
  return { index, styles }
}

describe('bindingsFor', () => {
  it('binds every field back to the variable its value came from', () => {
    const { index, styles } = setup()
    const interBoldMd = styles.find((s) => s.name === 'Inter/Bold/md')
    expect(interBoldMd).toBeDefined()
    expect(bindingsFor(interBoldMd!, index)).toEqual({
      fontFamily: 'f1',
      fontStyle: 'w2',
      fontSize: 's2',
    })
  })

  it('binds fontStyle rather than fontWeight, since the model uses style names', () => {
    const { index, styles } = setup()
    const bindings = bindingsFor(styles[0], index)
    expect(bindings).toHaveProperty('fontStyle')
    expect(bindings).not.toHaveProperty('fontWeight')
  })

  it('never binds lineHeight, which is a percentage rather than a variable', () => {
    const { index, styles } = setup()
    expect(bindingsFor(styles[0], index)).not.toHaveProperty('lineHeight')
  })

  it('binds each style to its own size variable', () => {
    const { index, styles } = setup()
    const sm = styles.find((s) => s.name === 'Inter/Regular/sm')
    const md = styles.find((s) => s.name === 'Inter/Regular/md')
    expect(bindingsFor(sm!, index).fontSize).toBe('s1')
    expect(bindingsFor(md!, index).fontSize).toBe('s2')
  })

  it('omits a family that came from somewhere other than a variable', () => {
    const { index, styles } = setup()
    const foreign = { ...styles[0], family: 'Helvetica' }
    expect(bindingsFor(foreign, index).fontFamily).toBeUndefined()
    // The others still bind — degrading per field, not all-or-nothing.
    expect(boundFields(bindingsFor(foreign, index))).toEqual(['fontStyle', 'fontSize'])
  })

  it('does not bind a step that was typed by hand rather than read from a variable', () => {
    const { index, styles } = setup()
    const handmade = { ...styles[0], step: { id: 'typed-by-hand', size: 18 } }
    expect(bindingsFor(handmade, index).fontSize).toBeUndefined()
  })
})

describe('buildBindingIndex', () => {
  it('keeps the first variable when two share a value', () => {
    const duplicated: VariableRow[] = [
      ...rows,
      { id: 'f2', name: 'font-family/body', resolvedType: 'STRING', collectionId: 'c', collectionName: 'P', value: 'Inter' },
    ]
    const { roles } = classifyVariables(duplicated)
    expect(buildBindingIndex(duplicated, roles).familyByValue.Inter).toBe('f1')
  })

  it('ignores unassigned variables', () => {
    const withSpacing: VariableRow[] = [
      ...rows,
      { id: 'x1', name: 'spacing/md', resolvedType: 'FLOAT', collectionId: 'c', collectionName: 'P', value: 8 },
    ]
    const { roles } = classifyVariables(withSpacing)
    expect(buildBindingIndex(withSpacing, roles).sizeStepIds.has('x1')).toBe(false)
  })
})
