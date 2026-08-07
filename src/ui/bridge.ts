import { useEffect } from 'react'
import type { PluginMessage, UiMessage } from '../shared/messages'

/** Figma wraps UI → plugin messages in a `pluginMessage` envelope. */
export function postToPlugin(message: UiMessage): void {
  parent.postMessage({ pluginMessage: message }, '*')
}

/**
 * Subscribes to plugin → UI messages.
 *
 * `handler` is read through a ref-free dependency on purpose: callers pass a
 * stable callback, and the listener is torn down on unmount so React 19's
 * StrictMode double-mount doesn't leave a duplicate subscription behind.
 */
export function usePluginMessages(handler: (message: PluginMessage) => void): void {
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      const message = event.data?.pluginMessage as PluginMessage | undefined
      if (message) handler(message)
    }
    window.addEventListener('message', listener)
    return () => window.removeEventListener('message', listener)
  }, [handler])
}
