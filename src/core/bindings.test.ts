import { describe, expect, it } from 'vitest'
import { buildBindingIndex, classifyVariables, pairVariables, type VariableRow } from './adapters/variables'
import { bindingsFor, boundFields } from './bindings'
import { resolveStyles } from './resolve'
import { parsePattern, type ParsedPattern } from './naming'
import { toScaleSteps } from './pairing'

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
  { id: 'l1', name: 'line-height/sm', resolvedType: 'FLOAT', collectionId: 'c', collectionName: 'P', value: 20 },
  { id: 'l2', name: 'line-height/md', resolvedType: 'FLOAT', collectionId: 'c', collectionName: 'P', value: 24 },
]

function setup(source = rows) {
  const { roles } = classifyVariables(source)
  const pairing = pairVariables(source, roles, {})
  const index = buildBindingIndex(source, roles, pairing)
  const tokens = {
    families: ['Inter'],
    weights: ['Regular', 'Bold'],
    scale: toScaleSteps(pairing),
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
      lineHeight: 'l2',
    })
  })

  it('binds fontStyle rather than fontWeight, since the model uses style names', () => {
    const { index, styles } = setup()
    const bindings = bindingsFor(styles[0], index)
    expect(bindings).toHaveProperty('fontStyle')
    expect(bindings).not.toHaveProperty('fontWeight')
  })

  it('tracks the step index, so each style binds its own size and line height', () => {
    const { index, styles } = setup()
    const sm = styles.find((s) => s.name === 'Inter/Regular/sm')
    const md = styles.find((s) => s.name === 'Inter/Regular/md')
    expect(bindingsFor(sm!, index).fontSize).toBe('s1')
    expect(bindingsFor(md!, index).fontSize).toBe('s2')
    expect(bindingsFor(sm!, index).lineHeight).toBe('l1')
    expect(bindingsFor(md!, index).lineHeight).toBe('l2')
  })

  it('omits a field with no source variable rather than binding a wrong one', () => {
    // No line-height variables at all: sizes still bind, line heights do not.
    const withoutLineHeights = rows.filter((row) => !row.id.startsWith('l'))
    const { index, styles } = setup(withoutLineHeights)
    const bindings = bindingsFor(styles[0], index)
    expect(bindings.fontSize).toBeDefined()
    expect(bindings.lineHeight).toBeUndefined()
  })

  it('omits a family that came from somewhere other than a variable', () => {
    const { index } = setup()
    const foreign = { ...setup().styles[0], family: 'Helvetica' }
    expect(bindingsFor(foreign, index).fontFamily).toBeUndefined()
    // The other three still bind — degrading per field, not all-or-nothing.
    expect(boundFields(bindingsFor(foreign, index))).toEqual(['fontStyle', 'fontSize', 'lineHeight'])
  })
})

describe('buildBindingIndex', () => {
  it('keeps the first variable when two share a value', () => {
    const duplicated: VariableRow[] = [
      ...rows,
      { id: 'f2', name: 'font-family/body', resolvedType: 'STRING', collectionId: 'c', collectionName: 'P', value: 'Inter' },
    ]
    const { roles } = classifyVariables(duplicated)
    const index = buildBindingIndex(duplicated, roles, pairVariables(duplicated, roles, {}))
    expect(index.familyByValue.Inter).toBe('f1')
  })

  it('ignores unassigned variables', () => {
    const withSpacing: VariableRow[] = [
      ...rows,
      { id: 'x1', name: 'spacing/md', resolvedType: 'FLOAT', collectionId: 'c', collectionName: 'P', value: 8 },
    ]
    const { roles } = classifyVariables(withSpacing)
    const index = buildBindingIndex(withSpacing, roles, pairVariables(withSpacing, roles, {}))
    expect(index.sizeByStep).not.toContain('x1')
  })
})
