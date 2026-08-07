import { build, context } from 'esbuild'

// The Figma sandbox is not a browser: no module loader, no DOM, no dynamic import.
// The plugin thread has to ship as one self-contained IIFE.
const options = {
  entryPoints: ['src/plugin/main.ts'],
  outfile: 'dist/plugin.js',
  bundle: true,
  format: 'iife',
  target: 'es2017',
  logLevel: 'info',
}

if (process.argv.includes('--watch')) {
  const ctx = await context(options)
  await ctx.watch()
} else {
  await build(options)
}
