import type { SourceKind } from '../../core/types'

/** Token source (SPEC §2). Everything downstream is source-agnostic. */
export function SourcePicker({
  source,
  options,
  onChange,
}: {
  source: SourceKind
  options: { value: SourceKind; label: string; disabledReason?: string }[]
  onChange: (source: SourceKind) => void
}) {
  return (
    <div className="segmented" role="tablist" aria-label="Token source">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === source}
          title={option.disabledReason}
          disabled={Boolean(option.disabledReason)}
          className={option.value === source ? 'segment segment-active' : 'segment'}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
