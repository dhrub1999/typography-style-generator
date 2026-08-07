import type {
  BindableField,
  GenerateResult,
  StyleBindings,
  StyleFailure,
  StyleRequest,
} from '../shared/messages'
import type { StyleSnapshot, TextTransform } from '../core/types'
import { faceKey, loadFonts } from './fonts'

/** Namespace for the plugin data that marks a style as ours (SPEC §6, used by regeneration). */
export const PLUGIN_DATA_KEY = 'generatedBy'
export const PLUGIN_DATA_VALUE = 'typography-style-generator'

/**
 * How many styles to write between yields, so the sandbox stays responsive and
 * progress actually moves. Small enough that a 48-style run reports ~5 times
 * rather than finishing in one silent jump.
 */
const CHUNK_SIZE = 10

export async function generateStyles(
  requests: StyleRequest[],
  onProgress: (done: number, total: number) => void,
): Promise<GenerateResult> {
  const result: GenerateResult = {
    created: 0,
    updated: 0,
    unchanged: 0,
    skipped: [],
    failed: [],
    bound: 0,
    bindingFailures: [],
  }

  // Load every distinct face up front. A style whose face is missing is skipped
  // rather than written with a substituted weight.
  const failures = await loadFonts(requests.map((r) => ({ family: r.family, style: r.weight })))

  const existing = await readExistingStyles()

  for (const [index, request] of requests.entries()) {
    const missing = failures.get(faceKey({ family: request.family, style: request.weight }))
    if (missing) {
      result.skipped.push({ name: request.name, reason: missing })
    } else {
      try {
        const previous = existing.get(request.name)
        let style: TextStyle
        if (previous) {
          style = previous
          result[applyToStyle(previous, request) ? 'updated' : 'unchanged'] += 1
        } else {
          style = figma.createTextStyle()
          style.name = request.name
          style.setPluginData(PLUGIN_DATA_KEY, PLUGIN_DATA_VALUE)
          applyToStyle(style, request)
          existing.set(request.name, style)
          result.created += 1
        }

        // Bind *after* the raw values are in place, so a field whose binding
        // fails still holds a correct literal rather than a Figma default.
        if (request.bindings) {
          await applyBindings(style, request.name, request.bindings, result)
        }
      } catch (error) {
        result.failed.push({ name: request.name, reason: describeError(error) })
      }
    }

    if ((index + 1) % CHUNK_SIZE === 0) {
      onProgress(index + 1, requests.length)
      // Yield so progress actually reaches the UI mid-run.
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  onProgress(requests.length, requests.length)
  return result
}

/**
 * Binds text-style fields to their source variables (SPEC §5).
 *
 * This is the sharpest difference from copying values: changing `size/md` in the
 * variables panel then updates every style using it, with no re-run.
 *
 * Failures are collected per field rather than thrown. SPEC §5 is explicit that
 * an unsupported or rejected binding degrades to the raw value already written
 * and is reported, instead of failing the style.
 */
async function applyBindings(
  style: TextStyle,
  name: string,
  bindings: StyleBindings,
  result: GenerateResult,
): Promise<void> {
  for (const [field, variableId] of Object.entries(bindings) as [BindableField, string][]) {
    if (!variableId) continue
    try {
      const variable = await figma.variables.getVariableByIdAsync(variableId)
      if (!variable) {
        result.bindingFailures.push({ name, field, reason: 'Variable no longer exists' })
        continue
      }
      style.setBoundVariable(field, variable)
      result.bound += 1
    } catch (error) {
      result.bindingFailures.push({ name, field, reason: describeError(error) })
    }
  }
}

async function readExistingStyles(): Promise<Map<string, TextStyle>> {
  const styles = await figma.getLocalTextStylesAsync()
  return new Map(styles.map((style) => [style.name, style]))
}

/**
 * Reads every local Text Style into a plain snapshot for the diff (SPEC §6).
 *
 * `generated` comes from the plugin data written at creation time, so a
 * hand-made style is never mistaken for one of ours and so never offered for
 * deletion.
 */
export async function readStyleSnapshots(): Promise<StyleSnapshot[]> {
  const styles = await figma.getLocalTextStylesAsync()
  return styles.map((style) => ({
    id: style.id,
    name: style.name,
    family: style.fontName.family,
    weight: style.fontName.style,
    size: style.fontSize,
    // A style still set in pixels is converted to the proportion it renders at,
    // so an existing 24px-on-16px style compares equal to a 150% step rather
    // than reporting a change that would rewrite it to the identical result.
    lineHeightPercent: toPercent(style.lineHeight, style.fontSize),
    letterSpacing: style.letterSpacing.unit === 'PIXELS' ? style.letterSpacing.value : 0,
    paragraphSpacing: style.paragraphSpacing,
    textTransform: fromTextCase(style.textCase),
    generated: style.getPluginData(PLUGIN_DATA_KEY) === PLUGIN_DATA_VALUE,
  }))
}

/**
 * Deletes styles by id (SPEC §6).
 *
 * Only ever called with ids the user clicked Delete on. Deletion doesn't undo
 * cleanly in Figma, so there is deliberately no bulk or automatic path into
 * here — a style that vanished without being asked for is unrecoverable work.
 */
export async function deleteStyles(ids: string[]): Promise<StyleFailure[]> {
  const failures: StyleFailure[] = []
  for (const id of ids) {
    try {
      const style = await figma.getStyleByIdAsync(id)
      if (!style) {
        failures.push({ name: id, reason: 'Style no longer exists' })
        continue
      }
      style.remove()
    } catch (error) {
      failures.push({ name: id, reason: describeError(error) })
    }
  }
  return failures
}

function fromTextCase(textCase: TextCase): TextTransform {
  switch (textCase) {
    case 'UPPER':
      return 'uppercase'
    case 'LOWER':
      return 'lowercase'
    case 'TITLE':
      return 'capitalize'
    default:
      // SMALL_CAPS and friends have no equivalent in the model; treated as
      // unset so they read as a change rather than being silently preserved.
      return 'none'
  }
}

/**
 * Writes only the properties that differ, and reports whether anything changed.
 *
 * Patching in place rather than deleting and recreating is what lets text layers
 * keep their style link across a regeneration (SPEC §6).
 */
function applyToStyle(style: TextStyle, request: StyleRequest): boolean {
  let changed = false

  const fontName: FontName = { family: request.family, style: request.weight }
  if (style.fontName.family !== fontName.family || style.fontName.style !== fontName.style) {
    style.fontName = fontName
    changed = true
  }

  if (style.fontSize !== request.size) {
    style.fontSize = request.size
    changed = true
  }

  // AUTO unless the step states a percentage. Percent tracks the font size, so a
  // step resized later keeps its proportions instead of quietly tightening.
  const lineHeight: LineHeight =
    request.lineHeightPercent === undefined
      ? { unit: 'AUTO' }
      : { value: request.lineHeightPercent, unit: 'PERCENT' }
  if (!sameLineHeight(style.lineHeight, lineHeight)) {
    style.lineHeight = lineHeight
    changed = true
  }

  // Optional per-step fields: applied only when specified (SPEC §8). When absent
  // they are reset to Figma's default, so removing a value from the tokens takes
  // effect on the next run instead of lingering.
  const letterSpacing: LetterSpacing = { value: request.letterSpacing ?? 0, unit: 'PIXELS' }
  if (style.letterSpacing.unit !== 'PIXELS' || style.letterSpacing.value !== letterSpacing.value) {
    style.letterSpacing = letterSpacing
    changed = true
  }

  const paragraphSpacing = request.paragraphSpacing ?? 0
  if (style.paragraphSpacing !== paragraphSpacing) {
    style.paragraphSpacing = paragraphSpacing
    changed = true
  }

  const textCase = toTextCase(request.textTransform)
  if (style.textCase !== textCase) {
    style.textCase = textCase
    changed = true
  }

  return changed
}

function toPercent(lineHeight: LineHeight, fontSize: number): number | undefined {
  if (lineHeight.unit === 'AUTO') return undefined
  if (lineHeight.unit === 'PERCENT') return round(lineHeight.value)
  return fontSize > 0 ? round((lineHeight.value / fontSize) * 100) : undefined
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function sameLineHeight(a: LineHeight, b: LineHeight): boolean {
  if (a.unit !== b.unit) return false
  return a.unit === 'AUTO' || b.unit === 'AUTO' || a.value === b.value
}

function toTextCase(transform: TextTransform | undefined): TextCase {
  switch (transform) {
    case 'uppercase':
      return 'UPPER'
    case 'lowercase':
      return 'LOWER'
    case 'capitalize':
      return 'TITLE'
    case 'none':
    case undefined:
      return 'ORIGINAL'
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
