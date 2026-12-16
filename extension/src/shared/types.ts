/** English name of a language from shared/languages.ts (e.g. "Ukrainian"). */
export type TargetLanguage = string

/** One of up to MAX_TARGET_LANGUAGES slots configured in Settings. */
export interface LanguageSlot {
  name: TargetLanguage
  enabled: boolean
}

export type LearnerLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
export const ALL_LEVELS: LearnerLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/** 'server' = German Reading Helper proxy (key stays on the server); 'own' = user's own OpenAI key. */
export type Provider = 'server' | 'own'

/** 'word' = single word / short lexical unit → dictionary entry; 'text' = sentence/paragraph → translations only. */
export type LookupMode = 'word' | 'text'

export interface Settings {
  provider: Provider
  serverUrl: string
  apiKey: string
  model: string
  level: LearnerLevel
  targetLanguages: LanguageSlot[]
  darkMode: boolean
  pushContent: boolean
  panelMode: 'compact' | 'expanded'
  panelWidthPct: number
  fontScale: number
}

export type Translations = Record<TargetLanguage, string>

export interface DictionaryEntry {
  lemma: string
  wordType: string
  article?: string | null
  plural?: string | null
  inflection?: string | null
  forms?: string | null
  notes: string[]
  examples: string[]
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  error?: boolean
}

export interface CacheEntry {
  ts: number
  translations?: Translations
  entry?: DictionaryEntry
}

// Messages: content <-> background
export interface RunActionMessage {
  type: 'RUN_ACTION'
  selectionText: string
}

export interface LookupRequestMessage {
  type: 'LOOKUP_REQUEST'
  mode: LookupMode
  text: string
  languages: TargetLanguage[]
}

export interface LookupResponseMessage {
  ok: boolean
  error?: string
  translations?: Translations
  entry?: DictionaryEntry
  cached?: boolean
}

export interface ChatRequestMessage {
  type: 'CHAT_REQUEST'
  sourceText: string
  translations?: Translations
  entry?: DictionaryEntry
  messages: ChatMessage[]
}

export interface ChatResponseMessage {
  ok: boolean
  error?: string
  reply?: string
}

export interface TtsRequestMessage {
  type: 'TTS_REQUEST'
  text: string
}

export interface TtsResponseMessage {
  ok: boolean
  error?: string
  audio?: string // base64 mp3
}

export type RuntimeMessage =
  | RunActionMessage
  | LookupRequestMessage
  | ChatRequestMessage
  | TtsRequestMessage
