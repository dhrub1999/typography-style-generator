import { useState } from 'react'
import { exportToDtcg } from '../../core/export/dtcg'
import type { TokenSet } from '../../core/types'

/**
 * Exports the resolved `TokenSet` back to DTCG JSON (SPEC §8).
 *
 * Both a download and a copy are offered on purpose: Figma renders the plugin UI
 * in a sandboxed iframe where an anchor download is not guaranteed to fire, and
 * an export the user cannot get out of the panel is not an export.
 */
export function TokenExport({ tokens }: { tokens: TokenSet }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const json = exportToDtcg(tokens)
  const empty = tokens.scale.length === 0

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json)
      setCopied(true)
    } catch {
      // Clipboard access is often denied inside the plugin iframe. Selecting the
      // text lets the user copy it themselves rather than hitting a dead button.
      const field = document.getElementById('export-json') as HTMLTextAreaElement | null
      field?.focus()
      field?.select()
      setCopied(false)
    }
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'typography.tokens.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="section">
      <div className="row spread">
        <h2>Export</h2>
        <button
          type="button"
          className="btn-tertiary"
          disabled={empty}
          onClick={() => setOpen((previous) => !previous)}
        >
          {open ? 'Hide' : 'DTCG JSON'}
        </button>
      </div>

      {open && (
        <>
          <textarea id="export-json" className="mono" readOnly value={json} aria-label="DTCG JSON" />
          <div className="row">
            <button type="button" className="btn-secondary" onClick={copy}>
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className="btn-secondary" onClick={download}>
              Download
            </button>
            <span className="hint">
              Primitives only — the family × weight × step product stays in Figma.
            </span>
          </div>
        </>
      )}
    </div>
  )
}
