import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/options/options.css'

// Stub the chrome.storage API so the real Options component renders in a plain
// browser for screenshot capture. Seed a realistic key so the field isn't empty.
const mem: Record<string, any> = {
  grh_settings: {
    apiKey: 'sk-proj-demo-xxxxxxxxxxxxxxxxxxxxxxxx',
    provider: 'server',
    serverUrl: 'https://example.invalid',
    model: 'gpt-4o-mini',
    level: 'B1',
    targetLanguages: [
      { name: 'English', enabled: true },
      { name: 'Ukrainian', enabled: true },
      { name: 'Turkish', enabled: false },
    ],
    darkMode: false,
    pushContent: false,
    panelMode: 'expanded',
    panelWidthPct: 26,
    fontScale: 100,
  },
}
;(globalThis as any).chrome = {
  storage: {
    local: {
      get: async (k: any) => (typeof k === 'string' ? { [k]: mem[k] } : {}),
      set: async (o: any) => {
        Object.assign(mem, o)
      },
    },
  },
  runtime: { openOptionsPage() {}, sendMessage() {} },
}

const { Options } = await import('../src/options/OptionsApp')
createRoot(document.getElementById('root')!).render(<Options />)
