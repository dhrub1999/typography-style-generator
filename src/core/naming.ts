import type { ScaleStep, StyleCandidate } from './types'

/**
 * The naming engine (SPEC §3).
 *
 * A pattern is literal text with `{token}` placeholders, optionally filtered:
 * `{family}/{weight}/{step}` → `Inter/Regular/14`, `{step|upper}` → `XS`.
 * A `/` in the output creates folder nesting in Figma's style list, which is how
 * a scale step named `Heading/H4` reaches semantic naming with no extra machinery.
 */

export const TOKENS = ['group', 'family', 'weight', 'size', 'lineHeight', 'step'] as const
export type TokenName = (typeof TOKENS)[number]

export const FILTERS = ['lower', 'upper', 'capitalize'] as const
export type FilterName = (typeof FILTERS)[number]

export const PRESETS = [
  { label: 'Family / Weight / Step', pattern: '{family}/{weight}/{step}' },
  { label: 'Weight Step', pattern: '{weight} {step}' },
  { label: 'Typography / Family / Weight / Step', pattern: 'Typography/{family}/{weight}/{step}' },
] as const

/**
 * Offered instead of PRESETS once groups are in use.
 *
 * With a group per role the family is implied by the group, so `Heading/Bold/40`
 * says more than `Gambetta/Bold/40` and stays right if the face is ever swapped.
 */
export const GROUP_PRESETS = [
  { label: 'Group / Weight / Step', pattern: '{group}/{weight}/{step}' },
  { label: 'Group / Step / Weight', pattern: '{group}/{step}/{weight}' },
  { label: 'Group / Family / Weight / Step', pattern: '{group}/{family}/{weight}/{step}' },
] as const

type Segment = { literal: string } | { token: TokenName; filter?: FilterName }

export type PatternError = {
  message: string
  /** Character offset into the pattern, for pointing at the mistake. */
  index: number
}

export type ParsedPattern = { segments: Segment[] }

const PLACEHOLDER = /\{([^{}]*)\}/g

/**
 * Parses a pattern into segments, or returns every problem found.
 *
 * Unknown tokens are errors rather than silently-empty output: a pattern with a
 * typo would otherwise generate 48 styles named `Inter//14` and only reveal the
 * mistake after they had all landed in the file.
 */
export function parsePattern(pattern: string): ParsedPattern | { errors: PatternError[] } {
  const segments: Segment[] = []
  const errors: PatternError[] = []
  let cursor = 0

  for (const match of pattern.matchAll(PLACEHOLDER)) {
    const index = match.index
    if (index > cursor) segments.push({ literal: pattern.slice(cursor, index) })
    cursor = index + match[0].length

    const [rawToken, rawFilter, ...extra] = match[1].split('|')
    const token = rawToken.trim()
    const filter = rawFilter?.trim()

    if (!isToken(token)) {
      errors.push({
        message: token
          ? `Unknown token "${token}". Available: ${TOKENS.map((t) => `{${t}}`).join(', ')}`
          : 'Empty placeholder',
        index,
      })
      continue
    }
    if (extra.length > 0) {
      errors.push({ message: `Only one filter is allowed per token`, index })
      continue
    }
    if (filter !== undefined && !isFilter(filter)) {
      errors.push({
        message: `Unknown filter "${filter}". Available: ${FILTERS.join(', ')}`,
        index,
      })
      continue
    }

    segments.push(filter === undefined ? { token } : { token, filter })
  }

  if (cursor < pattern.length) segments.push({ literal: pattern.slice(cursor) })

  const unmatched = findUnmatchedBrace(pattern)
  if (unmatched !== null) {
    errors.push({ message: 'Unmatched brace', index: unmatched })
  }

  if (errors.length > 0) return { errors }
  return { segments }
}

/** The scale step's display name, falling back to its size (SPEC §1). */
export function stepLabel(step: ScaleStep): string {
  const name = step.name?.trim()
  return name ? name : String(step.size)
}

export function formatName(parsed: ParsedPattern, candidate: StyleCandidate): string {
  return parsed.segments
    .map((segment) => {
      if ('literal' in segment) return segment.literal
      return applyFilter(tokenValue(segment.token, candidate), segment.filter)
    })
    .join('')
}

/**
 * Names every candidate. Figma treats consecutive slashes and leading/trailing
 * whitespace around them as meaningful, so the result is normalised: empty path
 * segments collapse rather than producing a nameless folder in the style list.
 */
export function formatNames(parsed: ParsedPattern, candidates: StyleCandidate[]): string[] {
  return candidates.map((candidate) => normaliseStyleName(formatName(parsed, candidate)))
}

export function normaliseStyleName(name: string): string {
  return name
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join('/')
}

function tokenValue(token: TokenName, candidate: StyleCandidate): string {
  switch (token) {
    case 'family':
      return candidate.family
    case 'weight':
      return candidate.weight
    case 'size':
      return String(candidate.step.size)
    case 'lineHeight':
      return candidate.step.lineHeightPercent === undefined
        ? 'auto'
        : `${candidate.step.lineHeightPercent}`
    case 'step':
      return stepLabel(candidate.step)
    case 'group':
      // Empty when groups are off; normaliseStyleName then collapses the gap
      // rather than leaving a nameless folder in the style list.
      return candidate.group ?? ''
  }
}

function applyFilter(value: string, filter: FilterName | undefined): string {
  switch (filter) {
    case 'lower':
      return value.toLowerCase()
    case 'upper':
      return value.toUpperCase()
    case 'capitalize':
      return value.replace(/\b\p{L}/gu, (c) => c.toUpperCase())
    case undefined:
      return value
  }
}

function isToken(value: string): value is TokenName {
  return (TOKENS as readonly string[]).includes(value)
}

function isFilter(value: string): value is FilterName {
  return (FILTERS as readonly string[]).includes(value)
}

/** Returns the offset of the first brace that isn't part of a `{token}` pair. */
function findUnmatchedBrace(pattern: string): number | null {
  const stripped = pattern.replace(PLACEHOLDER, (match) => ' '.repeat(match.length))
  const index = stripped.search(/[{}]/)
  return index === -1 ? null : index
}
