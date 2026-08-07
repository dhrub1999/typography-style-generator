import { useState } from 'react'
import { describeChange, type Diff } from '../../core/diff'

/**
 * What this run will do to the file, shown *before* it happens (SPEC §6).
 *
 * Orphans are surfaced with per-row Delete / Keep and are never removed
 * automatically. Style deletion doesn't undo cleanly in Figma, so the choice
 * stays with the user, one row at a time.
 */
export function DiffPanel({
  diff,
  onDelete,
}: {
  diff: Diff
  onDelete: (id: string) => void
}) {
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const [confirming, setConfirming] = useState<string>()

  const orphans = diff.orphans.filter((orphan) => !kept.has(orphan.id))
  const updates = diff.entries.filter((entry) => entry.status === 'update')
  const nothingToDo = diff.counts.create === 0 && diff.counts.update === 0

  if (diff.entries.length === 0 && orphans.length === 0) return null

  return (
    <div className="section">
      <h2>This run</h2>

      <ul className="counts">
        {diff.counts.create > 0 && (
          <li>
            <strong>{diff.counts.create}</strong> to create
          </li>
        )}
        {diff.counts.update > 0 && (
          <li>
            <strong>{diff.counts.update}</strong> to update
          </li>
        )}
        {diff.counts.unchanged > 0 && (
          <li className="hint">
            <strong>{diff.counts.unchanged}</strong> already up to date
          </li>
        )}
        {nothingToDo && diff.counts.unchanged > 0 && (
          <li className="hint">Nothing to write — the file already matches these tokens.</li>
        )}
      </ul>

      {updates.length > 0 && (
        <details className="changes">
          <summary className="hint">
            What changes in {updates.length} {updates.length === 1 ? 'style' : 'styles'}
          </summary>
          <ul className="errors">
            {updates.slice(0, 20).map((entry) => (
              <li key={entry.key}>
                <span className="mono">{entry.name}</span>{' '}
                <span className="hint">{entry.changes.map(describeChange).join(', ')}</span>
              </li>
            ))}
            {updates.length > 20 && (
              <li className="hint">…and {updates.length - 20} more</li>
            )}
          </ul>
        </details>
      )}

      {orphans.length > 0 && (
        <>
          <div className="banner">
            <span>⚠</span>
            <span>
              {orphans.length} {orphans.length === 1 ? 'style' : 'styles'} generated earlier no
              longer {orphans.length === 1 ? 'maps' : 'map'} to a token. Deleting a style
              can&rsquo;t be undone cleanly, so nothing happens unless you say so.
            </span>
          </div>

          <ul className="orphans">
            {orphans.map((orphan) => (
              <li key={orphan.id}>
                <span className="mono preview-name">{orphan.name}</span>
                {confirming === orphan.id ? (
                  <>
                    <span className="hint">Delete for good?</span>
                    <button
                      type="button"
                      className="btn-tertiary danger"
                      onClick={() => {
                        onDelete(orphan.id)
                        setConfirming(undefined)
                      }}
                    >
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      className="btn-tertiary"
                      onClick={() => setConfirming(undefined)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-tertiary"
                      onClick={() => setConfirming(orphan.id)}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className="btn-tertiary"
                      onClick={() => setKept((previous) => new Set(previous).add(orphan.id))}
                    >
                      Keep
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
