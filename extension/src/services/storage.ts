import { CacheEntry, LanguageSlot, Settings } from '../shared/types'
import { DEFAULT_SETTINGS, MAX_TARGET_LANGUAGES, STORAGE_KEYS } from '../shared/constants'
import { LANGUAGE_NAMES } from '../shared/languages'

/** Accepts the new slot list or the legacy {Lang: boolean} map; drops unknown/duplicate languages. */
export function normalizeTargetLanguages(stored: unknown): LanguageSlot[] {
  let slots: LanguageSlot[] = []
  if (Array.isArray(stored)) {
    slots = stored
      .filter((s): s is LanguageSlot => !!s && typeof s.name === 'string')
      .map((s) => ({ name: s.name, enabled: s.enabled !== false }))
  } else if (stored && typeof stored === 'object') {
    slots = Object.entries(stored as Record<string, boolean>).map(([name, enabled]) => ({ name, enabled: !!enabled }))
  }
  const seen = new Set<string>()
  slots = slots.filter((s) => LANGUAGE_NAMES.has(s.name) && !seen.has(s.name) && seen.add(s.name))
  return slots.length ? slots.slice(0, MAX_TARGET_LANGUAGES) : DEFAULT_SETTINGS.targetLanguages
}

export async function getSettings(): Promise<Settings> {
  const raw = await chrome.storage.local.get(STORAGE_KEYS.settings)
  const stored = (raw[STORAGE_KEYS.settings] ?? {}) as Partial<Settings> & { enabledLanguages?: unknown }
  const { enabledLanguages, ...rest } = stored
  return {
    ...DEFAULT_SETTINGS,
    ...rest,
    targetLanguages: normalizeTargetLanguages(stored.targetLanguages ?? enabledLanguages),
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: settings })
}

export async function getCache(): Promise<Record<string, CacheEntry>> {
  const raw = await chrome.storage.local.get(STORAGE_KEYS.cache)
  return (raw[STORAGE_KEYS.cache] as Record<string, CacheEntry> | undefined) ?? {}
}

export async function setCache(key: string, entry: CacheEntry): Promise<void> {
  const cache = await getCache()
  cache[key] = entry
  await chrome.storage.local.set({ [STORAGE_KEYS.cache]: cache })
}

export async function clearCache(): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.cache]: {} })
}
