import { Settings, LanguageSlot } from './types'

export const MAX_WORDS = 700
export const MAX_TARGET_LANGUAGES = 4

/** Injected at build time (vite.config.ts) from GRH_SERVER_URL or ../frontend/.env REACT_APP_BACKEND_URL. */
declare const __GRH_SERVER_URL__: string
export const DEFAULT_SERVER_URL: string =
  typeof __GRH_SERVER_URL__ === 'string' ? __GRH_SERVER_URL__.replace(/\/+$/, '') : ''

/** Selections with at most this many words get a dictionary entry (e.g. "Hund", "der Hund"). */
export const WORD_MODE_MAX_WORDS = 2

export const DEFAULT_MODEL = 'gpt-4o-mini'
export const DEFAULT_LEVEL = 'B1'
export const TTS_MODEL = 'gpt-4o-mini-tts'
export const TTS_VOICE = 'marin'
export const TTS_INSTRUCTIONS =
  'You are a native German speaker. The input text is ALWAYS German — even a single short word that might look English. Read it aloud in clear standard German (Hochdeutsch) with correct German pronunciation of every letter, umlaut and ending. Do not translate, do not add or omit anything, read exactly what is written at a calm, natural learner-friendly pace.'
export const TTS_MAX_CHARS = 4096

export const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export const STORAGE_KEYS = {
  settings: 'grh_settings',
  cache: 'grh_cache',
} as const

export const DEFAULT_TARGET_LANGUAGES: LanguageSlot[] = [
  { name: 'English', enabled: true },
  { name: 'Ukrainian', enabled: true },
  { name: 'Turkish', enabled: true },
]

export const DEFAULT_SETTINGS: Settings = {
  provider: 'server',
  serverUrl: DEFAULT_SERVER_URL,
  apiKey: '',
  model: DEFAULT_MODEL,
  level: DEFAULT_LEVEL,
  targetLanguages: DEFAULT_TARGET_LANGUAGES,
  darkMode: false,
  pushContent: false,
  panelMode: 'expanded',
  panelWidthPct: 25,
  fontScale: 100,
}

export const CONTEXT_MENU = {
  lookup: 'grh_lookup',
} as const
