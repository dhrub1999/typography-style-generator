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
 *
 * `lineHeight` is absent by design. It is a percentage of the font size rather
 * than a value from a variable, so there is nothing to point at.
 */
export type Bindings = {
  fontFamily?: string
  fontStyle?: string
  fontSize?: string
}

export function bindingsFor(style: GeneratedStyle, index: BindingIndex): Bindings {
  const fontFamily = index.familyByValue[style.family]
  const fontStyle = index.weightByValue[style.weight]
  // The step id is the size variable's id whenever the scale came from
  // variables; checking membership keeps a hand-edited step from binding.
  const fontSize = index.sizeStepIds.has(style.step.id) ? style.step.id : undefined

  return {
    ...(fontFamily && { fontFamily }),
    ...(fontStyle && { fontStyle }),
    ...(fontSize && { fontSize }),
  }
}

/** Field names that will be bound, for the preview's link affordance. */
export function boundFields(bindings: Bindings): string[] {
  return Object.keys(bindings)
}
