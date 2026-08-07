/**
 * The core model (SPEC §1).
 *
 * Line height is deliberately *not* an independent axis, and is not an absolute
 * length either. It is an optional **percentage of the font size** carried by
 * the scale step; absent means Figma's AUTO line height, which is the right
 * default for most of a scale.
 *
 * Percent rather than pixels because it survives a size change — a step moved
 * from 16px to 17px keeps its proportions instead of silently tightening. It
 * also dissolves the size ↔ line-height pairing problem: there is no second
 * list to match against, so nothing has to be guessed.
 */

export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize'

export type ScaleStep = {
  /** Stable across edits and reorders, so other structures can reference a step. */
  id: string
  /** "xs", "Body/Medium", "Heading/H4". Falls back to String(size) when absent. */
  name?: string
  /** px */
  size: number
  /** Percent of the font size, e.g. 150. Absent means AUTO. */
  lineHeightPercent?: number
  /** Optional per-step fields — applied only when present (SPEC §8). */
  letterSpacing?: number
  textTransform?: TextTransform
  paragraphSpacing?: number
}

export type TokenSet = {
  /** "Inter", "Poppins" */
  families: string[]
  /** Figma font *style* names: "Regular", "Medium", "Bold" */
  weights: string[]
  scale: ScaleStep[]
}

export type SourceKind = 'variables' | 'json' | 'manual'

/**
 * A named subset of the token pool.
 *
 * The full `families × weights × scale` product is too coarse for a real design
 * system: it pairs a display face with 11px and a body face with 96px, and gives
 * headings an ExtraLight nobody will use. A group states one intent — "Heading
 * is Gambetta, in these three weights, at these seven sizes" — and generation is
 * the union of every group's own product.
 *
 * Scales to any number of families, and lets one family play two roles: Display
 * and Heading can both be Gambetta with different weights and sizes, which a
 * per-family limit could not express.
 */
export type StyleGroup = {
  id: string
  /** "Heading", "Body". Available in the name pattern as `{group}`. */
  name: string
  families: string[]
  weights: string[]
  /** References `ScaleStep.id`, so a rename or reorder can't break membership. */
  stepIds: string[]
}

/**
 * Which source variable each value came from, when the source is Figma Variables.
 * Carried alongside the resolved values so the binding pass (SPEC §5) can bind
 * rather than copy. Keyed by variable ID, never by name.
 */
export type VariableRefs = {
  families?: Record<string, string> // family name → variable id
  weights?: Record<string, string> // weight name → variable id
  sizes?: Record<number, string> // step index → variable id
  lineHeights?: Record<number, string> // step index → variable id
}

/** One `family × weight × step` combination, before it becomes a Figma style. */
export type StyleCandidate = {
  /** Stable identity for selection state and diffing. */
  key: string
  family: string
  weight: string
  step: ScaleStep
  stepIndex: number
  /** The group that produced this combination, when groups are in use. */
  group?: string
}

/** A candidate that has been named and checked for font availability. */
export type GeneratedStyle = StyleCandidate & {
  name: string
  /** Absent when the family × weight face exists (SPEC §7). */
  unavailableReason?: string
}

/**
 * Everything a Text Style holds, flat.
 *
 * One shape shared by what we intend to write, what a request carries and what
 * a snapshot of an existing style reports — so the diff compares like with like
 * rather than three near-identical types that can drift apart.
 */
export type StyleProperties = {
  /** Already normalised; `/` nests as a folder in Figma's style list. */
  name: string
  family: string
  /** A Figma font *style* name, not a numeric weight. */
  weight: string
  size: number
  /** Percent of the font size. Absent means AUTO. */
  lineHeightPercent?: number
  letterSpacing?: number
  textTransform?: TextTransform
  paragraphSpacing?: number
}

/** An existing local Text Style, read back from the file. */
export type StyleSnapshot = StyleProperties & {
  id: string
  /** Tagged by this plugin at creation time, so regeneration knows what is ours. */
  generated: boolean
}
