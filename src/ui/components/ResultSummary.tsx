import type { GenerateResult } from '../../shared/messages'

/** The run report (SPEC §6). Skips and failures are always shown, never swallowed. */
export function ResultSummary({ result, onDismiss }: { result: GenerateResult; onDismiss: () => void }) {
  const counts = [
    { label: 'created', value: result.created },
    { label: 'updated', value: result.updated },
    { label: 'unchanged', value: result.unchanged },
  ].filter((entry) => entry.value > 0)

  return (
    <div className="section result">
      <div className="row spread">
        <h2>Result</h2>
        <button type="button" className="btn-tertiary" onClick={onDismiss}>
          Dismiss
        </button>
      </div>

      <ul className="counts">
        {counts.length === 0 && <li className="hint">Nothing was written.</li>}
        {counts.map((entry) => (
          <li key={entry.label}>
            <strong>{entry.value}</strong> {entry.label}
          </li>
        ))}
        {result.skipped.length > 0 && (
          <li>
            <strong>{result.skipped.length}</strong> skipped — font not available
          </li>
        )}
        {result.failed.length > 0 && (
          <li className="danger">
            <strong>{result.failed.length}</strong> failed
          </li>
        )}
      </ul>

      {result.failed.length > 0 && (
        <ul className="errors">
          {result.failed.map((failure) => (
            <li key={failure.name}>
              <span className="mono">{failure.name}</span> — {failure.reason}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
