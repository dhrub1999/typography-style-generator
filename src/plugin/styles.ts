import type { GenerateResult, StyleRequest } from '../shared/messages'
import type { TextTransform } from '../core/types'
import { faceKey, loadFonts } from './fonts'

/** Namespace for the plugin data that marks a style as ours (SPEC §6, used by regeneration). */
export const PLUGIN_DATA_KEY = 'generatedBy'
export const PLUGIN_DATA_VALUE = 'typography-style-generator'

/** How many styles to write between yields, so the sandbox stays responsive. */
const CHUNK_SIZE = 25

export async function generateStyles(
  requests: StyleRequest[],
  onProgress: (done: number, total: number) => void,
): Promise<GenerateResult> {
  const result: GenerateResult = { created: 0, updated: 0, unchanged: 0, skipped: [], failed: [] }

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
        if (previous) {
          result[applyToStyle(previous, request) ? 'updated' : 'unchanged'] += 1
        } else {
          const style = figma.createTextStyle()
          style.name = request.name
          style.setPluginData(PLUGIN_DATA_KEY, PLUGIN_DATA_VALUE)
          applyToStyle(style, request)
          existing.set(request.name, style)
          result.created += 1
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

async function readExistingStyles(): Promise<Map<string, TextStyle>> {
  const styles = await figma.getLocalTextStylesAsync()
  return new Map(styles.map((style) => [style.name, style]))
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

  const lineHeight: LineHeight = { value: request.lineHeight, unit: 'PIXELS' }
  if (style.lineHeight.unit !== 'PIXELS' || style.lineHeight.value !== lineHeight.value) {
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
