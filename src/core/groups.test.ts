import { describe, expect, it } from 'vitest'
import { buildCandidates, countCombinations } from './combinations'
import {
  availableMembers,
  countInGroup,
  emptyReason,
  groupFromPool,
  pruneGroups,
  setMembers,
  stepIdsInRange,
  suggestGroups,
  toggleMember,
} from './groups'
import { formatNames, parsePattern, type ParsedPattern } from './naming'
import type { StyleGroup, TokenSet } from './types'

function parsed(pattern: string): ParsedPattern {
  const result = parsePattern(pattern)
  if ('errors' in result) throw new Error('expected a valid pattern')
  return result
}

/** Roughly the shape of the reported file: two faces, many weights, many sizes. */
const pool: TokenSet = {
  families: ['Gambetta', 'Manrope'],
  weights: ['ExtraLight', 'Light', 'Regular', 'Medium', 'Semibold', 'Bold'],
  scale: [
    { id: 's11', name: 'caption', size: 11 },
    { id: 's12', name: 'tiny', size: 12 },
    { id: 's14', name: 'base-sm', size: 14 },
    { id: 's16', name: 'base', size: 16 },
    { id: 's32', name: '3xl', size: 32 },
    { id: 's48', name: '5xl', size: 48 },
  ],
}

const heading: StyleGroup = {
  id: 'g-heading',
  name: 'Heading',
  families: ['Gambetta'],
  weights: ['Medium', 'Bold'],
  stepIds: ['s32', 's48'],
}

const body: StyleGroup = {
  id: 'g-body',
  name: 'Body',
  families: ['Manrope'],
  weights: ['Regular', 'Medium'],
  stepIds: ['s11', 's12', 's14', 's16'],
}

describe('buildCandidates — the problem groups solve', () => {
  it('produces the nonsense combinations without groups', () => {
    // 2 × 6 × 6 = 72, including Gambetta at 11px and Manrope at 48px.
    expect(buildCandidates(pool)).toHaveLength(72)
    const flat = buildCandidates(pool)
    expect(flat.some((c) => c.family === 'Gambetta' && c.step.size === 11)).toBe(true)
    expect(flat.some((c) => c.family === 'Manrope' && c.step.size === 48)).toBe(true)
    expect(flat.some((c) => c.family === 'Gambetta' && c.weight === 'ExtraLight')).toBe(true)
  })

  it('produces only what each group asks for', () => {
    const grouped = buildCandidates(pool, [heading, body])
    // 1 × 2 × 2 = 4, plus 1 × 2 × 4 = 8.
    expect(grouped).toHaveLength(12)
    expect(grouped.some((c) => c.family === 'Gambetta' && c.step.size === 11)).toBe(false)
    expect(grouped.some((c) => c.family === 'Manrope' && c.step.size === 48)).toBe(false)
    expect(grouped.some((c) => c.weight === 'ExtraLight')).toBe(false)
  })

  it('tags each candidate with the group that produced it', () => {
    const grouped = buildCandidates(pool, [heading, body])
    expect(new Set(grouped.map((c) => c.group))).toEqual(new Set(['Heading', 'Body']))
  })

  it('lets one family play two roles with different weights and sizes', () => {
    // A per-family limit could not express this: same face, two intents.
    const display: StyleGroup = {
      id: 'g-display',
      name: 'Display',
      families: ['Gambetta'],
      weights: ['Bold'],
      stepIds: ['s48'],
    }
    const grouped = buildCandidates(pool, [heading, display])
    expect(grouped.filter((c) => c.group === 'Display')).toHaveLength(1)
    expect(grouped.filter((c) => c.group === 'Heading')).toHaveLength(4)
  })

  it('skips a step a group names but the pool no longer has', () => {
    const stale: StyleGroup = { ...heading, stepIds: ['s32', 'deleted-variable'] }
    const grouped = buildCandidates(pool, [stale])
    expect(grouped).toHaveLength(2)
    expect(grouped.every((c) => c.step.id === 's32')).toBe(true)
  })

  it('gives every candidate a unique key, even across overlapping groups', () => {
    const overlapping: StyleGroup = { ...body, id: 'g-other', name: 'Other' }
    const keys = buildCandidates(pool, [body, overlapping]).map((c) => c.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('falls back to the full product when the group list is empty', () => {
    expect(buildCandidates(pool, [])).toHaveLength(72)
  })
})

describe('countCombinations', () => {
  it('matches what buildCandidates produces, grouped or not', () => {
    expect(countCombinations(pool)).toBe(buildCandidates(pool).length)
    expect(countCombinations(pool, [heading, body])).toBe(buildCandidates(pool, [heading, body]).length)
  })

  it('ignores steps the pool no longer has', () => {
    const stale: StyleGroup = { ...heading, stepIds: ['s32', 'gone'] }
    expect(countCombinations(pool, [stale])).toBe(2)
  })
})

describe('naming with groups', () => {
  it('names by group rather than family, so the face can be swapped later', () => {
    const names = formatNames(parsed('{group}/{weight}/{step}'), buildCandidates(pool, [heading]))
    expect(names).toEqual([
      'Heading/Medium/3xl',
      'Heading/Medium/5xl',
      'Heading/Bold/3xl',
      'Heading/Bold/5xl',
    ])
  })

  it('collapses the group segment when groups are off', () => {
    const names = formatNames(parsed('{group}/{weight}/{step}'), buildCandidates(
      { ...pool, families: ['Manrope'], weights: ['Bold'], scale: [pool.scale[0]] },
    ))
    expect(names).toEqual(['Bold/caption'])
  })
})

describe('group editing', () => {
  it('starts from the whole pool', () => {
    const all = groupFromPool(pool, 'g1')
    expect(all.families).toEqual(pool.families)
    expect(all.weights).toEqual(pool.weights)
    expect(all.stepIds).toHaveLength(pool.scale.length)
    expect(countInGroup(all, pool)).toBe(72)
  })

  it('toggles a member on and off', () => {
    const once = toggleMember(heading, 'weights', 'Light')
    expect(once.weights).toContain('Light')
    expect(toggleMember(once, 'weights', 'Light').weights).not.toContain('Light')
  })

  it('does not mutate the group it was given', () => {
    const before = [...heading.weights]
    toggleMember(heading, 'weights', 'Light')
    expect(heading.weights).toEqual(before)
  })

  it('replaces a whole axis at once', () => {
    expect(setMembers(heading, 'families', ['Manrope']).families).toEqual(['Manrope'])
  })

  it('selects a contiguous band of the scale by size', () => {
    expect(stepIdsInRange(pool.scale, 11, 16)).toEqual(['s11', 's12', 's14', 's16'])
    expect(stepIdsInRange(pool.scale, 32, 96)).toEqual(['s32', 's48'])
    expect(stepIdsInRange(pool.scale, 100, 200)).toEqual([])
  })
})

describe('pruneGroups', () => {
  it('drops references the pool no longer contains', () => {
    const shrunk: TokenSet = { ...pool, families: ['Manrope'], scale: pool.scale.slice(0, 2) }
    const [pruned] = pruneGroups([heading], shrunk)
    expect(pruned.families).toEqual([])
    expect(pruned.stepIds).toEqual([])
  })

  it('leaves a group alone when everything still exists', () => {
    expect(pruneGroups([body], pool)).toEqual([body])
  })
})

describe('emptyReason', () => {
  it('says why a group would generate nothing', () => {
    expect(emptyReason({ ...heading, families: [] }, pool)).toBe('no family selected')
    expect(emptyReason({ ...heading, weights: [] }, pool)).toBe('no weights selected')
    expect(emptyReason({ ...heading, stepIds: [] }, pool)).toBe('no sizes selected')
    expect(emptyReason(heading, pool)).toBeUndefined()
  })

  it('distinguishes an empty selection from one this source cannot satisfy', () => {
    // A group saved against Variables and reopened under Manual keeps its
    // membership but matches none of it. "No sizes selected" would be wrong
    // advice: the sizes *are* selected, they just aren't here.
    const otherSource: TokenSet = {
      families: ['Inter'],
      weights: ['Regular'],
      scale: [{ id: 'manual-md', name: 'md', size: 16 }],
    }
    expect(emptyReason(heading, otherSource)).toBe('its families are not in this source')
    expect(emptyReason({ ...heading, families: ['Inter'] }, otherSource)).toBe(
      'its weights are not in this source',
    )
    expect(
      emptyReason({ ...heading, families: ['Inter'], weights: ['Regular'] }, otherSource),
    ).toBe('its sizes are not in this source')
  })
})

describe('availableMembers', () => {
  it('reports only what the pool actually has', () => {
    const otherSource: TokenSet = {
      families: ['Gambetta'],
      weights: ['Bold'],
      scale: [{ id: 's32', name: '3xl', size: 32 }],
    }
    expect(availableMembers(heading, otherSource)).toEqual({
      families: ['Gambetta'],
      weights: ['Bold'],
      stepIds: ['s32'],
    })
  })

  it('never reports more members than the pool contains', () => {
    // The bug this exists to prevent: a header reading "Weights 5/3".
    const narrow: TokenSet = { ...pool, weights: ['Bold'] }
    const available = availableMembers({ ...heading, weights: pool.weights }, narrow)
    expect(available.weights.length).toBeLessThanOrEqual(narrow.weights.length)
  })
})

describe('suggestGroups', () => {
  it('splits the scale into heading and body at the boundary', () => {
    const [head, bodyGroup] = suggestGroups(pool, 24)
    expect(head.name).toBe('Heading')
    expect(head.stepIds).toEqual(['s32', 's48'])
    expect(bodyGroup.name).toBe('Body')
    expect(bodyGroup.stepIds).toEqual(['s11', 's12', 's14', 's16'])
  })

  it('gives each group a different family when there is more than one', () => {
    const [head, bodyGroup] = suggestGroups(pool, 24)
    expect(head.families).toEqual(['Gambetta'])
    expect(bodyGroup.families).toEqual(['Manrope'])
  })

  it('reuses the only family rather than leaving a group unable to generate', () => {
    const single: TokenSet = { ...pool, families: ['Manrope'] }
    const [head, bodyGroup] = suggestGroups(single, 24)
    expect(head.families).toEqual(['Manrope'])
    expect(bodyGroup.families).toEqual(['Manrope'])
  })

  it('falls back to a single group when the scale does not straddle the boundary', () => {
    const smallOnly: TokenSet = { ...pool, scale: pool.scale.slice(0, 3) }
    expect(suggestGroups(smallOnly, 24)).toHaveLength(1)
  })
})
