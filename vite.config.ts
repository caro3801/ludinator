import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/auth-config.json': 'http://localhost:3000',
      '/ws': {
        target: 'ws://localhost:3000',
        rewriteWsOrigin: true,
        ws: true,
      },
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
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        update: resolve(__dirname, 'update.html'),
        fest: resolve(__dirname, 'fest.html'),
        admin: resolve(__dirname, 'admin.html'),
      },
    },
  },
})
