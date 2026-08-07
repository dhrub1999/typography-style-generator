import type { TokenSet } from '../types'
import { reduceTokens, resolveAliases, type ImportIssue } from './json-common'
import { flattenDtcg, looksLikeDtcg } from './json-dtcg'
import { flattenTokensStudio, looksLikeTokensStudio } from './json-tokens-studio'

export type JsonFormat = 'dtcg' | 'tokens-studio'

export type JsonImportSuccess = {
  format: JsonFormat
  tokens: TokenSet
  warnings: ImportIssue[]
}

export type JsonImportResult = JsonImportSuccess | { errors: ImportIssue[] }

export function isJsonImportFailure(
  result: JsonImportResult,
): result is { errors: ImportIssue[] } {
  return 'errors' in result
}

/**
 * Parses a pasted or uploaded token file (SPEC §2).
 *
 * The format is detected from the document's shape rather than asked for: DTCG
 * marks tokens with `$value`, Tokens Studio with a bare `value` + `type` pair,
 * and no real file uses both. DTCG is tried first because a Tokens Studio export
 * never contains `$value`, so a match there is unambiguous.
 */
export function importJson(text: string): JsonImportResult {
  const trimmed = text.trim()
  if (!trimmed) return { errors: [{ path: '', message: 'Nothing to import' }] }

  let document: unknown
  try {
    document = JSON.parse(trimmed)
  } catch (error) {
    return {
      errors: [{ path: '', message: `Not valid JSON: ${describe(error)}` }],
    }
  }

  const detected = detectFormat(document)
  if (!detected) {
    return {
      errors: [
        {
          path: '',
          message:
            'Unrecognised token file. Expected DTCG tokens with "$value", or a Tokens Studio export with "value" and "type".',
        },
      ],
    }
  }

  const flat = detected === 'dtcg' ? flattenDtcg(document) : flattenTokensStudio(document)
  if (flat.length === 0) {
    return { errors: [{ path: '', message: 'No tokens found in the file' }] }
  }

  const { tokens: resolved, warnings: aliasWarnings } = resolveAliases(flat)
  const { tokens, warnings } = reduceTokens(resolved)

  if (tokens.scale.length === 0) {
    return {
      errors: [
        {
          path: '',
          message:
            'No font sizes found. The file needs either composite typography tokens or font-size tokens.',
        },
      ],
    }
  }

  return { format: detected, tokens, warnings: [...aliasWarnings, ...warnings] }
}

function detectFormat(document: unknown): JsonFormat | undefined {
  if (looksLikeDtcg(document)) return 'dtcg'
  if (looksLikeTokensStudio(document)) return 'tokens-studio'
  return undefined
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
