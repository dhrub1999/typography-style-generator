import { useCallback, useEffect, useMemo, useState } from 'react'
import { importJson, isJsonImportFailure, type JsonImportResult } from '../core/adapters/json'
import { parseTokenList } from '../core/adapters/manual'
import {
  buildBindingIndex,
  classifyVariables,
  rowsWithRole,
  stringValues,
  variableScale,
  type VariableRole,
  type VariableRow,
} from '../core/adapters/variables'
import { bindingsFor, boundFields } from '../core/bindings'
import { diffStyles, type DesiredStyle } from '../core/diff'
import { groupFromPool, pruneGroups, suggestGroups } from '../core/groups'
import { parsePattern } from '../core/naming'
import { resolveStyles } from '../core/resolve'
import type { ScaleStep, SourceKind, StyleGroup, TokenSet } from '../core/types'
import type {
  FontIndex,
  GenerateResult,
  PluginMessage,
  StyleRequest,
  StyleSnapshot,
} from '../shared/messages'
import { postToPlugin, usePluginMessages } from './bridge'
import { DiffPanel } from './components/DiffPanel'
import { GroupEditor } from './components/GroupEditor'
import { PoolEditor } from './components/PoolEditor'
import { NamePattern } from './components/NamePattern'
import { PreviewList } from './components/PreviewList'
import { ResultSummary } from './components/ResultSummary'
import { ScaleEditor } from './components/ScaleEditor'
import { JsonImport } from './components/JsonImport'
import { SourcePicker } from './components/SourcePicker'
import { TokenExport } from './components/TokenExport'
import { TokenList } from './components/TokenList'
import { VariableRoles } from './components/VariableRoles'

// Leading is deliberately absent: AUTO is the right default, and a percentage
// is something the user opts into per step.
const DEFAULT_SCALE: ScaleStep[] = [
  { id: 'xs', name: 'xs', size: 12 },
  { id: 'sm', name: 'sm', size: 14 },
  { id: 'md', name: 'md', size: 16 },
  { id: 'lg', name: 'lg', size: 20 },
]

const EMPTY_TOKENS: TokenSet = { families: [], weights: [], scale: [] }

const DEFAULT_PATTERN = '{family}/{weight}/{step}'
const DEFAULT_GROUP_PATTERN = '{group}/{weight}/{step}'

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

  // JSON source
  const [jsonText, setJsonText] = useState('')
  const [jsonResult, setJsonResult] = useState<JsonImportResult>()

  // Groups and pool edits sit on top of whatever the source produced.
  const [groups, setGroups] = useState<StyleGroup[]>([])
  const [useGroups, setUseGroups] = useState(false)
  const [poolOverride, setPoolOverride] = useState<TokenSet>()

  const [pattern, setPattern] = useState(DEFAULT_PATTERN)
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
        setWarnings(message.warnings)
        if (message.groups.length > 0) {
          setGroups(message.groups)
          setUseGroups(true)
          // Restore the group-first pattern too. Styles are matched by name on
          // regeneration, so coming back with {family} after generating with
          // {group} would create a second copy of everything instead of
          // updating what is already there.
          setPattern((current) => (current === DEFAULT_PATTERN ? DEFAULT_GROUP_PATTERN : current))
        }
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

  const sourceTokens: TokenSet = useMemo(() => {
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
        scale: variableScale(variables, roles),
      }
    }
    if (jsonResult && !isJsonImportFailure(jsonResult)) return jsonResult.tokens
    return EMPTY_TOKENS
  }, [source, familiesInput, weightsInput, scale, variables, roles, jsonResult])

  /** The source's output, plus any additions or removals made in the pool editor. */
  const tokens = poolOverride ?? sourceTokens

  // A group can outlive what it references — a variable deleted, a file
  // reimported. Pruning keeps the counts honest instead of showing membership
  // that would silently generate nothing.
  const activeGroups = useMemo(
    () => (useGroups ? pruneGroups(groups, tokens) : undefined),
    [useGroups, groups, tokens],
  )

  const parsed = useMemo(() => parsePattern(pattern), [pattern])
  const patternValid = !('errors' in parsed)

  const { styles, duplicateNames } = useMemo(
    () =>
      patternValid
        ? resolveStyles(tokens, parsed, fonts, activeGroups)
        : { styles: [], duplicateNames: [] },
    [tokens, parsed, patternValid, fonts, activeGroups],
  )

  const selected = useMemo(
    () => styles.filter((style) => !style.unavailableReason && !deselected.has(style.key)),
    [styles, deselected],
  )

  // Bind rather than copy, but only when the values actually came from variables
  // (SPEC §5). JSON and manual sources have no variable to point at.
  const bindingIndex = useMemo(() => buildBindingIndex(variables, roles), [variables, roles])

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
      ...(style.step.lineHeightPercent !== undefined && {
        lineHeightPercent: style.step.lineHeightPercent,
      }),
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

  /** Persists on every edit — a group setup is cheap to write and annoying to redo. */
  const commitGroups = useCallback((next: StyleGroup[]) => {
    setGroups(next)
    postToPlugin({ type: 'save-groups', groups: next })
  }, [])

  const enableGroups = () => {
    setUseGroups(true)
    // Seeded with a heading/body split rather than an empty list: two roughly
    // right groups are far quicker to adjust than two built from nothing across
    // twenty sizes.
    if (groups.length === 0) commitGroups(suggestGroups(tokens))
    if (pattern === DEFAULT_PATTERN) setPattern(DEFAULT_GROUP_PATTERN)
  }

  const generate = () => {
    setError(undefined)
    setResult(undefined)
    setBusy(true)
    setProgress({ done: 0, total: selected.length })

    const requests: StyleRequest[] = selected.map((style) => {
      const bindings = source === 'variables' ? bindingsFor(style, bindingIndex) : undefined
      return {
        name: style.name,
        family: style.family,
        weight: style.weight,
        size: style.step.size,
        ...(style.step.lineHeightPercent !== undefined && {
          lineHeightPercent: style.step.lineHeightPercent,
        }),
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
            <ScaleEditor scale={tokens.scale} readOnly />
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

        <PoolEditor
          tokens={tokens}
          sourceTokens={sourceTokens}
          editable={source !== 'manual'}
          onChange={setPoolOverride}
          onReset={() => setPoolOverride(undefined)}
        />

        <div className="section">
          <div className="row spread">
            <label htmlFor="use-groups">Scope by group</label>
            <label className="switch">
              <input
                id="use-groups"
                type="checkbox"
                checked={useGroups}
                onChange={(e) => (e.target.checked ? enableGroups() : setUseGroups(false))}
              />
              <span className="hint">
                {useGroups ? 'on' : 'off — every combination is generated'}
              </span>
            </label>
          </div>
          {!useGroups && tokens.families.length > 1 && (
            <p className="hint">
              With {tokens.families.length} families and {tokens.scale.length} sizes this generates{' '}
              {tokens.families.length * tokens.weights.length * tokens.scale.length} styles,
              including every family at every size. Groups scope that down.
            </p>
          )}
        </div>

        {useGroups && (
          <GroupEditor
            groups={groups}
            tokens={tokens}
            onChange={(next) => commitGroups(groups.map((g) => (g.id === next.id ? next : g)))}
            onAdd={() =>
              commitGroups([
                ...groups,
                { ...groupFromPool(tokens, `group-${groups.length + 1}`, 'New group'), stepIds: [] },
              ])
            }
            onDuplicate={(group) =>
              commitGroups([
                ...groups,
                { ...group, id: `${group.id}-copy-${groups.length}`, name: `${group.name} copy` },
              ])
            }
            onRemove={(id) => commitGroups(groups.filter((g) => g.id !== id))}
          />
        )}

        <NamePattern
          pattern={pattern}
          onChange={setPattern}
          sample={styles[0]}
          grouped={useGroups}
        />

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
