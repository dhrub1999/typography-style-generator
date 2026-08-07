import { defineConfig } from 'vitest/config'

// Deliberately does not extend vite.config.ts: that config is rooted at src/ui for
// the plugin iframe build.
//
// Coverage is src/core, the pure layer, plus the few things in src/plugin that
// can be checked without a Figma runtime — constants and charset rules that fail
// loudly at load time and are invisible to the type checker.
export default defineConfig({
  test: {
    include: ['src/core/**/*.test.ts', 'src/plugin/**/*.test.ts'],
    environment: 'node',
  },
})
