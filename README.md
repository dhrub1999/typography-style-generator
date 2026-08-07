# Typography Style Generator

A Figma plugin that generates Text Styles from a token set as `families × weights × scale`.

Tokens can come from Figma local Variables, a JSON import (DTCG or Tokens Studio), or manual
entry. Every run passes through a preview where you can see and deselect individual combinations
before anything is written to the file. Re-running matches existing styles by name and patches
only what changed, so text layers keep their style links.

See [`SPEC.md`](./SPEC.md) for the full behaviour spec.

## What it does

- **Style groups.** Named subsets — "Heading is Gambetta, in three weights, at seven sizes" —
  generated as the union of each group's own product. Without them a two-family, ten-weight,
  thirteen-size pool generates 260 styles including a display face at 11px and a body face at 96px;
  with them it generates the 81 you actually want. One family can play two roles, and the pool of
  families, weights and sizes is editable regardless of source.
- **Three token sources.** Figma local Variables, a JSON import (DTCG or Tokens Studio, detected
  rather than asked for), or manual entry. Everything downstream is source-agnostic.
- **Line height as an optional percentage**, defaulting to Figma's AUTO. Percent survives a size
  change, and there is no second list of numbers to match sizes against — so nothing is guessed.
- **A naming engine** with presets and a live preview. `{family}/{weight}/{step}` and friends;
  `/` nests as a folder. An unknown token or a pattern that maps two combinations onto one name
  blocks the run rather than producing wrong names.
- **A preview** of every resulting style with per-row toggles, before anything is written.
- **Variable binding.** When the source is Variables, `fontFamily`, `fontStyle` and `fontSize` bind
  to their source variables rather than being copied, so changing a variable updates every style
  using it with no re-run.
- **Regeneration.** Existing styles match by name and are patched in place, so text layers keep
  their style link. Styles the plugin made that no longer map to a token are surfaced with per-row
  Delete / Keep and are never removed automatically.
- **Font validation.** Unavailable `family × weight` pairs are greyed out with a reason and skipped.
  A nearest weight is never substituted.
- **DTCG export** of the resolved token set.

## Development

```sh
bun install
bun run build      # → dist/ui.html + dist/plugin.js
bun run dev        # rebuild both bundles on change
bun run test       # vitest over src/core and the pure parts of src/plugin
bun run typecheck  # tsc -b across all three projects
```

Then in Figma: **Plugins → Development → Import plugin from manifest…** and pick `manifest.json`.
After a rebuild, re-run the plugin to pick up changes.

## Architecture

Three source trees, each with its own tsconfig so the boundaries are enforced by the type checker
rather than by convention:

| Path | Runs in | Notes |
|---|---|---|
| `src/core` | anywhere | Pure. No `figma.*`, no React, no DOM. Token adapters, combination generation, the naming engine, grouping, diffing. Carries almost all the tests. |
| `src/plugin` | Figma sandbox | The `figma.*` API. Bundled by esbuild to a single IIFE — the sandbox has no module loader. |
| `src/ui` | iframe | React. Bundled by Vite into one self-contained HTML file, since the iframe has no dev server and no origin. |
| `src/shared` | both | Just the UI ↔ plugin message union. |

`src/core` is included in both the app and plugin tsconfigs, so a stray `figma.` or `document.`
reference inside it fails the build.

## Known limits

- **Only variables local to the open file are read.** Variables published from a shared library do
  not appear in the Variables source. Open the file that publishes them, or use the JSON source.
- **Variable modes** are out of scope (SPEC §8). Variables are read in each collection's *default*
  mode.
- **`textTransform` and `paragraphSpacing` do not survive a DTCG export round trip.** DTCG's
  typography model has no text-case or paragraph-spacing concept; carrying them would need a vendor
  `$extensions` block.
- **Optional per-step fields reset when cleared.** A blank letter spacing writes Figma's default
  rather than leaving the previous value in place, so the generated styles always match the tokens.
- **DTCG line height is ambiguous by design.** The spec types it as a unitless multiplier while most
  real files use a dimension. A bare number below 4 is read as a multiplier, an explicit `%` as
  itself, and an absolute length as a proportion of the size it sits on. All three become a percent.
- **Line height is never bound to a variable**, because it is a proportion rather than a value any
  variable holds. Family, style and size still bind.

## Data written to your file

The plugin stores your style groups on the document root via `setSharedPluginData` under the
`typography_style_generator` namespace. This is deliberate: a group setup describes the file's own
type system, so a teammate opening it should get the same scoping rather than rebuilding it.

Nothing else is written outside the Text Styles you generate, and generated styles are tagged with plugin data so regeneration can tell them apart
from hand-made ones.
