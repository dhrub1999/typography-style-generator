# Typography Style Generator

A Figma plugin that generates Text Styles from a token set as `families × weights × scale`.

Tokens can come from Figma local Variables, a JSON import (DTCG or Tokens Studio), or manual
entry. Every run passes through a preview where you can see and deselect individual combinations
before anything is written to the file. Re-running matches existing styles by name and patches
only what changed, so text layers keep their style links.

See [`SPEC.md`](./SPEC.md) for the full behaviour spec.

## Development

```sh
bun install
bun run build      # → dist/ui.html + dist/plugin.js
bun run dev        # rebuild both bundles on change
bun run test       # vitest over src/core
bun run typecheck  # tsc -b across all three projects
```

Then in Figma: **Plugins → Development → Import plugin from manifest…** and pick `manifest.json`.
After a rebuild, re-run the plugin to pick up changes.

## Architecture

Three source trees, each with its own tsconfig so the boundaries are enforced by the type checker
rather than by convention:

| Path | Runs in | Notes |
|---|---|---|
| `src/core` | anywhere | Pure. No `figma.*`, no React, no DOM. Token adapters, combination generation, the naming engine, pairing, diffing. This is the only layer with unit tests. |
| `src/plugin` | Figma sandbox | The `figma.*` API. Bundled by esbuild to a single IIFE — the sandbox has no module loader. |
| `src/ui` | iframe | React. Bundled by Vite into one self-contained HTML file, since the iframe has no dev server and no origin. |
| `src/shared` | both | Just the UI ↔ plugin message union. |

`src/core` is included in both the app and plugin tsconfigs, so a stray `figma.` or `document.`
reference inside it fails the build.

## Data written to your file

The plugin stores the confirmed size ↔ line-height pairing on the document root via
`setSharedPluginData` under the `typography-style-generator` namespace. This is deliberate: the
pairing is a property of the file's tokens rather than of one designer, so a teammate opening the
same file doesn't have to redo the confirmation. Nothing else is written outside the Text Styles
you generate, and generated styles are tagged with plugin data so regeneration can tell them apart
from hand-made ones.
