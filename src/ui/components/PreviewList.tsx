import type { GeneratedStyle } from '../../core/types'
import { unavailablePairs } from '../../core/resolve'

/**
 * Every resulting style name with a per-row toggle (SPEC §4).
 *
 * Nothing is written before this list has been seen: it is where a naming mistake
 * gets caught, and where combinations nobody wants (`Bold/xs`) get dropped.
 * Unavailable faces are shown greyed with the reason rather than hidden, so the
 * count never silently disagrees with what the user asked for (SPEC §7).
 */
export function PreviewList({
  styles,
  deselected,
  duplicateNames,
  bindingsByKey,
  onToggle,
  onSetAll,
}: {
  styles: GeneratedStyle[]
  deselected: ReadonlySet<string>
  duplicateNames: string[]
  /** Style key → fields that will bind to a variable. Absent for other sources. */
  bindingsByKey?: Record<string, string[]>
  onToggle: (key: string) => void
  onSetAll: (selected: boolean) => void
}) {
  const missing = unavailablePairs(styles)
  const selectable = styles.filter((style) => !style.unavailableReason)
  const selectedCount = selectable.filter((style) => !deselected.has(style.key)).length
  const duplicates = new Set(duplicateNames)

  return (
    <div className="section">
      <div className="row spread">
        <h2>
          {styles.length} {styles.length === 1 ? 'style' : 'styles'} — {selectedCount} selected
        </h2>
        <div className="row">
          <button type="button" className="btn-tertiary" onClick={() => onSetAll(true)}>
            All
          </button>
          <button type="button" className="btn-tertiary" onClick={() => onSetAll(false)}>
            None
          </button>
        </div>
      </div>

      {missing.map((entry) => (
        <div key={entry.pair} className="banner">
          <span>⚠</span>
          <span>
            <strong>{entry.pair}</strong> — not available. {entry.count}{' '}
            {entry.count === 1 ? 'style' : 'styles'} will be skipped.
          </span>
        </div>
      ))}

      {bindingsByKey && Object.keys(bindingsByKey).length > 0 && (
        <p className="hint">
          🔗 marks fields bound to their source variables rather than copied.
          Changing a variable then updates every style using it, with no re-run.
        </p>
      )}

      {duplicateNames.length > 0 && (
        <div className="banner">
          <span>⚠</span>
          <span>
            {duplicateNames.length} {duplicateNames.length === 1 ? 'name is' : 'names are'} produced by
            more than one combination. Add another token to the pattern, or only one of each will
            survive.
          </span>
        </div>
      )}

      <ul className="preview">
        {styles.map((style) => {
          const unavailable = Boolean(style.unavailableReason)
          const checked = !unavailable && !deselected.has(style.key)
          const bound = bindingsByKey?.[style.key]
          return (
            <li key={style.key} className={unavailable ? 'preview-row unavailable' : 'preview-row'}>
              <label title={style.unavailableReason}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={unavailable}
                  onChange={() => onToggle(style.key)}
                />
                <span className="preview-name mono">{style.name}</span>
                {bound && !unavailable && (
                  <span
                    className="link-badge"
                    title={`Bound to variables: ${bound.join(', ')}. These stay live — changing the variable updates the style.`}
                  >
                    🔗
                  </span>
                )}
                {duplicates.has(style.name) && !unavailable && (
                  <span className="tag tag-warning">duplicate</span>
                )}
                <span className="preview-metrics hint mono">
                  {style.step.size}
                  {style.step.lineHeightPercent !== undefined && `/${style.step.lineHeightPercent}%`}
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      {styles.length === 0 && (
        <p className="hint">Add at least one family, one weight, and one scale step.</p>
      )}

      {styles.length > 0 && selectable.length === 0 && (
        <div className="banner">
          <span>⚠</span>
          <span>
            None of these font faces are installed, so there is nothing to generate. Check the family
            names against Figma&rsquo;s font list — they must match exactly, including case.
          </span>
        </div>
      )}

      {selectable.length > 0 && selectedCount === 0 && (
        <p className="hint">Nothing selected. Tick at least one style, or choose All.</p>
      )}
    </div>
  )
}
