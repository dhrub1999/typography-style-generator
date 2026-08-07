import { GROUP_PRESETS, PRESETS, TOKENS, formatName, normaliseStyleName } from '../../core/naming'
import type { PatternError } from '../../core/naming'
import type { StyleCandidate } from '../../core/types'
import { parsePattern } from '../../core/naming'

/**
 * Preset buttons that populate an editable pattern field, with a live preview
 * underneath (SPEC §3). Errors render inline: a typo like `{wieght}` is caught
 * here rather than after 48 misnamed styles have landed in the file.
 */
export function NamePattern({
  pattern,
  onChange,
  sample,
  grouped = false,
}: {
  pattern: string
  onChange: (pattern: string) => void
  sample?: StyleCandidate
  /** Offers group-first presets, where the family is implied by the group. */
  grouped?: boolean
}) {
  const presets = grouped ? GROUP_PRESETS : PRESETS
  const parsed = parsePattern(pattern)
  const errors: PatternError[] = 'errors' in parsed ? parsed.errors : []
  const preview = 'errors' in parsed || !sample ? null : normaliseStyleName(formatName(parsed, sample))

  return (
    <div className="section">
      <h2>Name pattern</h2>

      <div className="presets">
        {presets.map((preset) => (
          <button
            key={preset.pattern}
            type="button"
            className={preset.pattern === pattern ? 'chip chip-active' : 'chip'}
            onClick={() => onChange(preset.pattern)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <input
        type="text"
        className="mono"
        value={pattern}
        aria-label="Name pattern"
        aria-invalid={errors.length > 0}
        onChange={(e) => onChange(e.target.value)}
      />

      {errors.length > 0 ? (
        <ul className="errors">
          {errors.map((error, index) => (
            <li key={index} className="danger">
              {error.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">
          {preview ? (
            <>
              Preview: <span className="mono">{preview}</span>
            </>
          ) : (
            <>Tokens: {TOKENS.map((token) => `{${token}}`).join(' ')} · filters: |lower |upper</>
          )}
        </p>
      )}
    </div>
  )
}
