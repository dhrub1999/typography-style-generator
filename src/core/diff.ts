import type { StyleProperties, StyleSnapshot, TextTransform } from './types'

/**
 * Regeneration diff (SPEC §6).
 *
 * Existing styles are matched to desired ones **by generated name**, then sorted
 * into create / update / unchanged, with orphans surfaced separately. Updates
 * patch in place rather than deleting and recreating, which is what lets text
 * layers keep their style link across a run.
 */

export type ChangedField = {
  field: keyof StyleProperties
  from: string | number
  to: string | number
}

export type DiffEntry = {
  /** The desired style's key, stable across runs. */
  key: string
  name: string
  status: 'create' | 'update' | 'unchanged'
  /** Empty unless status is `update`. */
  changes: ChangedField[]
}

/**
 * A style this plugin made that no longer maps to any token.
 *
 * Surfaced, never auto-deleted (SPEC §6). Style deletion doesn't undo cleanly in
 * Figma, which is why full-sync auto-delete was rejected outright.
 */
export type Orphan = { id: string; name: string }

export type Diff = {
  entries: DiffEntry[]
  orphans: Orphan[]
  counts: { create: number; update: number; unchanged: number }
}

export type DesiredStyle = StyleProperties & { key: string }

/**
 * @param existing   every local Text Style in the file
 * @param desired    the styles this run will write — the user's selection
 * @param allNames   every name the current tokens *can* produce, selected or not
 *
 * `allNames` is what keeps orphan detection honest. A style the user merely
 * deselected this run still maps to a token, so offering to delete it would
 * invite destroying something they intend to keep. Only names the tokens can no
 * longer produce at all count as orphaned.
 */
export function diffStyles(
  existing: StyleSnapshot[],
  desired: DesiredStyle[],
  allNames: Iterable<string> = desired.map((style) => style.name),
): Diff {
  const byName = new Map(existing.map((style) => [style.name, style]))
  const counts = { create: 0, update: 0, unchanged: 0 }

  const entries = desired.map((style): DiffEntry => {
    const previous = byName.get(style.name)
    if (!previous) {
      counts.create += 1
      return { key: style.key, name: style.name, status: 'create', changes: [] }
    }
    const changes = changedFields(previous, style)
    if (changes.length === 0) {
      counts.unchanged += 1
      return { key: style.key, name: style.name, status: 'unchanged', changes: [] }
    }
    counts.update += 1
    return { key: style.key, name: style.name, status: 'update', changes }
  })

  const reachable = new Set(allNames)
  const orphans = existing
    .filter((style) => style.generated && !reachable.has(style.name))
    .map((style) => ({ id: style.id, name: style.name }))

  return { entries, orphans, counts }
}

/**
 * The properties that actually differ.
 *
 * Optional fields are normalised to the defaults the writer uses, so a step that
 * drops `letterSpacing` compares equal to an existing style at 0 rather than
 * reporting a phantom change on every run.
 */
export function changedFields(previous: StyleProperties, next: StyleProperties): ChangedField[] {
  const changes: ChangedField[] = []

  const compare = (
    field: keyof StyleProperties,
    from: string | number,
    to: string | number,
  ): void => {
    if (from !== to) changes.push({ field, from, to })
  }

  compare('family', previous.family, next.family)
  compare('weight', previous.weight, next.weight)
  compare('size', previous.size, next.size)
  // AUTO is a state, not a number, so it compares as the word rather than as 0 —
  // which would read as "0% leading" in the change list.
  compare('lineHeightPercent', leading(previous.lineHeightPercent), leading(next.lineHeightPercent))
  compare('letterSpacing', previous.letterSpacing ?? 0, next.letterSpacing ?? 0)
  compare('paragraphSpacing', previous.paragraphSpacing ?? 0, next.paragraphSpacing ?? 0)
  compare('textTransform', transform(previous.textTransform), transform(next.textTransform))

  return changes
}

function transform(value: TextTransform | undefined): TextTransform {
  return value ?? 'none'
}

function leading(percent: number | undefined): string {
  return percent === undefined ? 'auto' : `${percent}%`
}

/** One-line description of a change, for the diff row. */
export function describeChange(change: ChangedField): string {
  return `${change.field}: ${change.from} → ${change.to}`
}
