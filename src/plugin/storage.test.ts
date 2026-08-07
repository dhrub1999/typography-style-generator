import { describe, expect, it } from 'vitest'
import { NAMESPACE, VALID_NAMESPACE, parseGroups } from './storage'

describe('shared plugin data namespace', () => {
  it('uses only the characters Figma accepts', () => {
    // Figma rejects anything outside alphanumerics, `_` and `.` at the call, so
    // a hyphen here throws on first load — and because the startup reads used to
    // be built inline, that one throw hid the fonts and variables too.
    expect(NAMESPACE).toMatch(VALID_NAMESPACE)
  })

  it('rejects the hyphenated spelling that caused the failure', () => {
    expect('typography-style-generator').not.toMatch(VALID_NAMESPACE)
  })
})

describe('parseGroups', () => {
  it('round-trips a normal group list', () => {
    const groups = [
      { id: 'g1', name: 'Heading', families: ['Gambetta'], weights: ['Bold'], stepIds: ['s1'] },
    ]
    expect(parseGroups(JSON.stringify(groups))).toEqual(groups)
  })

  it('treats an empty value as no groups', () => {
    expect(parseGroups('')).toEqual([])
  })

  it('drops entries missing an id or name rather than producing a broken group', () => {
    const raw = JSON.stringify([
      { name: 'No id', families: [], weights: [], stepIds: [] },
      { id: 'g2', name: 'Fine', families: [], weights: [], stepIds: [] },
    ])
    expect(parseGroups(raw).map((g) => g.id)).toEqual(['g2'])
  })

  it('coerces missing or malformed arrays to empty ones', () => {
    const raw = JSON.stringify([{ id: 'g1', name: 'Heading', families: 'Gambetta', weights: null }])
    expect(parseGroups(raw)).toEqual([{ id: 'g1', name: 'Heading', families: [], weights: [], stepIds: [] }])
  })

  it('filters non-strings out of an array', () => {
    const raw = JSON.stringify([
      { id: 'g1', name: 'H', families: ['Ok', 3, null], weights: [], stepIds: [] },
    ])
    expect(parseGroups(raw)[0].families).toEqual(['Ok'])
  })

  it('ignores a document that stored something other than a list', () => {
    expect(parseGroups(JSON.stringify({ nope: true }))).toEqual([])
  })
})
