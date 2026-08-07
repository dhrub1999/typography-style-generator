import type { PluginMessage, UiMessage } from '../shared/messages'
import { readFontIndex } from './fonts'
import { readSavedPairing, writeSavedPairing } from './storage'
import { deleteStyles, generateStyles, readStyleSnapshots } from './styles'
import { readVariableRows } from './variables'

figma.showUI(__html__, { width: 480, height: 640, themeColors: true })

function post(message: PluginMessage): void {
  figma.ui.postMessage(message)
}

figma.ui.onmessage = async (message: UiMessage) => {
  try {
    switch (message.type) {
      case 'ui-ready': {
        post({
          type: 'init',
          fonts: await readFontIndex(),
          variables: await readVariableRows(),
          savedPairing: readSavedPairing(),
        })
        post({ type: 'styles', styles: await readStyleSnapshots() })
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
