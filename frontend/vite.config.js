import { defineConfig } from 'vite'

const backend = process.env.API_BASE_URL || 'http://127.0.0.1:8000'

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': backend,
      '/rpc': backend,
    },
  },
})
