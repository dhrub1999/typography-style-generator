import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/**
 * Renames Vite's emitted index.html to the ui.html that manifest.json points at.
 *
 * Done on disk in writeBundle rather than by remapping the bundle object, which
 * Vite 8's rolldown backend ignores with a warning.
 */
function emitAsUiHtml(): Plugin {
  return {
    name: 'emit-as-ui-html',
    enforce: 'post',
    async writeBundle(options) {
      const dir = options.dir ?? ''
      await rename(`${dir}/index.html`, `${dir}/ui.html`)
    },
  }
}

// Figma serves the plugin UI as a single srcdoc iframe with no origin and no dev
// server, so every asset has to be inlined into one HTML file.
//
// The emitted script stays `type="module"`: it is inline and import-free, so it
// needs no module resolution, and its implicit defer is what guarantees #root
// exists before React mounts. Forcing a classic IIFE instead makes rolldown emit
// lazy module wrappers that define the entry without ever invoking it — a blank
// page with no error in the console.
export default defineConfig({
  root: fileURLToPath(new URL('./src/ui', import.meta.url)),
  plugins: [react(), viteSingleFile(), emitAsUiHtml()],
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: false, // dist/plugin.js is written by the esbuild pass
    target: 'es2017',
    assetsInlineLimit: Infinity,
    modulePreload: false,
    cssCodeSplit: false,
  },
})
