import { useCallback, useEffect, useMemo, useState } from 'react'
import { parsePattern } from '../core/naming'
import { resolveStyles } from '../core/resolve'
import type { ScaleStep } from '../core/types'
import type { FontIndex, GenerateResult, PluginMessage, StyleRequest } from '../shared/messages'
import { postToPlugin, usePluginMessages } from './bridge'
import { NamePattern } from './components/NamePattern'
import { PreviewList } from './components/PreviewList'
import { ResultSummary } from './components/ResultSummary'
import { ScaleEditor } from './components/ScaleEditor'
import { TokenList } from './components/TokenList'
import { parseTokenList } from '../core/adapters/manual'

const DEFAULT_SCALE: ScaleStep[] = [
  { name: 'xs', size: 12, lineHeight: 16 },
  { name: 'sm', size: 14, lineHeight: 20 },
  { name: 'md', size: 16, lineHeight: 24 },
  { name: 'lg', size: 20, lineHeight: 28 },
]

export function App() {
  const [fonts, setFonts] = useState<FontIndex>()
  const [familiesInput, setFamiliesInput] = useState('Inter')
  const [weightsInput, setWeightsInput] = useState('Regular, Medium, Bold')
  const [scale, setScale] = useState<ScaleStep[]>(DEFAULT_SCALE)
  const [pattern, setPattern] = useState('{family}/{weight}/{step}')
  const [deselected, setDeselected] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const [result, setResult] = useState<GenerateResult>()
  const [error, setError] = useState<string>()

  const onMessage = useCallback((message: PluginMessage) => {
    switch (message.type) {
      case 'init':
        setFonts(message.fonts)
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

  const tokens = useMemo(
    () => ({ families: parseTokenList(familiesInput), weights: parseTokenList(weightsInput), scale }),
    [familiesInput, weightsInput, scale],
  )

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

  const generate = () => {
    setError(undefined)
    setResult(undefined)
    setBusy(true)
    setProgress({ done: 0, total: selected.length })
    const requests: StyleRequest[] = selected.map((style) => ({
      name: style.name,
      family: style.family,
      weight: style.weight,
      size: style.step.size,
      lineHeight: style.step.lineHeight,
      ...(style.step.letterSpacing !== undefined && { letterSpacing: style.step.letterSpacing }),
      ...(style.step.textTransform !== undefined && { textTransform: style.step.textTransform }),
      ...(style.step.paragraphSpacing !== undefined && { paragraphSpacing: style.step.paragraphSpacing }),
    }))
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

        {result && <ResultSummary result={result} onDismiss={() => setResult(undefined)} />}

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

        <NamePattern pattern={pattern} onChange={setPattern} sample={styles[0]} />

        <PreviewList
          styles={styles}
          deselected={deselected}
          duplicateNames={duplicateNames}
          onToggle={toggle}
          onSetAll={setAll}
        />
      </div>

      <footer className="footer">
        <span className="hint">
          {busy && progress
            ? `Writing ${progress.done} of ${progress.total}…`
            : fonts
              ? `${Object.keys(fonts).length} font families available`
              : 'Loading fonts…'}
        </span>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || selected.length === 0}
          onClick={generate}
        >
          Generate {selected.length} {selected.length === 1 ? 'style' : 'styles'}
        </button>
      </footer>
    </main>
  )
}
