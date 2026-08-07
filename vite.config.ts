import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/**
 * Post-processes Vite's emitted HTML into the single file manifest.json points at:
 *
 *  - renames index.html → ui.html
 *  - drops `type="module" crossorigin` from the inlined script
 *
 * Both happen on disk in writeBundle rather than by remapping the bundle object,
 * which Vite 8's rolldown backend ignores. The script is already a classic IIFE
 * with no imports (see build.rollupOptions), and a plain script is the reliable
 * path inside Figma's srcdoc iframe.
 */
function emitAsUiHtml(): Plugin {
  return {
    name: 'emit-as-ui-html',
    enforce: 'post',
    async writeBundle(options) {
      const dir = options.dir ?? ''
      const source = `${dir}/index.html`
      const html = await readFile(source, 'utf8')
      await writeFile(`${dir}/ui.html`, html.replace(/<script type="module" crossorigin>/g, '<script>'))
      await unlink(source)
    },
  }
}

// Figma serves the plugin UI as a single srcdoc iframe with no origin and no dev
// server, so every asset has to be inlined into one HTML file.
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
    // Classic IIFE rather than an inline `type="module"` script: Figma renders the
    // UI through a srcdoc iframe, where module scripts are the fragile path.
    rollupOptions: {
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
})
