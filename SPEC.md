# Typography Style Generator — Build Spec

Derived from the PRD (*Figma Plugin Proposal: Typography Style Generator*, Tamal Biswas, Tech PM)
plus the decisions resolved in the build questionnaire. Where this document and the PRD differ,
this document wins — the differences are noted inline.

---

## 1. Core model

The PRD's example tree implies `family × weight × size` while its prose says "each size maps to
its corresponding line height". Resolved: **line height is not an independent dimension.**

```ts
type ScaleStep = {
  name?: string          // "xs", "Body/Medium", "Heading/H4" — falls back to String(size)
  size: number           // px
  lineHeight: number     // px
  letterSpacing?: number // optional, applied only when present
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize'
  paragraphSpacing?: number
}

type TokenSet = {
  families: string[]     // "Inter", "Poppins"
  weights: string[]      // "Regular", "Medium", "Bold" — Figma font *style* names
  scale: ScaleStep[]
}
```

Generation is:

```
styles = families × weights × scale
```

`2 families × 4 weights × 6 steps = 48` styles — not the 288 a four-axis product would produce,
and no 14px text on 32px leading.

A scale `name` may itself contain `/` (`Heading/H4`), which nests as a Figma style folder. This
reaches the PRD's "Semantic Style Generation" future enhancement in MVP purely through naming,
with no extra machinery.

---

## 2. Token sources

Three sources, normalized by an adapter layer into one `TokenSet`. Everything downstream is
source-agnostic except variable binding (§5).

| Source | Notes |
|---|---|
| **Figma local Variables** | Scan local collections. STRING vars → families / weights, FLOAT vars → sizes / line heights. Pairing size↔lineHeight needs a heuristic (name match, then index) with user override in the scale editor. |
| **JSON import** | DTCG (`$type: "typography"` and primitive refs) and Tokens Studio formats. Paste or file upload. |
| **Manual entry** | Type the sets directly. Zero setup, works in any file, the demo path. |

The adapter is the only place that knows about a source. Adding a fourth later (e.g. reading
existing Text Styles) means one new adapter, no downstream changes.

### 2.1 Size ↔ line-height pairing (Variables source)

Primitive variable collections carry sizes and line heights as two flat, unordered lists. Pairing
them is the one genuinely ambiguous step in the Variables adapter. Strategy, in strict priority
order — **deterministic first, index order last**:

1. **Saved explicit mapping.** If the user has already confirmed a mapping in this file, reuse it
   verbatim. Persisted keyed by **variable ID, not name**, so renaming `size/md` doesn't lose the
   pairing. (See storage note below.)
2. **Name match.** Match on normalized names: lowercase, strip the collection path and separators,
   and drop category words (`size`, `font-size`, `fontsize`, `leading`, `line-height`,
   `lineheight`, `text`). So `Size/md` ↔ `Leading/md` → `md`; `body-md` ↔ `body-md`; `16` ↔ `16`.
   Exact normalized equality only — no fuzzy or prefix matching, which would reintroduce
   confident-but-wrong pairs.
3. **User review.** Every inferred pairing is shown in the Typography Scale editor before anything
   is generated, and is editable. Rows are badged by how they were derived — `saved`, `matched`,
   `inferred` — so a guess never looks like a confirmed fact.
4. **Index fallback.** Only for steps left unpaired after (1) and (2): sort both remaining lists
   ascending and pair positionally. Always badged `inferred`, and the editor surfaces a banner
   noting that some rows were guessed by order.

Confirming the editor writes the mapping back to (1), so the guesswork happens at most once per
file.

**The Typography Scale editor is the source of truth.** Auto-pairing only reduces manual setup; it
never generates without a pass through the editor.

*Open decision — where the saved mapping lives.* `figma.clientStorage` is per-user, so a teammate
opening the same file re-does the confirmation. Document-scoped `setSharedPluginData` travels with
the file and benefits the whole team, at the cost of writing to their document. Recommendation:
shared plugin data on the document root, since this is a design-system-team tool and the mapping
is a property of the file's tokens, not of one designer.

---

## 3. Naming engine

**Presets that populate an editable pattern field.** Live preview under the input.

Tokens: `{family}` `{weight}` `{size}` `{lineHeight}` `{step}` (the scale name, falling back to
size). Optional case filters: `{family|lower}`, `{step|upper}`.

Presets, from the PRD:

- `{family}/{weight}/{step}` → `Inter/Regular/14`
- `{weight} {step}` → `Regular 14`
- `Typography/{family}/{weight}/{step}` → `Typography/Inter/Regular/14`

`/` creates folder nesting in Figma's style list.

---

## 4. Preview and selection

Before anything is written: a **preview list of every resulting style name with per-row toggles**,
plus a running count. Users can deselect combinations they'd never use (`Bold/xs`), and naming
mistakes get caught before 48 styles land in the file.

```
48 styles — 46 selected

☑ Inter/Regular/xs     12/16
☑ Inter/Regular/sm     14/20
☐ Inter/Bold/xs        12/16
☑ Inter/Bold/lg        20/28
                      [ Generate 46 styles ]
```

---

## 5. Variable binding

When the source is **Figma Variables**, bind the generated style's properties to the source
variables rather than copying values — so changing the `size/md` variable updates every style
using it with no re-run. For JSON and manual sources, write raw values.

```
Source = Variables            Source = JSON / manual
  Inter/Regular/md              Inter/Regular/md
    fontSize   → 🔗 size/md       fontSize   = 16
    lineHeight → 🔗 leading/md    lineHeight = 24
```

*Implementation note:* verify which text-style fields Figma's current plugin API accepts for
`setBoundVariable` (`fontFamily`, `fontStyle`, `fontSize`, `lineHeight`, `letterSpacing`, …)
before committing to the binding path; fall back to raw values per-field where binding is
unsupported, and say so in the result summary rather than failing.

This is the sharpest differentiator versus existing plugins, which go Text Styles → Tokens.

---

## 6. Regeneration (core MVP, not polish)

Backs the PRD success metric "one-click regeneration after token updates".

Match existing styles **by generated name**, then:

- **changed** → patch only the differing properties in place (text layers keep their style link)
- **missing** → create
- **identical** → leave alone
- **orphaned** (a style the plugin previously made that no longer maps to a token) → surface it,
  never auto-delete; offer Delete / Keep per row

Result summary:

```
Regenerate →
  12 updated
   6 created
   2 unchanged
   1 no longer in tokens:
       Inter/Light/11   [Delete] [Keep]
```

Style deletion doesn't undo cleanly in Figma, which is why full-sync auto-delete was rejected.

---

## 7. Font availability

Not every `family × weight` pair exists — Figma rejects `loadFontAsync` for a missing face.

**Validate upfront.** Query available fonts on load, grey out invalid pairs in the preview with a
reason, skip them on generate, and report the skip count. Never substitute a nearest weight: a
style named `Poppins/Light/14` that actually renders Regular is a silent lie inside a design
system.

```
⚠ Poppins / Light — not available
   6 styles will be skipped
```

---

## 8. Scope

**In:** family, weight, size/line-height pair, the three token sources, naming engine, preview +
selection, variable binding, regeneration with diff, font validation.

**In, as optional per-step fields** (absent by default, applied only when specified — no change to
the core flow): letter spacing, text transform, paragraph spacing.

**Also in:** export the resolved `TokenSet` back to DTCG JSON.

**Out (later):** responsive typography, variable modes, a dedicated semantic-style builder beyond
what scale naming already gives.

---

## 9. Stack

TypeScript + React + Vite.

- `src/ui/` — React iframe UI, built by Vite to a single inlined HTML file
- `src/plugin/` — sandbox thread (`figma.*` API), bundled with esbuild
- `src/core/` — pure, framework-free: token adapters, combination generation, naming engine,
  diffing. No `figma.*` and no React, so it is unit-testable in plain Node.

The core being pure is what makes the naming engine and diff logic testable without a Figma
runtime — worth holding to as the plugin grows.
