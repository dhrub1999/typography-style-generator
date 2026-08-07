/**
 * Comma-separated entry for the two flat axes (families, weights).
 *
 * Kept as raw text in local state so a trailing comma mid-typing doesn't produce
 * an empty axis entry, while the parsed value flows upward on every keystroke.
 */
export function TokenList({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="section">
      <div className="row spread">
        <label htmlFor={label}>{label}</label>
        {hint && <span className="hint">{hint}</span>}
      </div>
      <input id={label} type="text" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}
