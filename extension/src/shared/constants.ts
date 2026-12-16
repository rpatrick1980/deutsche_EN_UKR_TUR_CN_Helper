import { Settings, ALL_LANGUAGES, TargetLanguage } from './types'

export const MAX_WORDS = 700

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

function allEnabled(): Record<TargetLanguage, boolean> {
  return ALL_LANGUAGES.reduce((acc, l) => {
    acc[l] = true
    return acc
  }, {} as Record<TargetLanguage, boolean>)
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  model: DEFAULT_MODEL,
  level: DEFAULT_LEVEL,
  enabledLanguages: allEnabled(),
  darkMode: false,
  pushContent: false,
  panelMode: 'expanded',
  panelWidthPct: 25,
  fontScale: 100,
}

export const CONTEXT_MENU = {
  lookup: 'grh_lookup',
} as const
