// AI service layer. Two providers:
//  - 'server': the German Reading Helper proxy (FastAPI) holds the OpenAI key.
//  - 'own':    the user's own OpenAI key, called directly from this service worker.
import {
  ChatRequestMessage,
  ChatResponseMessage,
  LookupMode,
  LookupResponseMessage,
  Settings,
  TargetLanguage,
  TtsResponseMessage,
} from '../shared/types'
import { TTS_INSTRUCTIONS, TTS_MAX_CHARS, TTS_MODEL, TTS_VOICE } from '../shared/constants'
import { buildChatMessages, buildLookupMessages } from './prompts'
import { getSettings } from './storage'

const OPENAI_CHAT = 'https://api.openai.com/v1/chat/completions'
const OPENAI_TTS = 'https://api.openai.com/v1/audio/speech'
const REQUEST_TIMEOUT_MS = 60000

type Fail = { ok: false; error: string }

function isFail(r: Response | Fail): r is Fail {
  return (r as Fail).ok === false
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}): Promise<Response | Fail> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
    if (!res.ok) return { ok: false, error: await errorCode(res) }
    return res
  } catch (err: any) {
    if (err?.name === 'AbortError') return { ok: false, error: 'TIMEOUT' }
    return { ok: false, error: 'NETWORK' }
  } finally {
    clearTimeout(timeout)
  }
}

/** Proxy errors arrive as {detail:{code}}; direct OpenAI errors are mapped from the status. */
async function errorCode(res: Response): Promise<string> {
  try {
    const data = await res.clone().json()
    const code = data?.detail?.code
    if (typeof code === 'string') return code
  } catch {
    // not JSON
  }
  if (res.status === 401) return 'INVALID_API_KEY'
  if (res.status === 429) return 'RATE_LIMIT'
  if (res.status === 404) return 'SERVER_UNREACHABLE'
  return `HTTP_${res.status}`
}

function serverUrl(settings: Settings): string | Fail {
  const url = (settings.serverUrl || '').replace(/\/+$/, '')
  if (!/^https?:\/\//.test(url)) return { ok: false, error: 'SERVER_UNREACHABLE' }
  return url
}

async function bytesToBase64(res: Response): Promise<string> {
  const bytes = new Uint8Array(await res.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

function normalizeEntry(raw: any) {
  if (!raw) return undefined
  const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : [])
  return {
    lemma: String(raw.lemma ?? ''),
    wordType: String(raw.wordType ?? ''),
    article: raw.article || null,
    plural: raw.plural || null,
    inflection: raw.inflection || null,
    forms: raw.forms || null,
    notes: arr(raw.notes),
    examples: arr(raw.examples).slice(0, 3),
  }
}

interface LookupArgs {
  mode: LookupMode
  text: string
  languages: TargetLanguage[]
}

export async function lookup({ mode, text, languages }: LookupArgs): Promise<LookupResponseMessage> {
  const settings = await getSettings()

  if (settings.provider === 'server') {
    const base = serverUrl(settings)
    if (typeof base !== 'string') return base
    const res = await post(`${base}/api/grh/lookup`, { mode, text, languages, level: settings.level, model: settings.model })
    if (isFail(res)) return res
    const data = await res.json()
    return { ok: true, translations: data.translations ?? {}, entry: normalizeEntry(data.entry) }
  }

  if (!settings.apiKey) return { ok: false, error: 'NO_API_KEY' }
  const res = await post(
    OPENAI_CHAT,
    {
      model: settings.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: buildLookupMessages(text, languages, mode, settings.level),
    },
    { Authorization: `Bearer ${settings.apiKey}` }
  )
  if (isFail(res)) return res
  const data = await res.json()
  let parsed: any
  try {
    parsed = JSON.parse(data?.choices?.[0]?.message?.content ?? '')
  } catch {
    return { ok: false, error: 'BAD_RESPONSE' }
  }
  if (parsed?.error === 'NOT_GERMAN') return { ok: false, error: 'NOT_GERMAN' }
  return {
    ok: true,
    translations: parsed?.translations ?? {},
    entry: mode === 'word' ? normalizeEntry(parsed?.entry) : undefined,
  }
}

export async function chat(msg: ChatRequestMessage): Promise<ChatResponseMessage> {
  const settings = await getSettings()

  if (settings.provider === 'server') {
    const base = serverUrl(settings)
    if (typeof base !== 'string') return base
    const res = await post(`${base}/api/grh/chat`, {
      sourceText: msg.sourceText,
      translations: msg.translations,
      entry: msg.entry,
      messages: msg.messages,
      level: settings.level,
      model: settings.model,
    })
    if (isFail(res)) return res
    const data = await res.json()
    return data?.reply ? { ok: true, reply: data.reply } : { ok: false, error: 'BAD_RESPONSE' }
  }

  if (!settings.apiKey) return { ok: false, error: 'NO_API_KEY' }
  const res = await post(
    OPENAI_CHAT,
    {
      model: settings.model,
      temperature: 0.4,
      messages: buildChatMessages(msg.sourceText, msg.translations, msg.entry, msg.messages, settings.level),
    },
    { Authorization: `Bearer ${settings.apiKey}` }
  )
  if (isFail(res)) return res
  const data = await res.json()
  const reply: string = (data?.choices?.[0]?.message?.content ?? '').trim()
  return reply ? { ok: true, reply } : { ok: false, error: 'BAD_RESPONSE' }
}

export async function speak(text: string): Promise<TtsResponseMessage> {
  const settings = await getSettings()
  const input = text.slice(0, TTS_MAX_CHARS)

  if (settings.provider === 'server') {
    const base = serverUrl(settings)
    if (typeof base !== 'string') return base
    const res = await post(`${base}/api/grh/tts`, { text: input })
    if (isFail(res)) return res
    return { ok: true, audio: await bytesToBase64(res) }
  }

  if (!settings.apiKey) return { ok: false, error: 'NO_API_KEY' }
  const res = await post(
    OPENAI_TTS,
    { model: TTS_MODEL, voice: TTS_VOICE, input, instructions: TTS_INSTRUCTIONS, response_format: 'mp3' },
    { Authorization: `Bearer ${settings.apiKey}` }
  )
  if (isFail(res)) return res
  return { ok: true, audio: await bytesToBase64(res) }
}

/** Settings page: check the proxy is reachable and has a key. */
export async function checkServer(url: string): Promise<{ ok: boolean; configured?: boolean; error?: string }> {
  const base = url.replace(/\/+$/, '')
  if (!/^https?:\/\//.test(base)) return { ok: false, error: 'SERVER_UNREACHABLE' }
  try {
    const res = await fetch(`${base}/api/grh/health`, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return { ok: false, error: 'SERVER_UNREACHABLE' }
    const data = await res.json()
    return { ok: true, configured: !!data.configured }
  } catch {
    return { ok: false, error: 'SERVER_UNREACHABLE' }
  }
}
