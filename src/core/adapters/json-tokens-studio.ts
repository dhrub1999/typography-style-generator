import { isRecord, type FlatToken, type TokenKind } from './json-common'

/**
 * Flattens a Tokens Studio export (SPEC §2).
 *
 * Same tree shape as DTCG, three differences: `value`/`type` without the `$`
 * sigil, plural type names (`fontSizes`, `lineHeights`), and a top level of
 * *token sets* (`global`, `light`, `semantic`…) rather than tokens.
 */

const KIND_BY_TYPE: Record<string, TokenKind> = {
  fontfamilies: 'fontFamily',
  fontfamily: 'fontFamily',
  fontweights: 'fontWeight',
  fontweight: 'fontWeight',
  fontsizes: 'fontSize',
  fontsize: 'fontSize',
  lineheights: 'lineHeight',
  lineheight: 'lineHeight',
  letterspacing: 'letterSpacing',
  paragraphspacing: 'paragraphSpacing',
  typography: 'typography',
}

/** Tokens Studio metadata that is not a token set. */
const METADATA_KEYS = new Set(['$themes', '$metadata'])

export function looksLikeTokensStudio(document: unknown): boolean {
  return isRecord(document) && hasBareValue(document)
}

function hasBareValue(node: Record<string, unknown>, depth = 0): boolean {
  if (depth > 8) return false
  if ('value' in node && 'type' in node) return true
  return Object.entries(node).some(
    ([key, value]) => !METADATA_KEYS.has(key) && isRecord(value) && hasBareValue(value, depth + 1),
  )
}

export function flattenTokensStudio(document: unknown): FlatToken[] {
  const tokens: FlatToken[] = []
  if (!isRecord(document)) return tokens

  const walk = (node: Record<string, unknown>, path: string[]) => {
    if ('value' in node) {
      const type = typeof node.type === 'string' ? node.type : undefined
      tokens.push({ path: path.join('.'), kind: toKind(type, path), value: node.value })
      return
    }
    for (const [key, value] of Object.entries(node)) {
      if (METADATA_KEYS.has(key) || !isRecord(value)) continue
      walk(value, [...path, key])
    }
  }

  // Token-set names are an organisational layer, not part of a token's identity,
  // so they are dropped from the path rather than becoming a style-name folder.
  for (const [setName, set] of Object.entries(document)) {
    if (METADATA_KEYS.has(setName) || !isRecord(set)) continue
    walk(set, [])
  }

  return tokens
}

function toKind(type: string | undefined, path: string[]): TokenKind {
  const declared = type && KIND_BY_TYPE[type.toLowerCase().replace(/[\s\-_]/g, '')]
  if (declared) return declared

  const haystack = path.join('.').toLowerCase().replace(/[\s\-_]/g, '')
  if (haystack.includes('lineheight') || haystack.includes('leading')) return 'lineHeight'
  if (haystack.includes('letterspacing') || haystack.includes('tracking')) return 'letterSpacing'
  if (haystack.includes('fontsize') || haystack.includes('size')) return 'fontSize'
  if (haystack.includes('fontfamily') || haystack.includes('family')) return 'fontFamily'
  if (haystack.includes('fontweight') || haystack.includes('weight')) return 'fontWeight'
  return 'other'
}
