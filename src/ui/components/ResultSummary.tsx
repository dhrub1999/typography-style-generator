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
        {result.bound > 0 && (
          <li>
            🔗 <strong>{result.bound}</strong> {result.bound === 1 ? 'field' : 'fields'} bound to
            variables
          </li>
        )}
        {result.skipped.length > 0 && (
          <li>
            <strong>{result.skipped.length}</strong> skipped — font not available
          </li>
        )}
        {result.bindingFailures.length > 0 && (
          <li>
            <strong>{result.bindingFailures.length}</strong>{' '}
            {result.bindingFailures.length === 1 ? 'field' : 'fields'} written as{' '}
            {result.bindingFailures.length === 1 ? 'a value' : 'values'} — binding didn&rsquo;t take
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

      {result.bindingFailures.length > 0 && (
        <ul className="errors">
          {/* Named per style and field: "some bindings failed" is not actionable,
              and the raw value is already correct, so this is information rather
              than an error. */}
          {result.bindingFailures.slice(0, 10).map((failure, index) => (
            <li key={index} className="hint">
              <span className="mono">{failure.name}</span> · {failure.field} — {failure.reason}
            </li>
          ))}
          {result.bindingFailures.length > 10 && (
            <li className="hint">…and {result.bindingFailures.length - 10} more</li>
          )}
        </ul>
      )}
    </div>
  )
}
