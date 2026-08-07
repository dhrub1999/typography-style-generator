import type { StyleGroup } from '../core/types'

/**
 * Persistence for style groups.
 *
 * Document-scoped rather than per-user: a group setup describes the file's own
 * type system, so a teammate opening it should get the same scoping rather than
 * rebuilding it. This is the only thing the plugin writes outside the styles it
 * generates.
 *
 * The namespace is underscored, not hyphenated: Figma restricts it to
 * alphanumerics, `_` and `.`, and rejects anything else at the call.
 */
export const NAMESPACE = 'typography_style_generator'
const GROUPS_KEY = 'styleGroups'

/** Exactly what Figma accepts for a shared-plugin-data namespace. */
export const VALID_NAMESPACE = /^[A-Za-z0-9_.]+$/

export function readGroups(): StyleGroup[] {
  try {
    return parseGroups(figma.root.getSharedPluginData(NAMESPACE, GROUPS_KEY))
  } catch {
    // Stored groups are a convenience, never a prerequisite. Losing them costs
    // a setup; letting this throw would cost the whole init message.
    return []
  }
}

export function writeGroups(groups: StyleGroup[]): void {
  figma.root.setSharedPluginData(NAMESPACE, GROUPS_KEY, JSON.stringify(groups))
}

/**
 * Validates rather than trusts: anything can write shared plugin data, and a
 * malformed entry should degrade to "no groups" rather than crash the panel.
 */
export function parseGroups(raw: string): StyleGroup[] {
  if (!raw) return []

  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed)) return []

  const groups: StyleGroup[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null) continue
    const { id, name, families, weights, stepIds } = entry as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string') continue
    groups.push({
      id,
      name,
      families: stringArray(families),
      weights: stringArray(weights),
      stepIds: stringArray(stepIds),
    })
  }
  return groups
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
}
