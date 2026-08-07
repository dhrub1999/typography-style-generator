import type { SavedPairing } from '../core/pairing'

/**
 * Persistence for the confirmed size ↔ line-height mapping (SPEC §2.1).
 *
 * Document-scoped rather than per-user. `clientStorage` would keep the plugin
 * out of the user's file, but the pairing is a property of the file's tokens
 * rather than of one designer — with `clientStorage` every teammate opening the
 * same file redoes the same confirmation. Written under a namespace, and only
 * ever this one key.
 */
const NAMESPACE = 'typography-style-generator'
const PAIRING_KEY = 'sizeLineHeightMap'

export function readSavedPairing(): SavedPairing {
  const raw = figma.root.getSharedPluginData(NAMESPACE, PAIRING_KEY)
  if (!raw) return {}

  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}

    // Anything can write shared plugin data, so validate rather than trust. A
    // malformed entry drops out; it re-derives as `matched` or `inferred`.
    const pairing: SavedPairing = {}
    for (const [sizeId, lineHeightId] of Object.entries(parsed)) {
      if (typeof sizeId === 'string' && typeof lineHeightId === 'string') {
        pairing[sizeId] = lineHeightId
      }
    }
    return pairing
  } catch {
    return {}
  }
}

export function writeSavedPairing(pairing: SavedPairing): void {
  figma.root.setSharedPluginData(NAMESPACE, PAIRING_KEY, JSON.stringify(pairing))
}
