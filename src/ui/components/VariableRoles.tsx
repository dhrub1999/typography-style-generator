import type { VariableRole, VariableRow } from '../../core/adapters/variables'

const ROLE_LABELS: { value: VariableRole; label: string }[] = [
  { value: 'unassigned', label: '—' },
  { value: 'family', label: 'Family' },
  { value: 'weight', label: 'Weight' },
  { value: 'size', label: 'Size' },
  { value: 'lineHeight', label: 'Line height' },
]

/**
 * What each local Variable is for.
 *
 * Primitive collections don't record this, so the plugin proposes a role from
 * the variable's name and the user corrects it. Rows left at `—` are simply not
 * used, which is the safe default for anything the heuristic didn't recognise.
 */
export function VariableRoles({
  variables,
  roles,
  onChange,
}: {
  variables: VariableRow[]
  roles: Record<string, VariableRole>
  onChange: (id: string, role: VariableRole) => void
}) {
  if (variables.length === 0) {
    return (
      <div className="section">
        <h2>Variables</h2>
        <p className="hint">No variables found in this file. Two reasons that usually explains:</p>
        <ul className="errors">
          <li className="hint">
            <strong>They live in a shared library.</strong> Only variables local to this file are
            read. Open the file that publishes them, or use the JSON source instead.
          </li>
          <li className="hint">
            <strong>They are colours or booleans.</strong> Only text and number variables can
            describe typography, so nothing else is listed.
          </li>
        </ul>
      </div>
    )
  }

  const unassigned = variables.filter((row) => roles[row.id] === 'unassigned').length

  return (
    <div className="section">
      <div className="row spread">
        <h2>Variables</h2>
        <span className="hint">
          {variables.length} found{unassigned > 0 && `, ${unassigned} unassigned`}
        </span>
      </div>

      <table className="roles">
        <tbody>
          {variables.map((row) => {
            const role = roles[row.id] ?? 'unassigned'
            return (
              <tr key={row.id} className={role === 'unassigned' ? 'muted' : undefined}>
                <td className="roles-name">
                  <span className="mono" title={`${row.collectionName} / ${row.name}`}>
                    {row.name}
                  </span>
                </td>
                <td className="roles-value hint mono">{String(row.value)}</td>
                <td className="roles-select">
                  <select
                    value={role}
                    aria-label={`Role for ${row.name}`}
                    onChange={(e) => onChange(row.id, e.target.value as VariableRole)}
                  >
                    {ROLE_LABELS.filter(
                      (option) =>
                        option.value === 'unassigned' ||
                        (row.resolvedType === 'FLOAT'
                          ? option.value === 'size' || option.value === 'lineHeight'
                          : option.value === 'family' || option.value === 'weight'),
                    ).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
