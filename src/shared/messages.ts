import type { VariableRow } from '../core/adapters/variables'
import type { StyleGroup, StyleProperties, StyleSnapshot } from '../core/types'

export type { StyleGroup, StyleSnapshot, VariableRow }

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
 *
 * `fontWeight` is deliberately absent: it binds a *numeric* weight, and the
 * model works in Figma font style names, which is `fontStyle`. So is
 * `lineHeight` — that is a percentage of the font size, not a value any
 * variable holds.
 */
export type BindableField = 'fontFamily' | 'fontStyle' | 'fontSize'

/** Variable id per field, when the source is Figma Variables (SPEC §5). */
export type StyleBindings = Partial<Record<BindableField, string>>

/** One style to write, fully resolved. The plugin thread does no naming or maths. */
export type StyleRequest = StyleProperties & {
  /**
   * Bind these fields to variables instead of leaving them as copied values.
   * Raw values are still written first, so a field whose binding fails lands on
   * a correct literal rather than a default.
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
  | {
      type: 'init'
      fonts: FontIndex
      variables: VariableRow[]
      /** Style groups previously saved to this document (SPEC §1 scoping). */
      groups: StyleGroup[]
      /** Startup reads that failed. The rest of init is still usable. */
      warnings: string[]
    }
  /** The file's current Text Styles. Re-sent after every write, so the diff stays live. */
  | { type: 'styles'; styles: StyleSnapshot[] }
  | { type: 'progress'; done: number; total: number }
  | { type: 'result'; result: GenerateResult }
  | { type: 'error'; message: string }

/** UI → plugin. */
export type UiMessage =
  | { type: 'ui-ready' }
  | { type: 'generate'; styles: StyleRequest[] }
  /** Orphan removal. Only ever ids the user clicked Delete on, one row at a time. */
  | { type: 'delete-styles'; ids: string[] }
  /** Persist the group setup to the document, so it survives closing the plugin. */
  | { type: 'save-groups'; groups: StyleGroup[] }
  | { type: 'resize'; width: number; height: number }
