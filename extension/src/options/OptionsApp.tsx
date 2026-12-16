import React, { useEffect, useState } from 'react'
import { Settings, ALL_LEVELS, LanguageSlot } from '../shared/types'
import { MAX_TARGET_LANGUAGES } from '../shared/constants'
import { LANGUAGES } from '../shared/languages'
import { getSettings, saveSettings, clearCache } from '../services/storage'
import { checkServer } from '../services/openai'

const MODEL_OPTIONS = [
  { value: 'gpt-4o-mini', label: 'gpt-4o-mini — fast & low cost (default)' },
  { value: 'gpt-4o', label: 'gpt-4o — higher quality' },
  { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
]

export function Options() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saved, setSaved] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [cleared, setCleared] = useState('')
  const [serverStatus, setServerStatus] = useState<{ text: string; ok: boolean } | null>(null)
  const [checking, setChecking] = useState(false)

  const testServer = async (url: string) => {
    setChecking(true)
    const r = await checkServer(url)
    setChecking(false)
    if (!r.ok) setServerStatus({ ok: false, text: 'Server not reachable — check the URL.' })
    else if (!r.configured) setServerStatus({ ok: false, text: 'Server reachable, but it has no OpenAI key yet.' })
    else setServerStatus({ ok: true, text: 'Connected — server is ready.' })
  }

  useEffect(() => {
    getSettings().then(setSettings)
  }, [])

  useEffect(() => {
    if (settings) {
      document.documentElement.dataset.theme = settings.darkMode ? 'dark' : 'light'
    }
  }, [settings?.darkMode])

  if (!settings) return null

  const update = (patch: Partial<Settings>) => {
    setSettings({ ...settings, ...patch })
    setSaved(false)
  }

  const setSlots = (targetLanguages: LanguageSlot[]) => update({ targetLanguages })
  const slots = settings.targetLanguages
  const patchSlot = (i: number, patch: Partial<LanguageSlot>) =>
    setSlots(slots.map((s, idx) => (idx === i ? { ...s, ...patch } : s)))
  const removeSlot = (i: number) => setSlots(slots.filter((_, idx) => idx !== i))
  const addSlot = () => {
    const free = LANGUAGES.find((l) => !slots.some((s) => s.name === l.name))
    if (free && slots.length < MAX_TARGET_LANGUAGES) setSlots([...slots, { name: free.name, enabled: true }])
  }

  const onSave = async () => {
    await saveSettings(settings)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="opt-wrap" data-theme={settings.darkMode ? 'dark' : 'light'} data-testid="options-page">
      <header className="opt-header">
        <div className="opt-brand">
          <span className="opt-dot">ä</span>
          <div>
            <h1>German Reading Helper</h1>
            <p>Settings</p>
          </div>
        </div>
      </header>

      <main className="opt-main">
        <section className="opt-card">
          <h2>Connection</h2>
          <p className="opt-hint">
            By default the extension talks to the German Reading Helper server, which keeps the OpenAI key safe
            (free, up to 100 requests per day). Advanced users can use their own OpenAI key instead.
          </p>
          <div className="opt-radios" data-testid="settings-provider">
            <label className={`opt-radio${settings.provider === 'server' ? ' active' : ''}`} data-testid="settings-provider-server">
              <input
                type="radio"
                name="provider"
                checked={settings.provider === 'server'}
                onChange={() => update({ provider: 'server' })}
              />
              <span>
                <b>German Reading Helper server</b>
                <small>No key needed · 100 requests/day</small>
              </span>
            </label>
            <label className={`opt-radio${settings.provider === 'own' ? ' active' : ''}`} data-testid="settings-provider-own">
              <input
                type="radio"
                name="provider"
                checked={settings.provider === 'own'}
                onChange={() => update({ provider: 'own' })}
              />
              <span>
                <b>My own OpenAI key</b>
                <small>Unlimited · billed to your OpenAI account</small>
              </span>
            </label>
          </div>

          {settings.provider === 'server' && (
            <div className="opt-field" data-testid="settings-server-block">
              <span>Server URL</span>
              <div className="opt-keyrow">
                <input
                  type="url"
                  className="opt-input"
                  placeholder="https://your-app.emergent.host"
                  value={settings.serverUrl}
                  data-testid="settings-server-url"
                  onChange={(e) => {
                    setServerStatus(null)
                    update({ serverUrl: e.target.value.trim() })
                  }}
                />
                <button
                  className="opt-btn ghost"
                  disabled={checking}
                  data-testid="settings-server-test"
                  onClick={() => testServer(settings.serverUrl)}
                >
                  {checking ? 'Checking…' : 'Test connection'}
                </button>
              </div>
              {serverStatus && (
                <span className={`opt-status${serverStatus.ok ? ' ok' : ' bad'}`} data-testid="settings-server-status">
                  {serverStatus.text}
                </span>
              )}
            </div>
          )}

          {settings.provider === 'own' && (
            <div data-testid="settings-ownkey-block">
              <p className="opt-hint">
                Your key is stored locally in Chrome storage and used to call OpenAI directly. Get one at{' '}
                <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">
                  platform.openai.com/api-keys
                </a>
                .
              </p>
              <div className="opt-keyrow">
                <input
                  type={showKey ? 'text' : 'password'}
                  className="opt-input"
                  placeholder="sk-..."
                  value={settings.apiKey}
                  data-testid="settings-apikey-input"
                  onChange={(e) => update({ apiKey: e.target.value.trim() })}
                />
                <button className="opt-btn ghost" onClick={() => setShowKey((s) => !s)} data-testid="settings-toggle-key">
                  {showKey ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}

          <label className="opt-field">
            <span>Model</span>
            <select
              className="opt-input"
              value={settings.model}
              data-testid="settings-model-select"
              onChange={(e) => update({ model: e.target.value })}
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="opt-card">
          <h2>Learner level</h2>
          <p className="opt-hint">
            Dictionary notes, example sentences and chat answers are written in German at this level.
          </p>
          <div className="opt-segment" data-testid="settings-level">
            {ALL_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`opt-seg-btn${settings.level === lvl ? ' active' : ''}`}
                data-testid={`settings-level-${lvl}`}
                onClick={() => update({ level: lvl })}
              >
                {lvl}
              </button>
            ))}
          </div>
        </section>

        <section className="opt-card">
          <h2>Target languages</h2>
          <p className="opt-hint">
            Choose up to {MAX_TARGET_LANGUAGES} languages. Untick a language to pause it without removing it.
          </p>
          <div className="opt-slots" data-testid="settings-language-slots">
            {slots.map((slot, i) => (
              <div key={i} className={`opt-slot${slot.enabled ? '' : ' off'}`} data-testid={`settings-lang-slot-${i}`}>
                <input
                  type="checkbox"
                  className="opt-slot-check"
                  title={slot.enabled ? 'Enabled — untick to pause' : 'Paused — tick to enable'}
                  checked={slot.enabled}
                  data-testid={`settings-lang-enabled-${i}`}
                  onChange={(e) => patchSlot(i, { enabled: e.target.checked })}
                />
                <select
                  className="opt-input opt-slot-select"
                  value={slot.name}
                  data-testid={`settings-lang-select-${i}`}
                  onChange={(e) => patchSlot(i, { name: e.target.value })}
                >
                  {LANGUAGES.map((l) => (
                    <option
                      key={l.name}
                      value={l.name}
                      disabled={l.name !== slot.name && slots.some((s) => s.name === l.name)}
                    >
                      {l.name} — {l.native}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="opt-slot-remove"
                  title="Remove language"
                  data-testid={`settings-lang-remove-${i}`}
                  onClick={() => removeSlot(i)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="opt-btnrow">
            <button
              type="button"
              className="opt-btn ghost"
              disabled={slots.length >= MAX_TARGET_LANGUAGES}
              data-testid="settings-lang-add"
              onClick={addSlot}
            >
              + Add language
            </button>
            <span className="opt-hint" data-testid="settings-lang-count">
              {slots.filter((s) => s.enabled).length} of {slots.length} enabled · {slots.length}/{MAX_TARGET_LANGUAGES} slots
            </span>
          </div>
        </section>

        <section className="opt-card">
          <h2>Appearance & panel</h2>
          <label className="opt-check big" data-testid="settings-darkmode">
            <input
              type="checkbox"
              checked={settings.darkMode}
              onChange={(e) => update({ darkMode: e.target.checked })}
            />
            <span>Dark mode</span>
          </label>
          <label className="opt-check big" data-testid="settings-pushcontent">
            <input
              type="checkbox"
              checked={settings.pushContent}
              onChange={(e) => update({ pushContent: e.target.checked })}
            />
            <span>Push page content aside (instead of overlaying it)</span>
          </label>
          <div className="opt-field">
            <span>Default panel mode</span>
            <div className="opt-segment" data-testid="settings-panelmode">
              {(['expanded', 'compact'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`opt-seg-btn${settings.panelMode === m ? ' active' : ''}`}
                  data-testid={`settings-panelmode-${m}`}
                  onClick={() => update({ panelMode: m })}
                >
                  {m === 'expanded' ? 'Expanded' : 'Compact'}
                </button>
              ))}
            </div>
          </div>
          <label className="opt-field">
            <span>Panel width: {settings.panelWidthPct}% of viewport</span>
            <input
              type="range"
              min={20}
              max={40}
              value={settings.panelWidthPct}
              data-testid="settings-width-range"
              onChange={(e) => update({ panelWidthPct: Number(e.target.value) })}
            />
          </label>
          <label className="opt-field">
            <span>Panel text size: {settings.fontScale}%</span>
            <input
              type="range"
              min={80}
              max={150}
              step={5}
              value={settings.fontScale}
              data-testid="settings-fontsize-range"
              onChange={(e) => update({ fontScale: Number(e.target.value) })}
            />
            <span className="opt-preview" style={{ fontSize: `${(15 * settings.fontScale) / 100}px` }} data-testid="settings-fontsize-preview">
              Viele Städte wurden an seinen Ufern gegründet.
            </span>
          </label>
        </section>

        <section className="opt-card">
          <h2>Cache</h2>
          <p className="opt-hint">Recent results are cached on this device for 7 days to save API calls.</p>
          <div className="opt-btnrow">
            <button
              className="opt-btn ghost"
              data-testid="settings-clear-cache"
              onClick={async () => {
                await clearCache()
                setCleared('Cache cleared.')
                setTimeout(() => setCleared(''), 2000)
              }}
            >
              Clear cache
            </button>
            {cleared && <span className="opt-flash">{cleared}</span>}
          </div>
        </section>

        <div className="opt-save">
          <button className="opt-btn primary" onClick={onSave} data-testid="settings-save-button">
            Save settings
          </button>
          {saved && <span className="opt-flash" data-testid="settings-saved-flash">Saved ✓</span>}
        </div>

        <p className="opt-privacy">
          Privacy: selected German text is sent to the OpenAI API only when you choose
          Translate and Explain, ask a follow-up question, or play the pronunciation. Nothing is read
          automatically and no data is sent to any other server. Settings and cache stay on this device.
        </p>
      </main>
    </div>
  )
}
