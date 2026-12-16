import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.config'

/** Default proxy URL baked into the build: GRH_SERVER_URL env, else the app's REACT_APP_BACKEND_URL. */
function defaultServerUrl(): string {
  if (process.env.GRH_SERVER_URL) return process.env.GRH_SERVER_URL
  try {
    const env = readFileSync(resolve(__dirname, '../frontend/.env'), 'utf8')
    const m = env.match(/^REACT_APP_BACKEND_URL=(.+)$/m)
    if (m) return m[1].trim()
  } catch {
    // no frontend .env available
  }
  return ''
}

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  define: { __GRH_SERVER_URL__: JSON.stringify(defaultServerUrl()) },
  build: {
    target: 'esnext',
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: { port: 5173 },
  },
})
