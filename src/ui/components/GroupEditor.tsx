import { useState } from 'react'
import { availableMembers, countInGroup, emptyReason, stepIdsInRange, toggleMember } from '../../core/groups'
import { stepLabel } from '../../core/naming'
import type { StyleGroup, TokenSet } from '../../core/types'

/**
 * Style groups — which families, weights and sizes are allowed to combine.
 *
 * The full product is too coarse for a real system: it pairs a display face with
 * 11px and a body face with 96px. A group states one intent, and every member is
 * a chip you can click off or on, so the set is adjusted rather than declared.
 *
 * Sizes also get a from/to shortcut, because most groups are a contiguous band
 * of the scale and ticking fourteen chips to say "24 and up" is nobody's idea of
 * an interface.
 */
export function GroupEditor({
  groups,
  tokens,
  onChange,
  onAdd,
  onDuplicate,
  onRemove,
}: {
  groups: StyleGroup[]
  tokens: TokenSet
  onChange: (group: StyleGroup) => void
  onAdd: () => void
  onDuplicate: (group: StyleGroup) => void
  onRemove: (id: string) => void
}) {
  const [openId, setOpenId] = useState<string | undefined>(groups[0]?.id)

  return (
    <div className="section">
      <div className="row spread">
        <h2>Groups</h2>
        <button type="button" className="btn-tertiary" onClick={onAdd}>
          + Add group
        </button>
      </div>

      {groups.length === 0 && (
        <p className="hint">
          No groups — every family, weight and size will be combined with every other.
        </p>
      )}

      {groups.map((group) => {
        const open = openId === group.id
        const empty = emptyReason(group, tokens)
        const count = countInGroup(group, tokens)
        // Counts are of what the pool actually has, not of what the group
        // remembers — otherwise a group saved against another source reads
        // "5/3", which is not a number anyone can act on.
        const available = availableMembers(group, tokens)

        return (
          <div key={group.id} className={open ? 'group group-open' : 'group'}>
            <div className="group-head">
              <button
                type="button"
                className="btn-tertiary group-toggle"
                aria-expanded={open}
                onClick={() => setOpenId(open ? undefined : group.id)}
              >
                {open ? '▾' : '▸'}
              </button>
              <input
                type="text"
                className="group-name"
                value={group.name}
                aria-label={`Group ${group.name} name`}
                placeholder="Group name"
                onChange={(e) => onChange({ ...group, name: e.target.value })}
              />
              <span className={empty ? 'hint danger' : 'hint'}>
                {empty ? empty : `${count} ${count === 1 ? 'style' : 'styles'}`}
              </span>
              <button
                type="button"
                className="btn-tertiary"
                title="Duplicate"
                onClick={() => onDuplicate(group)}
              >
                ⧉
              </button>
              <button
                type="button"
                className="btn-tertiary"
                title="Remove group"
                aria-label={`Remove group ${group.name}`}
                onClick={() => onRemove(group.id)}
              >
                ×
              </button>
            </div>

            {open && (
              <div className="group-body">
                <ChipRow
                  label="Families"
                  values={tokens.families.map((family) => ({ id: family, label: family }))}
                  selected={available.families}
                  onToggle={(value) => onChange(toggleMember(group, 'families', value))}
                  onAll={() => onChange({ ...group, families: [...tokens.families] })}
                  onNone={() => onChange({ ...group, families: [] })}
                />

                <ChipRow
                  label="Weights"
                  values={tokens.weights.map((weight) => ({ id: weight, label: weight }))}
                  selected={available.weights}
                  onToggle={(value) => onChange(toggleMember(group, 'weights', value))}
                  onAll={() => onChange({ ...group, weights: [...tokens.weights] })}
                  onNone={() => onChange({ ...group, weights: [] })}
                />

                <SizeRow group={group} tokens={tokens} onChange={onChange} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function ChipRow({
  label,
  values,
  selected,
  onToggle,
  onAll,
  onNone,
}: {
  label: string
  values: { id: string; label: string }[]
  selected: string[]
  onToggle: (value: string) => void
  onAll: () => void
  onNone: () => void
}) {
  return (
    <div className="section">
      <div className="row spread">
        <label>
          {label} <span className="hint">{selected.length}/{values.length}</span>
        </label>
        <div className="row">
          <button type="button" className="btn-tertiary" onClick={onAll}>
            All
          </button>
          <button type="button" className="btn-tertiary" onClick={onNone}>
            None
          </button>
        </div>
      </div>
      <div className="presets">
        {values.length === 0 && <span className="hint">Nothing in the pool yet.</span>}
        {values.map((value) => (
          <button
            key={value.id}
            type="button"
            aria-pressed={selected.includes(value.id)}
            className={selected.includes(value.id) ? 'chip chip-active' : 'chip'}
            onClick={() => onToggle(value.id)}
          >
            {value.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function SizeRow({
  group,
  tokens,
  onChange,
}: {
  group: StyleGroup
  tokens: TokenSet
  onChange: (group: StyleGroup) => void
}) {
  const sizes = tokens.scale.map((step) => step.size)
  const [from, setFrom] = useState(String(Math.min(...sizes, 0) || ''))
  const [to, setTo] = useState(String(Math.max(...sizes, 0) || ''))

  const applyRange = () => {
    const min = Number(from)
    const max = Number(to)
    if (!Number.isFinite(min) || !Number.isFinite(max)) return
    onChange({ ...group, stepIds: stepIdsInRange(tokens.scale, min, max) })
  }

  return (
    <div className="section">
      <div className="row spread">
        <label>
          Sizes{' '}
          <span className="hint">
            {group.stepIds.filter((id) => tokens.scale.some((step) => step.id === id)).length}/
            {tokens.scale.length}
          </span>
        </label>
        <div className="row">
          <button
            type="button"
            className="btn-tertiary"
            onClick={() => onChange({ ...group, stepIds: tokens.scale.map((step) => step.id) })}
          >
            All
          </button>
          <button
            type="button"
            className="btn-tertiary"
            onClick={() => onChange({ ...group, stepIds: [] })}
          >
            None
          </button>
        </div>
      </div>

      <div className="row range">
        <span className="hint">from</span>
        <input
          type="number"
          value={from}
          aria-label={`${group.name} smallest size`}
          onChange={(e) => setFrom(e.target.value)}
        />
        <span className="hint">to</span>
        <input
          type="number"
          value={to}
          aria-label={`${group.name} largest size`}
          onChange={(e) => setTo(e.target.value)}
        />
        <button type="button" className="btn-secondary" onClick={applyRange}>
          Select
        </button>
      </div>

      <div className="presets">
        {tokens.scale.map((step) => (
          <button
            key={step.id}
            type="button"
            aria-pressed={group.stepIds.includes(step.id)}
            className={group.stepIds.includes(step.id) ? 'chip chip-active' : 'chip'}
            title={stepLabel(step)}
            onClick={() => onChange(toggleMember(group, 'stepIds', step.id))}
          >
            {step.size}
          </button>
        ))}
      </div>
    </div>
  )
}
