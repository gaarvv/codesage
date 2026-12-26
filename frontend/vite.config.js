import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import devApi from './server/dev.js'

export default defineConfig({
  plugins: [react(), devApi()],
  // Google's button needs to know which page it's on, also over plain http.
  server: { headers: { 'Referrer-Policy': 'no-referrer-when-downgrade' } },
  // PGlite ships its own WebAssembly files, so Vite must not pre-bundle it.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.js'], exclude: ['tests/node/run/**', 'tests/node/node_modules/**'], testTimeout: 30000, hookTimeout: 30000 },
})
