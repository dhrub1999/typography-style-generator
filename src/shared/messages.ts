import type { VariableRow } from '../core/adapters/variables'
import type { SavedPairing } from '../core/pairing'
import type { TextTransform } from '../core/types'

export type { VariableRow }

/**
 * The UI ↔ plugin contract. Imported by both threads so a change to one side
 * fails to compile on the other.
 *
 * Everything here crosses `postMessage`, so every payload is plain, structured-
 * cloneable data — no class instances, no functions, no Figma node references.
 */

/** family → available style names, e.g. `{ Inter: ['Regular', 'Bold'] }` (SPEC §7). */
export type FontIndex = Record<string, string[]>

/**
 * Text-style fields Figma can bind to a variable.
 *
 * This is `VariableBindableTextField` narrowed to what this plugin writes.
 * `fontWeight` is deliberately absent: it binds a *numeric* weight, and the
 * model works in Figma font style names, which is `fontStyle`.
 */
export type BindableField =
  | 'fontFamily'
  | 'fontStyle'
  | 'fontSize'
  | 'lineHeight'
  | 'letterSpacing'
  | 'paragraphSpacing'

/** Variable id per field, when the source is Figma Variables (SPEC §5). */
export type StyleBindings = Partial<Record<BindableField, string>>

/** One style to write, fully resolved. The plugin thread does no naming or maths. */
export type StyleRequest = {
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
  /**
   * Bind these fields to variables instead of leaving them as copied values.
   * Raw values above are still written first, so a field whose binding fails
   * lands on a correct literal rather than a default.
   */
  bindings?: StyleBindings
}

export type StyleFailure = {
  name: string
  reason: string
}

export type BindingFailure = {
  name: string
  field: BindableField
  reason: string
}

export type GenerateResult = {
  created: number
  updated: number
  unchanged: number
  /** Combinations whose family × weight face does not exist (SPEC §7). */
  skipped: StyleFailure[]
  /** Anything that threw while being written. */
  failed: StyleFailure[]
  /** Fields successfully bound to a variable (SPEC §5). */
  bound: number
  /** Fields that fell back to a raw value because binding didn't take. */
  bindingFailures: BindingFailure[]
}

/** Plugin → UI. */
export type PluginMessage =
  | { type: 'init'; fonts: FontIndex; variables: VariableRow[]; savedPairing: SavedPairing }
  | { type: 'progress'; done: number; total: number }
  | { type: 'result'; result: GenerateResult }
  | { type: 'error'; message: string }

/** UI → plugin. */
export type UiMessage =
  | { type: 'ui-ready' }
  | { type: 'generate'; styles: StyleRequest[] }
  /** Written when the user confirms the scale editor, so guesswork happens once. */
  | { type: 'save-pairing'; pairing: SavedPairing }
  | { type: 'resize'; width: number; height: number }
