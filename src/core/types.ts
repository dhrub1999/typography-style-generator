/**
 * The core model (SPEC §1).
 *
 * Line height is deliberately *not* an independent axis. It rides on the scale
 * step alongside the size it belongs to, so `2 families × 4 weights × 6 steps`
 * yields 48 styles rather than the 288 a four-axis product would produce — and
 * never 14px text on 32px leading.
 */

export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize'

export type ScaleStep = {
  /** "xs", "Body/Medium", "Heading/H4". Falls back to String(size) when absent. */
  name?: string
  /** px */
  size: number
  /** px */
  lineHeight: number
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
  /** px */
  lineHeight: number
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
