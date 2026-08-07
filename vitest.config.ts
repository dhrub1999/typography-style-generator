import { defineConfig } from 'vitest/config'

// Deliberately does not extend vite.config.ts: that config is rooted at src/ui for
// the plugin iframe build. Tests only ever cover src/core, the pure layer.
export default defineConfig({
  test: {
    include: ['src/core/**/*.test.ts'],
    environment: 'node',
  },
})
