import type { ScaleStep } from './types'

/**
 * Size ↔ line-height pairing for the Variables source (SPEC §2.1).
 *
 * Primitive collections carry sizes and line heights as two flat, unordered
 * lists, and nothing in the data says which belongs with which. This is the one
 * genuinely ambiguous step in the Variables adapter, so the strategy is ordered
 * deterministic-first and index-order-last, and every result is badged with how
 * it was derived. A guess must never reach the user looking like a fact.
 */

export type NumericVariable = {
  id: string
  /** The variable's full name, e.g. `size/md`. */
  name: string
  value: number
}

/** sizeVariableId → lineHeightVariableId. Keyed by ID so renames don't lose it. */
export type SavedPairing = Record<string, string>

export type Provenance =
  /** Confirmed by a human in this file before, and reused verbatim. */
  | 'saved'
  /** Names agree exactly once category words are stripped. */
  | 'matched'
  /** Guessed by sorted order. The weakest signal — always surfaced as such. */
  | 'inferred'

export type PairedStep = {
  sizeVar: NumericVariable
  lineHeightVar?: NumericVariable
  provenance: Provenance
}

export type PairingResult = {
  /** Ascending by size, so the scale reads in its natural order. */
  steps: PairedStep[]
  /** Line-height variables nothing claimed — offered in the editor's dropdowns. */
  unusedLineHeights: NumericVariable[]
  /** Drives the editor's "some rows were guessed by order" banner. */
  hasInferred: boolean
}

/**
 * Category words dropped during normalisation, as atomic tokens.
 *
 * SPEC §2.1 lists these as `size`, `font-size`, `fontsize`, `leading`,
 * `line-height`, `lineheight` and `text`. Splitting happens before this filter
 * runs, so the hyphenated and camelCase spellings arrive here already broken
 * into pieces — `fontSize` and `font-size` both reduce to `font` + `size`.
 */
const CATEGORY_WORDS = new Set([
  'size',
  'sizes',
  'fontsize',
  'font',
  'leading',
  'line',
  'height',
  'lineheight',
  'text',
])

/**
 * Lowercases, splits off the collection path and separators, and drops category
 * words, so `Size/md` and `Leading/md` both reduce to `md`.
 *
 * Exact equality on the result is the only thing that counts as a match. Fuzzy or
 * prefix matching would reintroduce exactly the confident-but-wrong pairs this
 * whole ordering exists to avoid.
 */
export function normaliseVariableName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // fontSize → font Size
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0 && !CATEGORY_WORDS.has(token))
    .join('')
}

export function pairSizesToLineHeights(
  sizes: NumericVariable[],
  lineHeights: NumericVariable[],
  saved: SavedPairing = {},
): PairingResult {
  const byId = new Map(lineHeights.map((variable) => [variable.id, variable]))
  const claimed = new Set<string>()
  const steps = new Map<string, PairedStep>()

  // 1. Saved explicit mapping. Honoured verbatim, including the case where a
  //    human deliberately pointed two sizes at one line height.
  for (const sizeVar of sizes) {
    const lineHeightVar = byId.get(saved[sizeVar.id])
    if (lineHeightVar) {
      steps.set(sizeVar.id, { sizeVar, lineHeightVar, provenance: 'saved' })
      claimed.add(lineHeightVar.id)
    }
  }

  // 2. Exact normalised name match, and only where the normalised name is
  //    unambiguous on both sides. Two sizes reducing to `md` is a naming problem
  //    the user has to resolve; picking one of them silently would be a guess
  //    wearing a `matched` badge.
  const remainingSizes = sizes.filter((variable) => !steps.has(variable.id))
  const remainingLineHeights = lineHeights.filter((variable) => !claimed.has(variable.id))
  const sizeKeys = uniqueByNormalisedName(remainingSizes)
  const lineHeightKeys = uniqueByNormalisedName(remainingLineHeights)

  for (const [key, sizeVar] of sizeKeys) {
    const lineHeightVar = lineHeightKeys.get(key)
    if (lineHeightVar && !claimed.has(lineHeightVar.id)) {
      steps.set(sizeVar.id, { sizeVar, lineHeightVar, provenance: 'matched' })
      claimed.add(lineHeightVar.id)
    }
  }

  // 3. Index fallback — only for what's left after the deterministic passes.
  //    Both lists sorted ascending and paired positionally.
  const stillUnpaired = sizes.filter((variable) => !steps.has(variable.id)).sort(byValue)
  const stillUnclaimed = lineHeights.filter((variable) => !claimed.has(variable.id)).sort(byValue)

  stillUnpaired.forEach((sizeVar, index) => {
    const lineHeightVar = stillUnclaimed[index]
    if (lineHeightVar) claimed.add(lineHeightVar.id)
    steps.set(sizeVar.id, {
      sizeVar,
      ...(lineHeightVar && { lineHeightVar }),
      provenance: 'inferred',
    })
  })

  const ordered = [...steps.values()].sort((a, b) => byValue(a.sizeVar, b.sizeVar))
  return {
    steps: ordered,
    unusedLineHeights: lineHeights.filter((variable) => !claimed.has(variable.id)).sort(byValue),
    hasInferred: ordered.some((step) => step.provenance === 'inferred'),
  }
}

/**
 * Turns paired variables into the scale the rest of the pipeline consumes.
 *
 * A step whose line height is still unresolved falls back to its own size, which
 * renders as single-spaced text — visibly wrong in the preview rather than
 * quietly plausible.
 */
export function toScaleSteps(result: PairingResult): ScaleStep[] {
  return result.steps.map((step) => ({
    name: shortName(step.sizeVar.name),
    size: step.sizeVar.value,
    lineHeight: step.lineHeightVar?.value ?? step.sizeVar.value,
  }))
}

/** The saved mapping to persist once the user confirms the editor. */
export function toSavedPairing(steps: PairedStep[]): SavedPairing {
  const saved: SavedPairing = {}
  for (const step of steps) {
    if (step.lineHeightVar) saved[step.sizeVar.id] = step.lineHeightVar.id
  }
  return saved
}

/** `size/md` → `md`. The leading path is the collection's category, not the step. */
function shortName(name: string): string {
  const segments = name.split('/')
  return segments[segments.length - 1] || name
}

function byValue(a: NumericVariable, b: NumericVariable): number {
  return a.value - b.value
}

function uniqueByNormalisedName(variables: NumericVariable[]): Map<string, NumericVariable> {
  const counts = new Map<string, number>()
  for (const variable of variables) {
    const key = normaliseVariableName(variable.name)
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const unique = new Map<string, NumericVariable>()
  for (const variable of variables) {
    const key = normaliseVariableName(variable.name)
    if (key && counts.get(key) === 1) unique.set(key, variable)
  }
  return unique
}
