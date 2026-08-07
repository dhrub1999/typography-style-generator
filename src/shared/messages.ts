import type { TextTransform } from '../core/types'

/**
 * The UI ↔ plugin contract. Imported by both threads so a change to one side
 * fails to compile on the other.
 *
 * Everything here crosses `postMessage`, so every payload is plain, structured-
 * cloneable data — no class instances, no functions, no Figma node references.
 */

/** family → available style names, e.g. `{ Inter: ['Regular', 'Bold'] }` (SPEC §7). */
export type FontIndex = Record<string, string[]>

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
}

export type StyleFailure = {
  name: string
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
}

/** Plugin → UI. */
export type PluginMessage =
  | { type: 'init'; fonts: FontIndex }
  | { type: 'progress'; done: number; total: number }
  | { type: 'result'; result: GenerateResult }
  | { type: 'error'; message: string }

/** UI → plugin. */
export type UiMessage =
  | { type: 'ui-ready' }
  | { type: 'generate'; styles: StyleRequest[] }
  | { type: 'resize'; width: number; height: number }
