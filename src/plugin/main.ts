import type { PluginMessage, UiMessage } from '../shared/messages'
import { readFontIndex } from './fonts'
import { generateStyles } from './styles'

figma.showUI(__html__, { width: 480, height: 640, themeColors: true })

function post(message: PluginMessage): void {
  figma.ui.postMessage(message)
}

figma.ui.onmessage = async (message: UiMessage) => {
  try {
    switch (message.type) {
      case 'ui-ready': {
        post({ type: 'init', fonts: await readFontIndex() })
        break
      }
      case 'generate': {
        const result = await generateStyles(message.styles, (done, total) =>
          post({ type: 'progress', done, total }),
        )
        post({ type: 'result', result })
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
