import type { BindingIndex } from './adapters/variables'
import type { GeneratedStyle } from './types'

/**
 * Which text-style fields a generated style can bind, and to which variable
 * (SPEC §5).
 *
 * Pure and keyed by field name so it stays testable outside Figma; the plugin
 * thread does the actual `setBoundVariable` call. Field names match Figma's
 * `VariableBindableTextField` exactly.
 *
 * Note `fontStyle`, not `fontWeight`: Figma binds `fontWeight` to a *numeric*
 * weight, while this model works in font style names ("Regular", "SemiBold"),
 * which is what `fontStyle` takes.
 */
export type Bindings = {
  fontFamily?: string
  fontStyle?: string
  fontSize?: string
  lineHeight?: string
}

export function bindingsFor(style: GeneratedStyle, index: BindingIndex): Bindings {
  const fontFamily = index.familyByValue[style.family]
  const fontStyle = index.weightByValue[style.weight]
  const fontSize = index.sizeByStep[style.stepIndex]
  const lineHeight = index.lineHeightByStep[style.stepIndex]

  return {
    ...(fontFamily && { fontFamily }),
    ...(fontStyle && { fontStyle }),
    ...(fontSize && { fontSize }),
    ...(lineHeight && { lineHeight }),
  }
}

/** Field names that will be bound, for the preview's link affordance. */
export function boundFields(bindings: Bindings): string[] {
  return Object.keys(bindings)
}
