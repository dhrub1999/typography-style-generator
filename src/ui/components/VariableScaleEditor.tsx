import type { NumericVariable, PairingResult, Provenance } from '../../core/pairing'

/** What the badge shows. `edited` is UI-only: a change made but not yet persisted. */
type Badge = Provenance | 'edited'

const BADGE_TITLES: Record<Badge, string> = {
  saved: 'Confirmed in this file before, and reused as-is',
  matched: 'Names agree once category words are stripped',
  inferred: 'Guessed by sorted order — check this one',
  edited: 'You changed this. Confirm to save it to the file.',
}

/**
 * The Typography Scale editor for the Variables source — the source of truth
 * (SPEC §2.1). Auto-pairing only reduces manual setup; nothing is generated
 * without a pass through here.
 *
 * Every row is badged with how its pairing was derived, so a guess can never be
 * mistaken for a confirmed fact.
 */
export function VariableScaleEditor({
  pairing,
  lineHeightOptions,
  editedSizeIds,
  onPair,
  onConfirm,
  confirmed,
}: {
  pairing: PairingResult
  lineHeightOptions: NumericVariable[]
  editedSizeIds: ReadonlySet<string>
  onPair: (sizeVariableId: string, lineHeightVariableId: string) => void
  onConfirm: () => void
  confirmed: boolean
}) {
  const unresolved = pairing.steps.filter((step) => !step.lineHeightVar).length

  return (
    <div className="section">
      <div className="row spread">
        <h2>Typography scale</h2>
        <button
          type="button"
          className="btn-secondary"
          disabled={pairing.steps.length === 0 || confirmed}
          onClick={onConfirm}
        >
          {confirmed ? 'Pairing saved' : 'Confirm pairing'}
        </button>
      </div>

      {pairing.hasInferred && (
        <div className="banner">
          <span>⚠</span>
          <span>
            Some rows were guessed by sorted order, not by name. Check the ones badged{' '}
            <strong>inferred</strong> before generating.
          </span>
        </div>
      )}

      {unresolved > 0 && (
        <div className="banner">
          <span>⚠</span>
          <span>
            {unresolved} {unresolved === 1 ? 'size has' : 'sizes have'} no line height and will fall
            back to single spacing. Pick one, or assign more line-height variables.
          </span>
        </div>
      )}

      <table className="scale">
        <thead>
          <tr>
            <th>Step</th>
            <th className="numeric">Size</th>
            <th>Line height</th>
            <th>From</th>
          </tr>
        </thead>
        <tbody>
          {pairing.steps.map((step) => {
            const badge: Badge = editedSizeIds.has(step.sizeVar.id) ? 'edited' : step.provenance
            return (
              <tr key={step.sizeVar.id}>
                <td className="mono">{step.sizeVar.name}</td>
                <td className="numeric mono">{step.sizeVar.value}</td>
                <td>
                  <select
                    value={step.lineHeightVar?.id ?? ''}
                    aria-label={`Line height for ${step.sizeVar.name}`}
                    onChange={(e) => onPair(step.sizeVar.id, e.target.value)}
                  >
                    <option value="" disabled>
                      Choose…
                    </option>
                    {lineHeightOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name} · {option.value}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <span className={`tag tag-${badge}`} title={BADGE_TITLES[badge]}>
                    {badge}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {pairing.steps.length === 0 && (
        <p className="hint">Assign at least one variable to Size above.</p>
      )}
    </div>
  )
}
