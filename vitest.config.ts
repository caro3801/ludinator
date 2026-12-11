import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.ts', 'keycloak/**/*.test.ts'],
    exclude: ['src/server/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'src/**/*.config.*', 'src/server/**'],
    },
  },
  resolve: {
    alias: {
      '@': '/src',
      '@shared': '/src/shared',
      '@crew': '/src/crew',
      '@fest': '/src/fest',
      '@server': '/src/server',
      '@client': '/src/client',
    },
  },
})
