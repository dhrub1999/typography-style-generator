import { describe, expect, it } from 'vitest'
import { manualTokenSet, parseTokenList } from './manual'

describe('parseTokenList', () => {
  it('splits and trims', () => {
    expect(parseTokenList('Inter, Poppins ,  Roboto')).toEqual(['Inter', 'Poppins', 'Roboto'])
  })

  it('drops empties so a trailing comma never becomes a blank axis entry', () => {
    expect(parseTokenList('Inter, ,Poppins,')).toEqual(['Inter', 'Poppins'])
    expect(parseTokenList('')).toEqual([])
    expect(parseTokenList('   ')).toEqual([])
  })

  it('deduplicates, since a repeated family would generate the same style twice', () => {
    expect(parseTokenList('Inter, Poppins, Inter')).toEqual(['Inter', 'Poppins'])
  })

  it('preserves internal spaces in a name', () => {
    expect(parseTokenList('SF Pro Text, Extra Bold')).toEqual(['SF Pro Text', 'Extra Bold'])
  })
})

describe('manualTokenSet', () => {
  it('builds a TokenSet from raw input', () => {
    const scale = [{ id: 'md', name: 'md', size: 16, lineHeightPercent: 150 }]
    expect(manualTokenSet('Inter', 'Regular, Bold', scale)).toEqual({
      families: ['Inter'],
      weights: ['Regular', 'Bold'],
      scale,
    })
  })
})
