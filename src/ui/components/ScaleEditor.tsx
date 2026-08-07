import type { ScaleStep } from '../../core/types'

/**
 * The typography scale editor.
 *
 * SPEC §2.1: this is the source of truth. Auto-pairing from Variables only reduces
 * manual setup; nothing is generated without a pass through here. M2 adds the
 * provenance badge column.
 */
export function ScaleEditor({
  scale,
  onChange,
  readOnly = false,
}: {
  scale: ScaleStep[]
  /** Required unless `readOnly` — an editable table with nowhere to send edits is a bug. */
  onChange?: (scale: ScaleStep[]) => void
  /** For sources that own their scale, like an imported token file. */
  readOnly?: boolean
}) {
  const emit = (next: ScaleStep[]) => onChange?.(next)

  const update = (index: number, patch: Partial<ScaleStep>) =>
    emit(scale.map((step, i) => (i === index ? { ...step, ...patch } : step)))

  const remove = (index: number) => emit(scale.filter((_, i) => i !== index))

  const add = () => {
    const last = scale[scale.length - 1]
    emit([...scale, { name: '', size: last ? last.size + 4 : 16, lineHeight: last ? last.lineHeight + 4 : 24 }])
  }

  return (
    <div className="section">
      <div className="row spread">
        <h2>Typography scale</h2>
        {readOnly ? (
          <span className="hint">{scale.length} steps from the token file</span>
        ) : (
          <button type="button" className="btn-tertiary" onClick={add}>
            + Add step
          </button>
        )}
      </div>

      <table className="scale">
        <thead>
          <tr>
            <th>Name</th>
            <th className="numeric">Size</th>
            <th className="numeric">Line height</th>
            {!readOnly && <th aria-label="Remove" />}
          </tr>
        </thead>
        <tbody>
          {scale.map((step, index) =>
            readOnly ? (
              <tr key={index}>
                <td className="mono">{step.name ?? step.size}</td>
                <td className="numeric mono">{step.size}</td>
                <td className="numeric mono">{step.lineHeight}</td>
              </tr>
            ) : (
              <tr key={index}>
                <td>
                  <input
                    type="text"
                    value={step.name ?? ''}
                    placeholder={String(step.size)}
                    aria-label={`Step ${index + 1} name`}
                    onChange={(e) => update(index, { name: e.target.value })}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min={1}
                    value={step.size}
                    aria-label={`Step ${index + 1} size`}
                    onChange={(e) => update(index, { size: toNumber(e.target.value, step.size) })}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min={1}
                    value={step.lineHeight}
                    aria-label={`Step ${index + 1} line height`}
                    onChange={(e) =>
                      update(index, { lineHeight: toNumber(e.target.value, step.lineHeight) })
                    }
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="btn-tertiary"
                    aria-label={`Remove step ${index + 1}`}
                    onClick={() => remove(index)}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>

      {scale.length === 0 && !readOnly && <p className="hint">No steps yet. Add one to start.</p>}
    </div>
  )
}

function toNumber(raw: string, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}
