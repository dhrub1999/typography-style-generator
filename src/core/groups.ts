import type { ScaleStep, StyleGroup, TokenSet } from './types'

/**
 * Helpers for editing style groups.
 *
 * All pure and all returning new objects, so the UI can hold groups in state and
 * the plugin can persist them without either knowing how the other works.
 */

/** A group containing the whole pool — what "no scoping" looks like, made explicit. */
export function groupFromPool(tokens: TokenSet, id: string, name = 'All'): StyleGroup {
  return {
    id,
    name,
    families: [...tokens.families],
    weights: [...tokens.weights],
    stepIds: tokens.scale.map((step) => step.id),
  }
}

/**
 * Splits the pool into a heading group and a body group at `boundary` px.
 *
 * A starting point, not a claim about the user's design system — it is the split
 * almost everyone makes first, and it is far easier to adjust two roughly-right
 * groups than to build two from nothing across twenty sizes.
 */
export function suggestGroups(tokens: TokenSet, boundary = 24): StyleGroup[] {
  const body = tokens.scale.filter((step) => step.size < boundary)
  const heading = tokens.scale.filter((step) => step.size >= boundary)
  if (body.length === 0 || heading.length === 0) return [groupFromPool(tokens, 'group-all')]

  return [
    {
      id: 'group-heading',
      name: 'Heading',
      families: tokens.families.slice(0, 1),
      weights: [...tokens.weights],
      stepIds: heading.map((step) => step.id),
    },
    {
      id: 'group-body',
      // Falls back to the only family when there is just one — a body group
      // pointing at nothing would generate silently nothing.
      name: 'Body',
      families: tokens.families.length > 1 ? tokens.families.slice(1, 2) : tokens.families.slice(0, 1),
      weights: [...tokens.weights],
      stepIds: body.map((step) => step.id),
    },
  ]
}

export function toggleMember(group: StyleGroup, field: 'families' | 'weights' | 'stepIds', value: string): StyleGroup {
  const current = group[field]
  const next = current.includes(value)
    ? current.filter((entry) => entry !== value)
    : [...current, value]
  return { ...group, [field]: next }
}

export function setMembers(
  group: StyleGroup,
  field: 'families' | 'weights' | 'stepIds',
  values: string[],
): StyleGroup {
  return { ...group, [field]: [...values] }
}

/**
 * Selects every step whose size falls within an inclusive range.
 *
 * Most real groups are a contiguous band of the scale, so picking "24 to 96"
 * beats ticking seven chips — but the result is still a plain list of ids the
 * user can then adjust one by one.
 */
export function stepIdsInRange(scale: ScaleStep[], min: number, max: number): string[] {
  return scale.filter((step) => step.size >= min && step.size <= max).map((step) => step.id)
}

/** Groups referencing steps, families or weights the pool no longer has. */
export function pruneGroups(groups: StyleGroup[], tokens: TokenSet): StyleGroup[] {
  const steps = new Set(tokens.scale.map((step) => step.id))
  const families = new Set(tokens.families)
  const weights = new Set(tokens.weights)
  return groups.map((group) => ({
    ...group,
    families: group.families.filter((family) => families.has(family)),
    weights: group.weights.filter((weight) => weights.has(weight)),
    stepIds: group.stepIds.filter((id) => steps.has(id)),
  }))
}

/**
 * How much of a group's membership actually exists in the current pool.
 *
 * A group saved against one source and reopened against another keeps its
 * membership but can match none of it — the ids and names simply aren't there.
 * Counting the intersection is what stops the editor claiming "5 of 3 weights".
 */
export function availableMembers(group: StyleGroup, tokens: TokenSet) {
  const steps = new Set(tokens.scale.map((step) => step.id))
  const families = new Set(tokens.families)
  const weights = new Set(tokens.weights)
  return {
    families: group.families.filter((family) => families.has(family)),
    weights: group.weights.filter((weight) => weights.has(weight)),
    stepIds: group.stepIds.filter((id) => steps.has(id)),
  }
}

/**
 * A group that cannot produce anything, and why — shown rather than silently
 * ignored.
 *
 * "Selected nothing" and "selected things this source doesn't have" look
 * identical in the counts but need opposite fixes, so they are worded apart.
 */
export function emptyReason(group: StyleGroup, tokens: TokenSet): string | undefined {
  const available = availableMembers(group, tokens)

  if (group.families.length === 0) return 'no family selected'
  if (available.families.length === 0) return 'its families are not in this source'
  if (group.weights.length === 0) return 'no weights selected'
  if (available.weights.length === 0) return 'its weights are not in this source'
  if (group.stepIds.length === 0) return 'no sizes selected'
  if (available.stepIds.length === 0) return 'its sizes are not in this source'
  return undefined
}

export function countInGroup(group: StyleGroup, tokens: TokenSet): number {
  const available = availableMembers(group, tokens)
  return available.families.length * available.weights.length * available.stepIds.length
}
