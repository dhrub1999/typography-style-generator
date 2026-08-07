import { buildCandidates } from './combinations'
import { formatName, normaliseStyleName, type ParsedPattern } from './naming'
import type { GeneratedStyle, StyleGroup, TokenSet } from './types'

/** family → available style names. Structurally the shared `FontIndex`. */
export type FontAvailability = Record<string, string[]>

export type Resolution = {
  styles: GeneratedStyle[]
  /**
   * Names produced by more than one combination. Left in the list rather than
   * silently dropped — the fix is a better pattern, and the user has to see the
   * clash to know that. Without `{family}` in the pattern, every family collapses
   * onto the same style and the last one silently wins.
   */
  duplicateNames: string[]
}

/**
 * Turns a token set into the named, availability-checked list the preview shows.
 *
 * Pure: font availability arrives as data so this stays testable outside Figma.
 * When `fonts` is undefined (the index hasn't loaded yet) nothing is marked
 * unavailable, rather than everything.
 */
export function resolveStyles(
  tokens: TokenSet,
  pattern: ParsedPattern,
  fonts?: FontAvailability,
  groups?: StyleGroup[],
): Resolution {
  const seen = new Map<string, number>()

  const styles = buildCandidates(tokens, groups).map((candidate): GeneratedStyle => {
    const name = normaliseStyleName(formatName(pattern, candidate))
    seen.set(name, (seen.get(name) ?? 0) + 1)
    const unavailableReason = describeUnavailable(candidate.family, candidate.weight, fonts)
    return unavailableReason ? { ...candidate, name, unavailableReason } : { ...candidate, name }
  })

  const duplicateNames = [...seen.entries()].filter(([, count]) => count > 1).map(([name]) => name)
  return { styles, duplicateNames }
}

function describeUnavailable(
  family: string,
  weight: string,
  fonts: FontAvailability | undefined,
): string | undefined {
  if (!fonts) return undefined
  const styles = fonts[family]
  if (!styles) return `${family} is not available`
  if (!styles.includes(weight)) return `${family} has no ${weight} weight`
  return undefined
}

/** The distinct `family × weight` faces that are missing, for the preview banner (SPEC §7). */
export function unavailablePairs(styles: GeneratedStyle[]): { pair: string; reason: string; count: number }[] {
  const byPair = new Map<string, { pair: string; reason: string; count: number }>()
  for (const style of styles) {
    if (!style.unavailableReason) continue
    const pair = `${style.family} / ${style.weight}`
    const entry = byPair.get(pair)
    if (entry) entry.count += 1
    else byPair.set(pair, { pair, reason: style.unavailableReason, count: 1 })
  }
  return [...byPair.values()]
}
