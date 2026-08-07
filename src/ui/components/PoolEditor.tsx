import { useState } from 'react'
import type { ScaleStep, TokenSet } from '../../core/types'

/**
 * The pool of families, weights and sizes every group draws from.
 *
 * Seeded from whichever source is selected, then editable. A token file is
 * rarely the whole story — a size gets trialled before it is committed to
 * variables, or a weight is installed that nobody has added yet — and having to
 * leave the plugin to try one is worse than letting the pool be adjusted here.
 *
 * Additions are marked, and "Reset" puts the pool back to exactly what the
 * source says, so an edit can never be mistaken for what the tokens contain.
 */
export function PoolEditor({
  tokens,
  sourceTokens,
  editable,
  onChange,
  onReset,
}: {
  tokens: TokenSet
  /** What the source produced, for marking additions and enabling Reset. */
  sourceTokens: TokenSet
  /** False for the manual source, which already has its own editors. */
  editable: boolean
  onChange: (tokens: TokenSet) => void
  onReset: () => void
}) {
  const [family, setFamily] = useState('')
  const [weight, setWeight] = useState('')
  const [size, setSize] = useState('')

  const fromSource = {
    families: new Set(sourceTokens.families),
    weights: new Set(sourceTokens.weights),
    sizes: new Set(sourceTokens.scale.map((step) => step.id)),
  }
  const edited =
    tokens.families.length !== sourceTokens.families.length ||
    tokens.weights.length !== sourceTokens.weights.length ||
    tokens.scale.length !== sourceTokens.scale.length

  const addFamily = () => {
    const value = family.trim()
    if (!value || tokens.families.includes(value)) return
    onChange({ ...tokens, families: [...tokens.families, value] })
    setFamily('')
  }

  const addWeight = () => {
    const value = weight.trim()
    if (!value || tokens.weights.includes(value)) return
    onChange({ ...tokens, weights: [...tokens.weights, value] })
    setWeight('')
  }

  const addSize = () => {
    const value = Number(size)
    if (!Number.isFinite(value) || value <= 0) return
    if (tokens.scale.some((step) => step.size === value)) return
    const step: ScaleStep = { id: `custom-${value}`, name: String(value), size: value }
    onChange({
      ...tokens,
      scale: [...tokens.scale, step].sort((a, b) => a.size - b.size),
    })
    setSize('')
  }

  if (!editable) return null

  return (
    <div className="section">
      <div className="row spread">
        <h2>Pool</h2>
        {edited && (
          <button type="button" className="btn-tertiary" onClick={onReset}>
            Reset to source
          </button>
        )}
      </div>

      <PoolRow
        label="Families"
        entries={tokens.families.map((value) => ({ id: value, label: value, added: !fromSource.families.has(value) }))}
        placeholder="Add a family…"
        value={family}
        onValue={setFamily}
        onAdd={addFamily}
        onRemove={(value) =>
          onChange({ ...tokens, families: tokens.families.filter((entry) => entry !== value) })
        }
      />

      <PoolRow
        label="Weights"
        entries={tokens.weights.map((value) => ({ id: value, label: value, added: !fromSource.weights.has(value) }))}
        placeholder="Add a weight…"
        value={weight}
        onValue={setWeight}
        onAdd={addWeight}
        onRemove={(value) =>
          onChange({ ...tokens, weights: tokens.weights.filter((entry) => entry !== value) })
        }
      />

      <PoolRow
        label="Sizes"
        numeric
        entries={tokens.scale.map((step) => ({
          id: step.id,
          label: String(step.size),
          added: !fromSource.sizes.has(step.id),
        }))}
        placeholder="px"
        value={size}
        onValue={setSize}
        onAdd={addSize}
        onRemove={(id) =>
          onChange({ ...tokens, scale: tokens.scale.filter((step) => step.id !== id) })
        }
      />
    </div>
  )
}

function PoolRow({
  label,
  entries,
  placeholder,
  value,
  numeric = false,
  onValue,
  onAdd,
  onRemove,
}: {
  label: string
  entries: { id: string; label: string; added: boolean }[]
  placeholder: string
  value: string
  numeric?: boolean
  onValue: (value: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="section">
      <label>
        {label} <span className="hint">{entries.length}</span>
      </label>
      <div className="presets">
        {entries.map((entry) => (
          <span key={entry.id} className={entry.added ? 'chip chip-added' : 'chip'}>
            {entry.label}
            <button
              type="button"
              className="chip-remove"
              aria-label={`Remove ${entry.label} from ${label}`}
              title={entry.added ? 'Added here — remove' : 'Remove from this run'}
              onClick={() => onRemove(entry.id)}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="row">
        <input
          type={numeric ? 'number' : 'text'}
          value={value}
          placeholder={placeholder}
          aria-label={`Add to ${label}`}
          onChange={(e) => onValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onAdd()
            }
          }}
        />
        <button type="button" className="btn-secondary" onClick={onAdd}>
          Add
        </button>
      </div>
    </div>
  )
}
