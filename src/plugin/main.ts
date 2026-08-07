import type { PluginMessage, UiMessage } from '../shared/messages'
import { readFontIndex } from './fonts'
import { readSavedPairing, writeSavedPairing } from './storage'
import { deleteStyles, generateStyles, readStyleSnapshots } from './styles'
import { readVariableRows } from './variables'

figma.showUI(__html__, { width: 480, height: 640, themeColors: true })

function post(message: PluginMessage): void {
  figma.ui.postMessage(message)
}

/**
 * Runs one startup read, falling back to `empty` and recording why.
 *
 * Startup reads are independent: fonts still work without variables, variables
 * still work without a saved pairing. Failing the lot because one of them threw
 * hides the working parts and points the user at the wrong problem.
 */
async function attempt<T>(
  label: string,
  warnings: string[],
  read: () => T | Promise<T>,
  empty: T,
): Promise<T> {
  try {
    return await read()
  } catch (error) {
    warnings.push(`Could not read ${label}: ${error instanceof Error ? error.message : String(error)}`)
    return empty
  }
}

figma.ui.onmessage = async (message: UiMessage) => {
  try {
    switch (message.type) {
      case 'ui-ready': {
        // Each read is independent and degrades on its own. Building the message
        // inline meant one throwing call took the whole init with it — the
        // panel then showed no fonts and no variables, blaming the wrong thing.
        const warnings: string[] = []
        const fonts = await attempt('fonts', warnings, readFontIndex, {})
        const variables = await attempt('variables', warnings, readVariableRows, [])
        const savedPairing = await attempt('saved pairing', warnings, readSavedPairing, {})

        post({ type: 'init', fonts, variables, savedPairing, warnings })
        post({
          type: 'styles',
          styles: await attempt('text styles', warnings, readStyleSnapshots, []),
        })
        break
      }
      case 'save-pairing': {
        writeSavedPairing(message.pairing)
        break
      }
      case 'generate': {
        const result = await generateStyles(message.styles, (done, total) =>
          post({ type: 'progress', done, total }),
        )
        post({ type: 'result', result })
        // Re-read rather than patching the UI's copy: the file is the truth, and
        // the next diff has to be against what is actually there now.
        post({ type: 'styles', styles: await readStyleSnapshots() })
        break
      }
      case 'delete-styles': {
        const failures = await deleteStyles(message.ids)
        if (failures.length > 0) {
          post({ type: 'error', message: failures.map((f) => f.reason).join('; ') })
        }
        post({ type: 'styles', styles: await readStyleSnapshots() })
        break
      }
      case 'resize': {
        figma.ui.resize(message.width, message.height)
        break
      }
    }
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
