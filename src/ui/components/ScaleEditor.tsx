import { useState } from 'react'
import type { ScaleStep, TextTransform } from '../../core/types'

/**
 * The typography scale editor — the source of truth for what gets generated.
 *
 * Leading is a **percentage of the font size**, and blank means Figma's AUTO.
 * Auto is the default on purpose: it is what a typeface's own metrics give you,
 * and it is right far more often than any number this plugin could invent.
 *
 * Letter spacing, text transform and paragraph spacing are optional per-step
 * fields (SPEC §8): absent by default, applied only when specified. They sit
 * behind a toggle so the common case stays three columns wide.
 *
 * For those three, a blank cell resolves to Figma's default when written — 0, or
 * ORIGINAL case — so clearing a value resets the style on the next run rather
 * than leaving the old one behind.
 */
const TRANSFORMS: { value: TextTransform | ''; label: string }[] = [
  { value: '', label: '—' },
  { value: 'uppercase', label: 'UPPER' },
  { value: 'lowercase', label: 'lower' },
  { value: 'capitalize', label: 'Title' },
]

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
  const anyOptional = scale.some(hasOptionalField)
  const [showOptional, setShowOptional] = useState(anyOptional)
  const optional = showOptional || anyOptional

  const emit = (next: ScaleStep[]) => onChange?.(next)

  const update = (index: number, patch: Partial<ScaleStep>) =>
    emit(scale.map((step, i) => (i === index ? prune({ ...step, ...patch }) : step)))

  const remove = (index: number) => emit(scale.filter((_, i) => i !== index))

  const add = () => {
    const last = scale[scale.length - 1]
    emit([
      ...scale,
      { id: `step-${Date.now()}-${scale.length}`, name: '', size: last ? last.size + 4 : 16 },
    ])
  }

  return (
    <div className="section">
      <div className="row spread">
        <h2>Typography scale</h2>
        {readOnly ? (
          <span className="hint">{scale.length} steps from the token file</span>
        ) : (
          <div className="row">
            <button
              type="button"
              className="btn-tertiary"
              aria-pressed={optional}
              disabled={anyOptional}
              title={
                anyOptional
                  ? 'Shown because some steps set these fields'
                  : 'Letter spacing, transform and paragraph spacing'
              }
              onClick={() => setShowOptional((previous) => !previous)}
            >
              {optional ? '− Fewer fields' : '+ More fields'}
            </button>
            <button type="button" className="btn-tertiary" onClick={add}>
              + Add step
            </button>
          </div>
        )}
      </div>

      <div className="table-scroll">
        <table className="scale">
          <thead>
            <tr>
              <th>Name</th>
              <th className="numeric">Size</th>
              <th className="numeric" title="Percent of the font size. Blank is automatic.">
                Leading
              </th>
              {optional && (
                <>
                  <th className="numeric" title="Letter spacing, px">
                    Tracking
                  </th>
                  <th title="Text transform">Case</th>
                  <th className="numeric" title="Paragraph spacing, px">
                    Para
                  </th>
                </>
              )}
              {!readOnly && <th aria-label="Remove" />}
            </tr>
          </thead>
          <tbody>
            {scale.map((step, index) =>
              readOnly ? (
                <tr key={index}>
                  <td className="mono">{step.name ?? step.size}</td>
                  <td className="numeric mono">{step.size}</td>
                  <td className="numeric mono">
                    {step.lineHeightPercent === undefined ? 'auto' : `${step.lineHeightPercent}%`}
                  </td>
                  {optional && (
                    <>
                      <td className="numeric mono">{step.letterSpacing ?? '—'}</td>
                      <td className="mono">{step.textTransform ?? '—'}</td>
                      <td className="numeric mono">{step.paragraphSpacing ?? '—'}</td>
                    </>
                  )}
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
                      min={0}
                      step="5"
                      value={step.lineHeightPercent ?? ''}
                      placeholder="auto"
                      aria-label={`Step ${index + 1} line height percent`}
                      onChange={(e) =>
                        update(index, { lineHeightPercent: toOptionalNumber(e.target.value) })
                      }
                    />
                  </td>
                  {optional && (
                    <>
                      <td>
                        <input
                          type="number"
                          step="0.1"
                          value={step.letterSpacing ?? ''}
                          placeholder="—"
                          aria-label={`Step ${index + 1} letter spacing`}
                          onChange={(e) =>
                            update(index, { letterSpacing: toOptionalNumber(e.target.value) })
                          }
                        />
                      </td>
                      <td>
                        <select
                          value={step.textTransform ?? ''}
                          aria-label={`Step ${index + 1} text transform`}
                          onChange={(e) =>
                            update(index, {
                              textTransform: (e.target.value || undefined) as TextTransform | undefined,
                            })
                          }
                        >
                          {TRANSFORMS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          value={step.paragraphSpacing ?? ''}
                          placeholder="—"
                          aria-label={`Step ${index + 1} paragraph spacing`}
                          onChange={(e) =>
                            update(index, { paragraphSpacing: toOptionalNumber(e.target.value) })
                          }
                        />
                      </td>
                    </>
                  )}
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
      </div>

      {scale.length === 0 && !readOnly && <p className="hint">No steps yet. Add one to start.</p>}
      {optional && !readOnly && (
        <p className="hint">
          Blank writes Figma&rsquo;s default, so clearing a value resets it on the next run instead
          of leaving the old one behind.
        </p>
      )}
    </div>
  )
}

function hasOptionalField(step: ScaleStep): boolean {
  return (
    step.letterSpacing !== undefined ||
    step.textTransform !== undefined ||
    step.paragraphSpacing !== undefined
  )
}

/**
 * Drops keys that were cleared.
 *
 * Spreading `{ letterSpacing: undefined }` leaves the key present, which would
 * make a cleared field look set to every `in`-style check downstream.
 */
function prune(step: ScaleStep): ScaleStep {
  const next = { ...step }
  if (next.lineHeightPercent === undefined) delete next.lineHeightPercent
  if (next.letterSpacing === undefined) delete next.letterSpacing
  if (next.textTransform === undefined) delete next.textTransform
  if (next.paragraphSpacing === undefined) delete next.paragraphSpacing
  return next
}

function toNumber(raw: string, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

/** Blank means absent. 0 is a real value and is kept. */
function toOptionalNumber(raw: string): number | undefined {
  if (raw.trim() === '') return undefined
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : undefined
}
