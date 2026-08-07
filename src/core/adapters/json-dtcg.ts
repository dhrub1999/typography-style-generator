import { isRecord, type FlatToken, type TokenKind } from './json-common'

/**
 * Flattens a DTCG document (SPEC §2).
 *
 * A token is any object carrying `$value`. Everything else is a group, and a
 * group's `$type` is inherited by descendants that don't declare their own —
 * which is how most real files avoid repeating `"$type": "dimension"` on every
 * size.
 */

const KIND_BY_TYPE: Record<string, TokenKind> = {
  fontfamily: 'fontFamily',
  fontweight: 'fontWeight',
  fontsize: 'fontSize',
  lineheight: 'lineHeight',
  letterspacing: 'letterSpacing',
  paragraphspacing: 'paragraphSpacing',
  typography: 'typography',
}

export function looksLikeDtcg(document: unknown): boolean {
  return isRecord(document) && hasDollarValue(document)
}

function hasDollarValue(node: Record<string, unknown>, depth = 0): boolean {
  if (depth > 8) return false
  if ('$value' in node) return true
  return Object.entries(node).some(
    ([key, value]) => !key.startsWith('$') && isRecord(value) && hasDollarValue(value, depth + 1),
  )
}

export function flattenDtcg(document: unknown): FlatToken[] {
  const tokens: FlatToken[] = []
  if (!isRecord(document)) return tokens

  const walk = (node: Record<string, unknown>, path: string[], inheritedType: string | undefined) => {
    const declaredType = typeof node.$type === 'string' ? node.$type : undefined
    const type = declaredType ?? inheritedType

    if ('$value' in node) {
      tokens.push({ path: path.join('.'), kind: toKind(type, path), value: node.$value })
      return
    }

    for (const [key, value] of Object.entries(node)) {
      // `$description`, `$extensions` and friends are metadata, never tokens.
      if (key.startsWith('$') || !isRecord(value)) continue
      walk(value, [...path, key], type)
    }
  }

  walk(document, [], undefined)
  return tokens
}

/**
 * Reads the token's kind from `$type`, falling back to its path.
 *
 * The declared type always wins where it is decisive. DTCG's `dimension` is not:
 * sizes, line heights and letter spacing all share it, and it is deliberately
 * absent from KIND_BY_TYPE so those fall through to the path. The path also
 * covers files predating `$type` altogether, which are still common.
 */
function toKind(type: string | undefined, path: string[]): TokenKind {
  const declared = type && KIND_BY_TYPE[type.toLowerCase().replace(/[\s\-_]/g, '')]
  if (declared) return declared

  const haystack = path.join('.').toLowerCase().replace(/[\s\-_]/g, '')
  if (haystack.includes('lineheight') || haystack.includes('leading')) return 'lineHeight'
  if (haystack.includes('letterspacing') || haystack.includes('tracking')) return 'letterSpacing'
  if (haystack.includes('paragraphspacing')) return 'paragraphSpacing'
  if (haystack.includes('fontsize') || haystack.includes('size')) return 'fontSize'
  if (haystack.includes('fontfamily') || haystack.includes('family')) return 'fontFamily'
  if (haystack.includes('fontweight') || haystack.includes('weight')) return 'fontWeight'
  return 'other'
}
