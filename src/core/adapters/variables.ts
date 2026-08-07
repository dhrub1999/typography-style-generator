import { pairSizesToLineHeights, type NumericVariable, type PairingResult, type SavedPairing } from '../pairing'

/**
 * The Figma Variables adapter (SPEC §2).
 *
 * Primitive collections don't say what a variable is *for*, so classification is
 * a suggestion, not a verdict: this module proposes which variables look like
 * families, weights, sizes and line heights, and the UI lets the user move any of
 * them. Only the user's final choice reaches `pairVariables`.
 */

/** One local Variable, flattened and resolved in its collection's default mode. */
export type VariableRow = {
  id: string
  name: string
  resolvedType: 'STRING' | 'FLOAT'
  collectionId: string
  collectionName: string
  value: string | number
}

export type VariableRole = 'family' | 'weight' | 'size' | 'lineHeight' | 'unassigned'

/** Suggested role per variable id, plus the buckets in display order. */
export type Classification = {
  roles: Record<string, VariableRole>
  strings: VariableRow[]
  numbers: VariableRow[]
}

// Order matters: `line-height` contains "height" but also has to beat the size
// rules, and `font-size` contains "size" but must not be read as a family. Each
// list is tried in sequence and the first hit wins.
const LINE_HEIGHT_HINTS = [/leading/, /line\s*height/, /lineheight/, /\blh\b/]
const SIZE_HINTS = [/font\s*size/, /fontsize/, /\bsize\b/, /\btext\b/, /\btype\s*scale\b/]
const FAMILY_HINTS = [/family/, /typeface/, /\bfont\b/]
const WEIGHT_HINTS = [/weight/, /\bstyle\b/]

/**
 * Proposes a role for every variable, from its name and its collection's name.
 *
 * Anything that doesn't clearly match stays `unassigned` rather than being
 * forced into the nearest bucket — an unassigned row asks the user a question,
 * where a wrong guess would quietly produce wrong styles.
 */
export function classifyVariables(rows: VariableRow[]): Classification {
  const roles: Record<string, VariableRole> = {}
  for (const row of rows) {
    roles[row.id] = suggestRole(row)
  }
  return {
    roles,
    strings: rows.filter((row) => row.resolvedType === 'STRING'),
    numbers: rows.filter((row) => row.resolvedType === 'FLOAT'),
  }
}

function suggestRole(row: VariableRow): VariableRole {
  const haystack = `${row.collectionName}/${row.name}`.toLowerCase().replace(/[-_]/g, ' ')

  if (row.resolvedType === 'FLOAT') {
    if (LINE_HEIGHT_HINTS.some((hint) => hint.test(haystack))) return 'lineHeight'
    if (SIZE_HINTS.some((hint) => hint.test(haystack))) return 'size'
    return 'unassigned'
  }

  if (WEIGHT_HINTS.some((hint) => hint.test(haystack))) return 'weight'
  if (FAMILY_HINTS.some((hint) => hint.test(haystack))) return 'family'
  return 'unassigned'
}

export function rowsWithRole(
  rows: VariableRow[],
  roles: Record<string, VariableRole>,
  role: VariableRole,
): VariableRow[] {
  return rows.filter((row) => roles[row.id] === role)
}

/** String values in role order, deduplicated — these become an axis of the product. */
export function stringValues(rows: VariableRow[]): string[] {
  const seen = new Set<string>()
  for (const row of rows) {
    if (typeof row.value === 'string' && row.value.trim()) seen.add(row.value.trim())
  }
  return [...seen]
}

export function toNumericVariables(rows: VariableRow[]): NumericVariable[] {
  return rows
    .filter((row) => typeof row.value === 'number')
    .map((row) => ({ id: row.id, name: row.name, value: row.value as number }))
}

/** Runs the SPEC §2.1 pairing over the user's chosen size and line-height sets. */
export function pairVariables(
  rows: VariableRow[],
  roles: Record<string, VariableRole>,
  saved: SavedPairing,
): PairingResult {
  return pairSizesToLineHeights(
    toNumericVariables(rowsWithRole(rows, roles, 'size')),
    toNumericVariables(rowsWithRole(rows, roles, 'lineHeight')),
    saved,
  )
}

/**
 * Which variable each generated value came from, so the plugin can bind rather
 * than copy (SPEC §5).
 *
 * Families and weights are keyed by *value* because that is all a generated
 * style knows about them — it carries the string "Inter", not the id of the
 * variable that produced it. Where two variables hold the same value the first
 * wins, which is arbitrary but harmless: they resolve to the same thing, so
 * either binding behaves identically.
 */
export type BindingIndex = {
  familyByValue: Record<string, string>
  weightByValue: Record<string, string>
  /** Parallel to the pairing's steps, and so to the generated scale. */
  sizeByStep: string[]
  lineHeightByStep: (string | undefined)[]
}

export function buildBindingIndex(
  rows: VariableRow[],
  roles: Record<string, VariableRole>,
  pairing: PairingResult,
): BindingIndex {
  return {
    familyByValue: idsByValue(rowsWithRole(rows, roles, 'family')),
    weightByValue: idsByValue(rowsWithRole(rows, roles, 'weight')),
    sizeByStep: pairing.steps.map((step) => step.sizeVar.id),
    lineHeightByStep: pairing.steps.map((step) => step.lineHeightVar?.id),
  }
}

function idsByValue(rows: VariableRow[]): Record<string, string> {
  const byValue: Record<string, string> = {}
  for (const row of rows) {
    if (typeof row.value !== 'string') continue
    const value = row.value.trim()
    if (value && !(value in byValue)) byValue[value] = row.id
  }
  return byValue
}
