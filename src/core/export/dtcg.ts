import { stepLabel } from '../naming'
import type { TokenSet } from '../types'

/**
 * Exports the resolved `TokenSet` back to DTCG JSON (SPEC §8).
 *
 * Written as primitives rather than composite typography tokens, because a
 * `TokenSet` *is* three primitive axes — emitting the `families × weights ×
 * scale` product as composites would invent tokens the user never had, and blow
 * a 48-style set up into 48 typography tokens.
 *
 * Size and line height are emitted under matching names (`fontSize/md`,
 * `lineHeight/md`) so re-importing matches them by name. Line height is written
 * as DTCG's unitless multiplier — 150% becomes 1.5 — and steps left on AUTO
 * simply have no line-height token at all.
 *
 * Two limits worth stating, both from DTCG rather than from this code. Its
 * typography model has no text-case or paragraph-spacing concept, so
 * `textTransform` and `paragraphSpacing` are not represented and do not survive
 * a round trip; they would need a vendor `$extensions` block to carry. And the
 * re-imported scale comes back sorted ascending by size, which is a
 * normalisation rather than a loss.
 */

type DtcgToken = { $type: string; $value: string | number }

// `number` is a DTCG type but not one this plugin's importer keys off; the
// lineHeight kind is recovered from the token path on the way back in.
type DtcgGroup = { [key: string]: DtcgToken | DtcgGroup }

export function exportToDtcg(tokens: TokenSet): string {
  return JSON.stringify(buildDtcg(tokens), null, 2)
}

export function buildDtcg(tokens: TokenSet): DtcgGroup {
  const document: DtcgGroup = {}

  if (tokens.families.length > 0) {
    document.fontFamily = fromEntries(
      tokens.families.map((family) => [slug(family), { $type: 'fontFamily', $value: family }]),
    )
  }

  if (tokens.weights.length > 0) {
    document.fontWeight = fromEntries(
      tokens.weights.map((weight) => [slug(weight), { $type: 'fontWeight', $value: weight }]),
    )
  }

  const names = uniqueStepNames(tokens)

  document.fontSize = fromEntries(
    tokens.scale.map((step, index) => [
      names[index],
      { $type: 'dimension', $value: `${step.size}px` },
    ]),
  )

  // Emitted as DTCG's unitless multiplier, which is what the spec types
  // lineHeight as. Steps left on AUTO simply have no token.
  const leaded = tokens.scale.flatMap((step, index) =>
    step.lineHeightPercent === undefined
      ? []
      : [[names[index], { $type: 'number', $value: step.lineHeightPercent / 100 }] as [string, DtcgToken]],
  )
  if (leaded.length > 0) document.lineHeight = fromEntries(leaded)

  // 0 is Figma's default and carries no information, so it is omitted here and
  // read as absent on import — the round trip normalises rather than half-keeps.
  const spaced = tokens.scale.flatMap((step, index) =>
    step.letterSpacing === undefined || step.letterSpacing === 0
      ? []
      : [
          [names[index], { $type: 'dimension', $value: `${step.letterSpacing}px` }] as [
            string,
            DtcgToken,
          ],
        ],
  )
  if (spaced.length > 0) document.letterSpacing = fromEntries(spaced)

  return document
}

/**
 * Step names, made unique and safe as object keys.
 *
 * A step name may contain `/` for Figma folder nesting, which would read as a
 * group separator on re-import — so slashes become nested groups here, which is
 * exactly how they should round-trip.
 */
function uniqueStepNames(tokens: TokenSet): string[] {
  const used = new Set<string>()
  return tokens.scale.map((step) => {
    const base = slug(stepLabel(step))
    let name = base
    let suffix = 2
    while (used.has(name)) {
      name = `${base}-${suffix}`
      suffix += 1
    }
    used.add(name)
    return name
  })
}

/** Builds a nested group from `a/b` style keys, so folders survive the export. */
function fromEntries(entries: [string, DtcgToken][]): DtcgGroup {
  const group: DtcgGroup = {}
  for (const [key, token] of entries) {
    const segments = key.split('/').filter(Boolean)
    let cursor = group
    for (const segment of segments.slice(0, -1)) {
      const next = cursor[segment]
      cursor = isGroup(next) ? next : (cursor[segment] = {})
    }
    cursor[segments[segments.length - 1] ?? key] = token
  }
  return group
}

function isGroup(value: DtcgToken | DtcgGroup | undefined): value is DtcgGroup {
  return typeof value === 'object' && value !== null && !('$value' in value)
}

/** Lowercases and hyphenates, keeping `/` so nesting survives. */
function slug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
