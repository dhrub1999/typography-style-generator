import { useRef } from 'react'
import type { JsonImportResult } from '../../core/adapters/json'
import { isJsonImportFailure } from '../../core/adapters/json'

const FORMAT_LABELS = { dtcg: 'DTCG', 'tokens-studio': 'Tokens Studio' } as const

/**
 * JSON token import (SPEC §2): paste or file upload, both formats.
 *
 * The format is detected rather than asked for, and problems are reported by
 * token path — "Not valid JSON" alone leaves the user hunting through a file
 * that may be thousands of lines long.
 */
export function JsonImport({
  text,
  result,
  onTextChange,
  onImport,
}: {
  text: string
  result?: JsonImportResult
  onTextChange: (text: string) => void
  onImport: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)

  const readFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => onTextChange(String(reader.result ?? ''))
    reader.readAsText(file)
  }

  const errors = result && isJsonImportFailure(result) ? result.errors : []
  const success = result && !isJsonImportFailure(result) ? result : undefined

  return (
    <div className="section">
      <div className="row spread">
        <h2>Token file</h2>
        <div className="row">
          <button type="button" className="btn-tertiary" onClick={() => fileInput.current?.click()}>
            Choose file…
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              readFile(e.target.files?.[0])
              // Clear, so choosing the same file twice fires change again.
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <textarea
        value={text}
        spellCheck={false}
        aria-label="Token JSON"
        placeholder='Paste DTCG or Tokens Studio JSON here, or choose a file.'
        onChange={(e) => onTextChange(e.target.value)}
      />

      <div className="row spread">
        <span className="hint">
          {success ? (
            <>
              Imported as <strong>{FORMAT_LABELS[success.format]}</strong> ·{' '}
              {success.tokens.families.length} families, {success.tokens.weights.length} weights,{' '}
              {success.tokens.scale.length} steps
            </>
          ) : (
            'DTCG and Tokens Studio are both recognised.'
          )}
        </span>
        <button type="button" className="btn-secondary" disabled={!text.trim()} onClick={onImport}>
          Import
        </button>
      </div>

      {errors.length > 0 && (
        <ul className="errors">
          {errors.map((issue, index) => (
            <li key={index} className="danger">
              {issue.path && <span className="mono">{issue.path}</span>}
              {issue.path && ' — '}
              {issue.message}
            </li>
          ))}
        </ul>
      )}

      {success && success.warnings.length > 0 && (
        <div className="banner">
          <span>⚠</span>
          <ul className="errors">
            {success.warnings.map((issue, index) => (
              <li key={index}>
                {issue.path && <span className="mono">{issue.path}</span>}
                {issue.path && ' — '}
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
