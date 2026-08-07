import { pairSizesToLineHeights } from '../pairing'
import type { ScaleStep, TokenSet } from '../types'

/**
 * Shared machinery for the two JSON token formats (SPEC §2).
 *
 * DTCG and Tokens Studio disagree about spelling (`$value` vs `value`) and about
 * type names (`dimension` vs `fontSizes`), but they agree about shape: a nested
 * tree of tokens, alias references in `{dotted.path}` form, and an optional
 * composite typography token. So each format only has to flatten its tree into
 * `FlatToken[]`; everything after that is shared.
 */

export type TokenKind =
  | 'fontFamily'
  | 'fontWeight'
  | 'fontSize'
  | 'lineHeight'
  | 'letterSpacing'
  | 'paragraphSpacing'
  | 'typography'
  | 'other'

export type FlatToken = {
  /** Dotted path from the document root, e.g. `font.size.md`. */
  path: string
  kind: TokenKind
  value: unknown
}

export type ImportIssue = { path: string; message: string }

export type ImportSuccess = {
  tokens: TokenSet
  /** Recoverable problems. The import still succeeded; these are worth showing. */
  warnings: ImportIssue[]
}

export type ImportFailure = { errors: ImportIssue[] }

export type ImportResult = ImportSuccess | ImportFailure

export function isFailure(result: ImportResult): result is ImportFailure {
  return 'errors' in result
}

const ALIAS = /^\{([^{}]+)\}$/

/**
 * Resolves `{dotted.path}` references against the flattened token map.
 *
 * Chains are followed; a cycle stops rather than hanging, and an unresolvable
 * reference is reported by the path that used it, not by the path it pointed at
 * — the former is the one the user has to go and fix.
 */
export function resolveAliases(tokens: FlatToken[]): { tokens: FlatToken[]; warnings: ImportIssue[] } {
  const byPath = new Map(tokens.map((token) => [token.path, token]))
  const warnings: ImportIssue[] = []

  const resolve = (value: unknown, from: string, seen: Set<string>): unknown => {
    if (typeof value !== 'string') return value
    const match = value.match(ALIAS)
    if (!match) return value

    const target = match[1].trim()
    if (seen.has(target)) {
      warnings.push({ path: from, message: `Circular reference through {${target}}` })
      return undefined
    }
    const referenced = byPath.get(target)
    if (!referenced) {
      warnings.push({ path: from, message: `Reference {${target}} does not resolve` })
      return undefined
    }
    return resolve(referenced.value, from, new Set(seen).add(target))
  }

  const resolved = tokens.map((token) => {
    if (token.kind === 'typography' && isRecord(token.value)) {
      const composite: Record<string, unknown> = {}
      for (const [key, raw] of Object.entries(token.value)) {
        composite[key] = resolve(raw, token.path, new Set([token.path]))
      }
      return { ...token, value: composite }
    }
    return { ...token, value: resolve(token.value, token.path, new Set([token.path])) }
  })

  return { tokens: resolved, warnings }
}

const REM_BASE = 16

/**
 * Reads a dimension as pixels.
 *
 * Accepts every spelling the two formats produce in the wild: a bare number, a
 * `"16px"` string, an older unitless `"16"` string, and DTCG's newer
 * `{ value, unit }` object. `rem` is converted at the 16px browser default,
 * which is the only figure available without a document to ask.
 */
export function parseDimension(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined

  if (isRecord(value) && typeof value.value === 'number') {
    const unit = typeof value.unit === 'string' ? value.unit : 'px'
    return unit === 'rem' ? value.value * REM_BASE : value.value
  }

  if (typeof value === 'string') {
    const match = value.trim().match(/^(-?[\d.]+)\s*(px|rem|em)?$/i)
    if (!match) return undefined
    const amount = Number(match[1])
    if (!Number.isFinite(amount)) return undefined
    const unit = match[2]?.toLowerCase()
    return unit === 'rem' || unit === 'em' ? amount * REM_BASE : amount
  }

  return undefined
}

/**
 * Reads a line height as pixels, which needs the font size for context.
 *
 * DTCG types `lineHeight` as a unitless multiplier while most real files use a
 * dimension, and the two are indistinguishable by type alone. A bare number
 * below 4 is read as a multiplier: no design system sets 1.5px leading, and
 * none sets a 4× multiplier, so the two ranges don't overlap in practice.
 */
export function parseLineHeight(value: unknown, fontSize: number): number | undefined {
  if (typeof value === 'number' && value > 0 && value < 4) return round(value * fontSize)
  if (typeof value === 'string' && /^-?[\d.]+$/.test(value.trim())) {
    const amount = Number(value)
    if (amount > 0 && amount < 4) return round(amount * fontSize)
  }
  return parseDimension(value)
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

const NUMERIC_WEIGHTS: Record<number, string> = {
  100: 'Thin',
  200: 'ExtraLight',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
  800: 'ExtraBold',
  900: 'Black',
}

const KEYWORD_WEIGHTS: Record<string, string> = {
  thin: 'Thin',
  hairline: 'Thin',
  extralight: 'ExtraLight',
  ultralight: 'ExtraLight',
  light: 'Light',
  normal: 'Regular',
  regular: 'Regular',
  book: 'Regular',
  medium: 'Medium',
  semibold: 'SemiBold',
  demibold: 'SemiBold',
  bold: 'Bold',
  extrabold: 'ExtraBold',
  ultrabold: 'ExtraBold',
  black: 'Black',
  heavy: 'Black',
}

/**
 * Maps a token weight onto a Figma font *style* name.
 *
 * Anything unrecognised passes through untouched rather than being snapped to
 * the nearest known weight. Figma style names are open-ended — "Book", "Oblique"
 * and "Condensed Bold" are all real — and a wrong substitution here would be
 * exactly the silent lie SPEC §7 rules out, only harder to spot.
 */
export function toFontStyleName(value: unknown): string | undefined {
  if (typeof value === 'number') return NUMERIC_WEIGHTS[value] ?? String(value)
  if (typeof value !== 'string') return undefined

  const trimmed = value.trim()
  if (!trimmed) return undefined

  if (/^\d+$/.test(trimmed)) return NUMERIC_WEIGHTS[Number(trimmed)] ?? trimmed
  return KEYWORD_WEIGHTS[trimmed.toLowerCase().replace(/[\s\-_]/g, '')] ?? trimmed
}

/** DTCG allows a font-family stack; Figma takes exactly one family. */
export function toFontFamily(value: unknown): string | undefined {
  if (Array.isArray(value)) return toFontFamily(value[0])
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

/**
 * Reduces flattened tokens to a `TokenSet`.
 *
 * Composite typography tokens win when present: they state the size and line
 * height that actually belong together, which is the ambiguity SPEC §2.1 exists
 * to resolve. Only when a file has none does this fall back to pairing loose
 * primitives, reusing the same engine as the Variables source.
 */
export function reduceTokens(tokens: FlatToken[]): ImportSuccess {
  const composites = tokens.filter((token) => token.kind === 'typography')
  return composites.length > 0 ? fromComposites(composites) : fromPrimitives(tokens)
}

function fromComposites(composites: FlatToken[]): ImportSuccess {
  const warnings: ImportIssue[] = []
  const families = new Set<string>()
  const weights = new Set<string>()
  const scale = new Map<string, ScaleStep>()
  const prefix = commonPathPrefix(composites.map((token) => token.path))

  for (const token of composites) {
    if (!isRecord(token.value)) {
      warnings.push({ path: token.path, message: 'Typography token has no object value' })
      continue
    }

    const family = toFontFamily(token.value.fontFamily)
    const weight = toFontStyleName(token.value.fontWeight)
    const size = parseDimension(token.value.fontSize)

    if (family) families.add(family)
    if (weight) weights.add(weight)

    if (size === undefined) {
      warnings.push({ path: token.path, message: 'Could not read fontSize' })
      continue
    }

    const lineHeight = parseLineHeight(token.value.lineHeight, size)
    if (lineHeight === undefined) {
      warnings.push({
        path: token.path,
        message: `Could not read lineHeight; falling back to ${size}px`,
      })
    }

    const letterSpacing = parseDimension(token.value.letterSpacing)
    const step: ScaleStep = {
      name: stripPrefix(token.path, prefix),
      size,
      lineHeight: lineHeight ?? size,
      ...(letterSpacing !== undefined && letterSpacing !== 0 && { letterSpacing }),
    }

    // Two composites differing only by family or weight describe one scale step;
    // the product puts those axes back.
    const key = `${step.size}/${step.lineHeight}/${step.letterSpacing ?? 0}`
    if (!scale.has(key)) scale.set(key, step)
  }

  return {
    tokens: { families: [...families], weights: [...weights], scale: [...scale.values()] },
    warnings,
  }
}

function fromPrimitives(tokens: FlatToken[]): ImportSuccess {
  const warnings: ImportIssue[] = []
  const families: string[] = []
  const weights: string[] = []
  const sizes: { id: string; name: string; value: number }[] = []
  const lineHeights: { id: string; name: string; value: number }[] = []
  /** Keyed by path tail, so `letterSpacing.caps` finds `fontSize.caps`. */
  const letterSpacings = new Map<string, number>()

  for (const token of tokens) {
    switch (token.kind) {
      case 'letterSpacing': {
        const value = parseDimension(token.value)
        if (value !== undefined) letterSpacings.set(pathTail(token.path), value)
        break
      }
      case 'fontFamily': {
        const family = toFontFamily(token.value)
        if (family) families.push(family)
        break
      }
      case 'fontWeight': {
        const weight = toFontStyleName(token.value)
        if (weight) weights.push(weight)
        break
      }
      case 'fontSize': {
        const size = parseDimension(token.value)
        if (size === undefined) warnings.push({ path: token.path, message: 'Could not read size' })
        else sizes.push({ id: token.path, name: token.path, value: size })
        break
      }
      case 'lineHeight': {
        const value = parseDimension(token.value)
        if (value === undefined) {
          warnings.push({
            path: token.path,
            message: 'Line height is a bare multiplier with no size to apply it to',
          })
        } else {
          lineHeights.push({ id: token.path, name: token.path, value })
        }
        break
      }
    }
  }

  const pairing = pairSizesToLineHeights(sizes, lineHeights)
  if (pairing.hasInferred) {
    warnings.push({
      path: '',
      message:
        'This file has no composite typography tokens, so some sizes were paired with line heights by sorted order. Check the scale before generating.',
    })
  }

  const prefix = commonPathPrefix(sizes.map((size) => size.name))
  return {
    tokens: {
      families: [...new Set(families)],
      weights: [...new Set(weights)],
      scale: pairing.steps.map((step) => {
        const letterSpacing = letterSpacings.get(pathTail(step.sizeVar.name))
        return {
          name: stripPrefix(step.sizeVar.name, prefix),
          size: step.sizeVar.value,
          lineHeight: step.lineHeightVar?.value ?? step.sizeVar.value,
          // 0 is Figma's default, so it carries no information — treated as
          // absent on both sides of the round trip rather than half of each.
          ...(letterSpacing !== undefined && letterSpacing !== 0 && { letterSpacing }),
        }
      }),
    },
    warnings,
  }
}

/**
 * Drops the leading category segment, so a size and its letter spacing meet:
 * `fontSize.heading.h4` and `letterSpacing.heading.h4` both become `heading.h4`.
 */
function pathTail(path: string): string {
  const segments = path.split('.')
  return segments.length > 1 ? segments.slice(1).join('.') : path
}

/**
 * The dotted prefix every path shares, so `typography.heading.h4` and
 * `typography.body.md` become `heading/h4` and `body/md` — which then nest as
 * folders in Figma's style list (SPEC §1).
 */
export function commonPathPrefix(paths: string[]): string[] {
  if (paths.length === 0) return []
  const split = paths.map((path) => path.split('.'))
  const prefix: string[] = []

  for (let index = 0; index < split[0].length - 1; index += 1) {
    const segment = split[0][index]
    // Never consume a path's last segment; a step needs a name of its own.
    if (!split.every((parts) => parts.length > index + 1 && parts[index] === segment)) break
    prefix.push(segment)
  }
  return prefix
}

function stripPrefix(path: string, prefix: string[]): string {
  return path.split('.').slice(prefix.length).join('/')
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
