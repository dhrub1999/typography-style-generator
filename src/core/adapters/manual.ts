import type { ScaleStep, TokenSet } from '../types'

/**
 * The manual-entry adapter (SPEC §2).
 *
 * Zero setup, works in any file, and the demo path. Like every adapter its only
 * job is to produce a `TokenSet`; nothing downstream knows where the values
 * came from.
 */

/**
 * Parses a comma-separated axis (`"Inter, Poppins"`).
 *
 * Deduplicates and drops empties, so a trailing comma while typing doesn't add a
 * blank family that would generate a style named `/Regular/14`.
 */
export function parseTokenList(value: string): string[] {
  const seen = new Set<string>()
  for (const part of value.split(',')) {
    const trimmed = part.trim()
    if (trimmed) seen.add(trimmed)
  }
  return [...seen]
}

export function manualTokenSet(families: string, weights: string, scale: ScaleStep[]): TokenSet {
  return { families: parseTokenList(families), weights: parseTokenList(weights), scale }
}
