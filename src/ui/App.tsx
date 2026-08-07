import { useCallback, useEffect, useMemo, useState } from 'react'
import { importJson, isJsonImportFailure, type JsonImportResult } from '../core/adapters/json'
import { parseTokenList } from '../core/adapters/manual'
import {
  buildBindingIndex,
  classifyVariables,
  pairVariables,
  rowsWithRole,
  stringValues,
  toNumericVariables,
  type VariableRole,
  type VariableRow,
} from '../core/adapters/variables'
import { bindingsFor, boundFields } from '../core/bindings'
import { diffStyles, type DesiredStyle } from '../core/diff'
import { parsePattern } from '../core/naming'
import { toSavedPairing, toScaleSteps, type SavedPairing } from '../core/pairing'
import { resolveStyles } from '../core/resolve'
import type { ScaleStep, SourceKind, TokenSet } from '../core/types'
import type {
  FontIndex,
  GenerateResult,
  PluginMessage,
  StyleRequest,
  StyleSnapshot,
} from '../shared/messages'
import { postToPlugin, usePluginMessages } from './bridge'
import { DiffPanel } from './components/DiffPanel'
import { NamePattern } from './components/NamePattern'
import { PreviewList } from './components/PreviewList'
import { ResultSummary } from './components/ResultSummary'
import { ScaleEditor } from './components/ScaleEditor'
import { JsonImport } from './components/JsonImport'
import { SourcePicker } from './components/SourcePicker'
import { TokenExport } from './components/TokenExport'
import { TokenList } from './components/TokenList'
import { VariableRoles } from './components/VariableRoles'
import { VariableScaleEditor } from './components/VariableScaleEditor'

const DEFAULT_SCALE: ScaleStep[] = [
  { name: 'xs', size: 12, lineHeight: 16 },
  { name: 'sm', size: 14, lineHeight: 20 },
  { name: 'md', size: 16, lineHeight: 24 },
  { name: 'lg', size: 20, lineHeight: 28 },
]

const EMPTY_TOKENS: TokenSet = { families: [], weights: [], scale: [] }

export function App() {
  const [fonts, setFonts] = useState<FontIndex>()
  const [source, setSource] = useState<SourceKind>('manual')

  // Manual source
  const [familiesInput, setFamiliesInput] = useState('Inter')
  const [weightsInput, setWeightsInput] = useState('Regular, Medium, Bold')
  const [scale, setScale] = useState<ScaleStep[]>(DEFAULT_SCALE)

  // Variables source
  const [variables, setVariables] = useState<VariableRow[]>([])
  const [roles, setRoles] = useState<Record<string, VariableRole>>({})
  const [savedPairing, setSavedPairing] = useState<SavedPairing>({})
  /** Pairings changed this session but not yet written to the document. */
  const [overrides, setOverrides] = useState<SavedPairing>({})

  // JSON source
  const [jsonText, setJsonText] = useState('')
  const [jsonResult, setJsonResult] = useState<JsonImportResult>()

  const [pattern, setPattern] = useState('{family}/{weight}/{step}')
  const [deselected, setDeselected] = useState<ReadonlySet<string>>(new Set())
  const [existingStyles, setExistingStyles] = useState<StyleSnapshot[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const [result, setResult] = useState<GenerateResult>()
  const [error, setError] = useState<string>()
  const [warnings, setWarnings] = useState<string[]>([])

  const onMessage = useCallback((message: PluginMessage) => {
    switch (message.type) {
      case 'init':
        setFonts(message.fonts)
        setVariables(message.variables)
        setRoles(classifyVariables(message.variables).roles)
        setSavedPairing(message.savedPairing)
        setWarnings(message.warnings)
        break
      case 'styles':
        setExistingStyles(message.styles)
        break
      case 'progress':
        setProgress({ done: message.done, total: message.total })
        break
      case 'result':
        setBusy(false)
        setProgress(undefined)
        setResult(message.result)
        break
      case 'error':
        setBusy(false)
        setProgress(undefined)
        setError(message.message)
        break
    }
  }, [])

  usePluginMessages(onMessage)
  useEffect(() => postToPlugin({ type: 'ui-ready' }), [])

  const effectivePairing = useMemo(
    () => ({ ...savedPairing, ...overrides }),
    [savedPairing, overrides],
  )

  const pairing = useMemo(
    () => pairVariables(variables, roles, effectivePairing),
    [variables, roles, effectivePairing],
  )

  const lineHeightOptions = useMemo(
    () => toNumericVariables(rowsWithRole(variables, roles, 'lineHeight')),
    [variables, roles],
  )

  const tokens: TokenSet = useMemo(() => {
    if (source === 'manual') {
      return {
        families: parseTokenList(familiesInput),
        weights: parseTokenList(weightsInput),
        scale,
      }
    }
    if (source === 'variables') {
      return {
        families: stringValues(rowsWithRole(variables, roles, 'family')),
        weights: stringValues(rowsWithRole(variables, roles, 'weight')),
        scale: toScaleSteps(pairing),
      }
    }
    if (jsonResult && !isJsonImportFailure(jsonResult)) return jsonResult.tokens
    return EMPTY_TOKENS
  }, [source, familiesInput, weightsInput, scale, variables, roles, pairing, jsonResult])

  const parsed = useMemo(() => parsePattern(pattern), [pattern])
  const patternValid = !('errors' in parsed)

  const { styles, duplicateNames } = useMemo(
    () => (patternValid ? resolveStyles(tokens, parsed, fonts) : { styles: [], duplicateNames: [] }),
    [tokens, parsed, patternValid, fonts],
  )

  const selected = useMemo(
    () => styles.filter((style) => !style.unavailableReason && !deselected.has(style.key)),
    [styles, deselected],
  )

  // Bind rather than copy, but only when the values actually came from variables
  // (SPEC §5). JSON and manual sources have no variable to point at.
  const bindingIndex = useMemo(
    () => buildBindingIndex(variables, roles, pairing),
    [variables, roles, pairing],
  )

  const bindingsByKey = useMemo(() => {
    if (source !== 'variables') return undefined
    const map: Record<string, string[]> = {}
    for (const style of styles) {
      const fields = boundFields(bindingsFor(style, bindingIndex))
      if (fields.length > 0) map[style.key] = fields
    }
    return map
  }, [source, styles, bindingIndex])

  /**
   * The diff is computed against the *selected* styles, but orphans against
   * every name the tokens can produce — a style merely unticked this run still
   * maps to a token and must not be offered for deletion (SPEC §6).
   */
  const diff = useMemo(() => {
    const desired: DesiredStyle[] = selected.map((style) => ({
      key: style.key,
      name: style.name,
      family: style.family,
      weight: style.weight,
      size: style.step.size,
      lineHeight: style.step.lineHeight,
      ...(style.step.letterSpacing !== undefined && { letterSpacing: style.step.letterSpacing }),
      ...(style.step.textTransform !== undefined && { textTransform: style.step.textTransform }),
      ...(style.step.paragraphSpacing !== undefined && {
        paragraphSpacing: style.step.paragraphSpacing,
      }),
    }))
    return diffStyles(
      existingStyles,
      desired,
      styles.map((style) => style.name),
    )
  }, [existingStyles, selected, styles])

  /** Styles this run would actually write — the ones that aren't already correct. */
  const pending = diff.counts.create + diff.counts.update
  const regenerating = diff.counts.update + diff.counts.unchanged > 0
  /** Distinct from "nothing to do": something was checked, and it all matched. */
  const upToDate = selected.length > 0 && pending === 0

  const toggle = useCallback((key: string) => {
    setDeselected((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const setAll = useCallback(
    (value: boolean) => setDeselected(value ? new Set() : new Set(styles.map((style) => style.key))),
    [styles],
  )

  const confirmPairing = useCallback(() => {
    const pairingToSave = toSavedPairing(pairing.steps)
    postToPlugin({ type: 'save-pairing', pairing: pairingToSave })
    setSavedPairing(pairingToSave)
    setOverrides({})
  }, [pairing])

  const editedSizeIds = useMemo(() => new Set(Object.keys(overrides)), [overrides])
  const pairingConfirmed =
    source === 'variables' &&
    pairing.steps.length > 0 &&
    editedSizeIds.size === 0 &&
    pairing.steps.every((step) => step.provenance === 'saved')

  const generate = () => {
    setError(undefined)
    setResult(undefined)
    setBusy(true)
    setProgress({ done: 0, total: selected.length })

    // Generating is a commitment to the pairing on screen, so persist it too —
    // the guesswork then happens at most once per file (SPEC §2.1).
    if (source === 'variables') confirmPairing()

    const requests: StyleRequest[] = selected.map((style) => {
      const bindings = source === 'variables' ? bindingsFor(style, bindingIndex) : undefined
      return {
        name: style.name,
        family: style.family,
        weight: style.weight,
        size: style.step.size,
        lineHeight: style.step.lineHeight,
        ...(style.step.letterSpacing !== undefined && { letterSpacing: style.step.letterSpacing }),
        ...(style.step.textTransform !== undefined && { textTransform: style.step.textTransform }),
        ...(style.step.paragraphSpacing !== undefined && {
          paragraphSpacing: style.step.paragraphSpacing,
        }),
        ...(bindings && Object.keys(bindings).length > 0 && { bindings }),
      }
    })
    postToPlugin({ type: 'generate', styles: requests })
  }

  return (
    <main className="app">
      <header className="header">
        <h1>Typography Style Generator</h1>
      </header>

      <div className="panel">
        {error && (
          <div className="banner">
            <span>⚠</span>
            <span>{error}</span>
          </div>
        )}

        {warnings.map((warning) => (
          <div key={warning} className="banner">
            <span>⚠</span>
            <span>{warning}</span>
          </div>
        ))}

        {result && <ResultSummary result={result} onDismiss={() => setResult(undefined)} />}

        <SourcePicker
          source={source}
          onChange={setSource}
          options={[
            { value: 'manual', label: 'Manual' },
            { value: 'variables', label: 'Variables' },
            { value: 'json', label: 'JSON' },
          ]}
        />

        {source === 'manual' && (
          <>
            <TokenList
              label="Font families"
              hint="comma separated"
              value={familiesInput}
              onChange={setFamiliesInput}
            />
            <TokenList
              label="Weights"
              hint="Figma style names"
              value={weightsInput}
              onChange={setWeightsInput}
            />
            <ScaleEditor scale={scale} onChange={setScale} />
          </>
        )}

        {source === 'variables' && (
          <>
            <VariableRoles
              variables={variables}
              roles={roles}
              onChange={(id, role) => setRoles((previous) => ({ ...previous, [id]: role }))}
            />
            <DerivedAxis label="Font families" values={tokens.families} from="variables" />
            <DerivedAxis label="Weights" values={tokens.weights} from="variables" />
            <VariableScaleEditor
              pairing={pairing}
              lineHeightOptions={lineHeightOptions}
              editedSizeIds={editedSizeIds}
              confirmed={pairingConfirmed}
              onConfirm={confirmPairing}
              onPair={(sizeId, lineHeightId) =>
                setOverrides((previous) => ({ ...previous, [sizeId]: lineHeightId }))
              }
            />
          </>
        )}

        {source === 'json' && (
          <>
            <JsonImport
              text={jsonText}
              result={jsonResult}
              onTextChange={setJsonText}
              onImport={() => setJsonResult(importJson(jsonText))}
            />
            {jsonResult && !isJsonImportFailure(jsonResult) && (
              <>
                <DerivedAxis label="Font families" values={tokens.families} from="the file" />
                <DerivedAxis label="Weights" values={tokens.weights} from="the file" />
                <ScaleEditor scale={tokens.scale} readOnly />
              </>
            )}
          </>
        )}

        <NamePattern pattern={pattern} onChange={setPattern} sample={styles[0]} />

        <PreviewList
          styles={styles}
          deselected={deselected}
          duplicateNames={duplicateNames}
          bindingsByKey={bindingsByKey}
          onToggle={toggle}
          onSetAll={setAll}
        />

        <DiffPanel diff={diff} onDelete={(id) => postToPlugin({ type: 'delete-styles', ids: [id] })} />

        <TokenExport tokens={tokens} />
      </div>

      <footer className="footer">
        {busy && progress ? (
          <span className="progress" role="status">
            <span className="hint">
              Writing {progress.done} of {progress.total}…
            </span>
            <span className="progress-track">
              <span
                className="progress-fill"
                style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
              />
            </span>
          </span>
        ) : (
          <span className="hint">
            {fonts
              ? `${Object.keys(fonts).length} font families available`
              : 'Loading fonts…'}
          </span>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={busy || pending === 0}
          onClick={generate}
          title={upToDate ? 'The file already matches these tokens' : undefined}
        >
          {/* Labelled by what the run will actually do. "Generate 46 styles" on a
              re-run where 44 are already correct overstates it — and "Up to date"
              when nothing is selected would claim a match that was never checked. */}
          {selected.length === 0
            ? 'Nothing to generate'
            : upToDate
              ? 'Up to date'
              : `${regenerating ? 'Regenerate' : 'Generate'} ${pending} ${pending === 1 ? 'style' : 'styles'}`}
        </button>
      </footer>
    </main>
  )
}

/** Read-only axis display for the sources that own their values. */
function DerivedAxis({ label, values, from }: { label: string; values: string[]; from: string }) {
  return (
    <div className="section">
      <div className="row spread">
        <label>{label}</label>
        <span className="hint">
          {values.length} from {from}
        </span>
      </div>
      {values.length > 0 ? (
        <div className="presets">
          {values.map((value) => (
            <span key={value} className="chip">
              {value}
            </span>
          ))}
        </div>
      ) : (
        <p className="hint">None assigned yet.</p>
      )}
    </div>
  )
}
