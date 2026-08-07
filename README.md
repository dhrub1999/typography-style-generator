# Typography Style Generator

A Figma plugin that builds a whole set of Text Styles from your design tokens — and rebuilds it
correctly when the tokens change.

Point it at your Figma Variables, a DTCG or Tokens Studio JSON file, or type the values in. Scope
which families, weights and sizes are allowed to combine. See every resulting style name before a
single one is written. Re-run it later and it patches what changed instead of starting over, so
text layers keep their style links.

<p align="center">
  <img src="public/plugin-panel.png" alt="The plugin panel: token source tabs, typography scale, and a Heading group scoping families, weights and sizes" width="480">
</p>

---

## Why it exists

Generating text styles is a cartesian product, and the naive product is almost always wrong.

With two families, ten weights and thirteen sizes you get **260 styles** — including your display
face at 11px, your body face at 96px, and headings in ExtraLight that nobody will ever use. Then
your tokens change, and you either hand-edit dozens of styles or delete and recreate them, which
breaks every text layer pointing at them.

This plugin addresses both: **groups** scope the product down to the styles you actually want, and
**regeneration** updates in place.

---

## Features

### Style groups

The core idea. A group states one intent — *"Heading is Gambetta, in three weights, at seven
sizes"* — and generation is the union of each group's own product.

| | Styles |
|---|---|
| Ungrouped (2 families × 10 weights × 13 sizes) | 260 |
| Split into Heading and Body | 130 |
| Heading trimmed to Medium / Semibold / Bold | **81** |

One family can play two roles: Display and Heading can both be Gambetta with different weights and
sizes. Every member is a chip you click on or off, sizes have a `from`/`to` shortcut for contiguous
bands, and the pool of families, weights and sizes is editable regardless of source — so you can
trial an 18px step before committing it to variables.

Groups are saved to the Figma file, so the setup survives closing the plugin and travels to whoever
opens it next.

### Three token sources

<p align="center">
  <img src="public/variables-source.png" alt="The Variables source reading a typography collection, with families, weights and a 13-step scale" width="900">
</p>

- **Figma Variables** — local variables are read and classified into families, weights and sizes.
  Anything the heuristic doesn't recognise is left unassigned rather than guessed into a bucket.
- **JSON import** — DTCG and Tokens Studio, detected from the file's shape rather than asked for.
  Aliases are resolved, and problems are reported by token path.
- **Manual entry** — type the values. Zero setup, works in any file.

Everything downstream is source-agnostic.

### Line height that doesn't guess

Line height is an optional **percentage of the font size**, defaulting to Figma's AUTO. Percent
survives a size change — a step moved from 16px to 17px keeps its proportions instead of silently
tightening — and there is no second list of numbers to match sizes against, so nothing has to be
inferred.

Whatever a token file uses, it lands in one unit: `1.5`, `"150%"` and `"24px"` on a 16px step all
become 150%.

### Naming engine

Presets plus an editable pattern with a live preview. Tokens are `{group}` `{family}` `{weight}`
`{size}` `{lineHeight}` `{step}`, with `|lower` `|upper` `|capitalize` filters. A `/` nests as a
folder in Figma's style list.

Two things block the run rather than producing wrong output: an unknown token like `{wieght}`,
which would otherwise name 48 styles `Inter//14`, and a pattern that maps two combinations onto one
name, where Figma would silently let the last write win.

### Preview before anything is written

Every resulting style name with a per-row toggle and a running count. Deselect the combinations you
don't want. Unavailable `family × weight` faces are greyed out with a reason and skipped — a
nearest weight is **never** substituted, because a style called `Poppins/Light/14` that actually
renders Regular is a silent lie inside a design system.

### Variable binding

When the source is Variables, `fontFamily`, `fontStyle` and `fontSize` are **bound** to their
source variables rather than copied. Change `size/md` in the variables panel and every style using
it updates, with no re-run. Raw values are written first, so a field whose binding is rejected
still holds a correct literal.

### Regeneration with a diff

<p align="center">
  <img src="public/generated-styles.png" alt="Generated Text Styles nested as Heading/Medium in Figma's styles panel" width="900">
</p>

Existing styles are matched **by name** and patched in place, so text layers keep their links. The
panel shows what the run will do before you commit to it — how many to create, how many to update,
and exactly which properties change.

Styles the plugin made that no longer map to a token are surfaced with per-row **Delete / Keep**,
and are never removed automatically. Deletion asks twice. Figma doesn't undo style deletion
cleanly, so that choice stays with you.

### DTCG export

The resolved token set exports back to DTCG JSON as primitives, with copy and download.

---

## Install

The plugin isn't published to the Figma Community yet, so run it locally:

```sh
git clone https://github.com/tamalbiswas/typography-style-generator.git
cd typography-style-generator
bun install
bun run build
```

Then in Figma: **Plugins → Development → Import plugin from manifest…** and pick `manifest.json`.
After a rebuild, re-run the plugin to pick up the changes.

## Development

```sh
bun run dev        # rebuild both bundles on change
bun run test       # vitest over src/core and the pure parts of src/plugin
bun run typecheck  # tsc -b across all three projects
bun run lint
```

## Architecture

Three source trees, each with its own tsconfig, so the boundaries are enforced by the type checker
rather than by convention:

| Path | Runs in | Notes |
|---|---|---|
| `src/core` | anywhere | Pure. No `figma.*`, no React, no DOM. Token adapters, combination generation, grouping, the naming engine, diffing. Carries almost all of the tests. |
| `src/plugin` | Figma sandbox | The `figma.*` API. Bundled by esbuild to a single IIFE — the sandbox has no module loader. |
| `src/ui` | iframe | React. Bundled by Vite into one self-contained HTML file, since the iframe has no dev server and no origin. |
| `src/shared` | both | Just the UI ↔ plugin message union. |

`src/core` is compiled by *both* the app and plugin tsconfigs, so a stray `figma.` or `document.`
reference inside the pure layer fails the build instead of being caught in review.

## Known limits

- **Only variables local to the open file are read.** Variables published from a shared library do
  not appear in the Variables source. Open the file that publishes them, or use the JSON source.
- **Variable modes are out of scope.** Variables are read in each collection's *default* mode.
- **`textTransform` and `paragraphSpacing` don't survive a DTCG export round trip.** DTCG's
  typography model has no text-case or paragraph-spacing concept; carrying them would need a vendor
  `$extensions` block.
- **Optional per-step fields reset when cleared.** A blank letter spacing writes Figma's default
  rather than leaving the previous value in place, so generated styles always match the tokens.
- **Line height is never bound to a variable**, because it is a proportion rather than a value any
  variable holds. Family, style and size still bind.

## Data written to your file

The plugin stores your style groups on the document root via `setSharedPluginData`, under the
`typography_style_generator` namespace. This is deliberate: a group setup describes the file's own
type system, so a teammate opening it gets the same scoping rather than rebuilding it.

Nothing else is written outside the Text Styles you generate. Generated styles are tagged with
plugin data so regeneration can tell them apart from hand-made ones — which is why a style you made
yourself is never offered for deletion.

---

## Creator

Built by **Tamal Biswas** — [tamalbiswas.com](https://tamalbiswas.com)

See [`SPEC.md`](./SPEC.md) for the full behaviour spec.
