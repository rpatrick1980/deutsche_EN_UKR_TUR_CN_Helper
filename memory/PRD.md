# German Reading Helper — Chrome Extension (MV3)

## Original problem statement
Desktop Chrome extension for adult German learners. Right-click selected German text
to Translate (English/Ukrainian/Turkish/Chinese) or Explain Grammar in a fixed
right-side overlay panel. Local history + cache, dark mode, minimal permissions.
React + TypeScript, MV3, direct OpenAI (user's own key) for v1, structured so a
FastAPI proxy can be added later.

## User choices (locked)
- OpenAI called **directly from extension using the user's own API key** (v1).
- Model default: **gpt-4o-mini** (changeable in settings).
- History **auto-expires after 30 days** (also capped at 50 entries).
- **Pin feature** enabled (keep a result while doing another lookup).
- All four target languages enabled by default.

## Tech stack
- React 18 + TypeScript, Vite 5 + @crxjs/vite-plugin (MV3).
- chrome.storage.local for settings/history/cache. No backend, no MongoDB.

## Architecture
- `background/service-worker.ts`: context menus, OpenAI call (cache-first), open options.
- `content/content-main.tsx`: shadow-DOM panel injection + lookup orchestration.
- `content/Panel.tsx` + `panel-styles.ts`: panel UI (loading/error/result/history/pin).
- `options/`: settings page.
- `services/`: openai, prompts, textExtraction, germanDetect, storage.
- OpenAI call isolated in service worker → swap endpoint for a proxy later.

## Implemented (2026-06)
- Phase 1: MV3 manifest, context menus (Translate / Explain Grammar), settings page.
- Phase 2: selection capture + best-effort element fallback; German-only heuristic;
  700-word + noise/quality validation; clear failure guidance.
- Phase 3: translation (multi-language JSON) + compact grammar (<200 words, bullets);
  NOT_GERMAN safety from AI.
- Phase 4: fixed right overlay panel (~25%, 20–40% configurable), overlay/push modes,
  collapse/close, history list, local caching (7-day TTL), dark mode, result pinning.
- Phase 4b: compact vs expanded panel mode (header toggle + default in Settings, persisted).
- Phase 5: minimal permissions + rationale, hosted privacy policy page
  (frontend/public/privacy.html + store-assets/privacy-policy.html), README, and
  Web Store assets — promo tiles (440x280, 1400x560), feature graphic + screenshot
  (1280x800), and listing copy in extension/store-assets/ (regen: build_assets.py).
- Verified: `yarn build` produces valid dist/manifest.json; 10/10 logic unit tests pass;
  panel (expanded + compact) visually verified via /grh-demo; privacy page live.

## Not done / backlog
- P1: FastAPI proxy for Web Store hardening (code is structured for it).
- P2: per-site enable/disable; PDF text handling; optional live screenshots from the
  loaded extension for the listing.
- Note: real end-to-end Chrome behavior (context menu → live page) must be verified by
  loading unpacked in Chrome — cannot be automated in this environment.

## Build
cd extension && yarn install && yarn build  → load `extension/dist` unpacked in Chrome.


## Iteration (2026-06) — bug fixes + resize
- BUG: Chinese now Traditional (Taiwan) — prompts.ts requests 正體/繁體中文 (Taiwan).
- BUG: Collapse now shows a slim right-edge tab with a clear restore button that
  returns the panel to its exact original width (Panel.tsx grh-reopen / grh-collapsed).
- FEATURE: Panel is drag-resizable via a left-edge handle (data-testid panel-resize-handle);
  width clamps 320px..min(760, 80vw) and persists as panelWidthPct. Compact mode hides the handle.
- Verified by testing_agent iteration_1.json: frontend 100%, all 3 items pass; 11/11 logic unit tests pass.
- Downloadable zips refreshed: frontend/public/german-reading-helper-dist.zip (+ -source.zip).

## Iteration (2026-06) — translation panel scroll fix
- BUG: long translations clipped — only top (English) row showed; lower languages unreachable.
- ROOT CAUSE: cards were flex children of the flex-column body and shrank (flex-shrink:1),
  so the body never overflowed and no scrollbar appeared.
- FIX (panel-styles.ts): .grh-body flex:1 1 auto + min-height:0 + overflow-y:auto;
  '.grh-body > * { flex:0 0 auto }'; header + history flex:0 0 auto (pinned);
  .grh-hist-list max-height:30vh scroll; added data-testid="panel-body"; header brand-name nowrap/ellipsis.
- Verified: testing_agent iteration_3.json frontend 100% (12/12) — all 4 languages reachable via body scroll; regressions pass. Zips refreshed.

## Iteration (2026-06) — grammar language + Chinese script
- BUG: "Explain Grammar" output was in English → now written in GERMAN (auf Deutsch, A2–B1),
  with a German one-shot example in the prompt for real-model compliance. (services/prompts.ts)
- CHECK/HARDEN: Chinese translation is Traditional (Taiwan) — prompt now says "Use ONLY
  Traditional Chinese characters, NEVER Simplified".
- Added `yarn test` script; logic tests now 14/14 (incl. German-grammar + Traditional/Simplified assertions).
- Verified: testing_agent iteration_4.json 100% (26/26) — demo grammar renders German, Chinese rows Traditional; regressions pass. Zips refreshed.

## Iteration (2026-06) — always-visible scrollbars
- User report: no scrollbar on translated output / Recent list. Root cause: scrolling worked but Chrome
  (macOS overlay scrollbars) hides the bar until you scroll, so long results looked clipped.
- Fix: panel-styles.ts adds ::-webkit-scrollbar styling (10px, themed track/thumb, 6px on source quote) on
  .grh-body, .grh-hist-list, .grh-source → forces always-visible non-overlay scrollbars; overscroll-behavior: contain.
- Demo variant `?v=paragraph` (very long paragraph + 14 history items). Verified with
  store-assets/check_scrollbars.py (Playwright, scrollbars not hidden): body barW=10, hist barW=10.
- dist rebuilt, /app/german-reading-helper-chrome.zip refreshed (manifest.json at root).

## Iteration (2026-06) — Translate and Explain, dictionary, chat, pronunciation
User decisions: OpenAI voice for TTS; sentences/paragraphs → translation only (no grammar); 3 example
sentences German only; chat answers ALWAYS German; speak button reads the whole selected text.
- Single context-menu action "Translate and Explain" (CONTEXT_MENU.lookup). ActionType removed; LookupMode 'word'|'text'
  via detectLookupMode (≤2 words, no sentence punctuation → word).
- History (Recent) UI + storage removed; Settings history section removed. Cache (7d) kept.
- Chinese removed: TargetLanguage = English | Ukrainian | Turkish.
- Word mode: German dictionary entry {lemma, wordType, article, plural, inflection(stark/schwach), forms, notes[], examples[3]}
  rendered by DictionaryView. Text mode: translations only.
- Follow-up chat per card (ChatBox): CHAT_REQUEST → chat/completions, system prompt forces German; history kept on card.
- Pronunciation: TTS_REQUEST → POST /v1/audio/speech (settings.ttsModel 'tts-1' default | 'tts-1-hd', voice alloy, mp3)
  → base64 → content plays Audio; cached per card; stop toggle. Settings has "Pronunciation voice quality" select.
- Demo variants: ?v=word|text|paragraph|loading|error|dark|compact (mocked chat/speak). Unit tests 26/26.
- testing_agent iteration_5.json: all 9 frontend areas PASS. Real OpenAI calls not executable in pod (need user key).
- dist rebuilt + /app/german-reading-helper-chrome.zip refreshed. CLAUDE.md / README updated.
Known caveat: OpenAI TTS voices are English-optimized → German has a slight English accent (provider limit; ElevenLabs
multilingual would be the upgrade path).
Backlog: Proxy hardening (P0 for Web Store), copy buttons, learner level (A1–B2), key-word play buttons.

## Iteration (2026-06) — code review fixes + Learner Level (B1)
- Code review: use-toast.js effect deps + reducer split into helpers; App.js useCallback; craco nested ternary → helper;
  server.py type hints (ruff clean). Scaffold files only, extension unaffected.
- Learner level setting: Settings.level 'A1'|'A2'|'B1'|'B2', default **B1** (user choice). LEVEL_GUIDE in prompts.ts
  shapes German complexity of dictionary notes/examples and chat answers. Options page segment (settings-level-*).
- Unit tests 31/31; settings demo screenshot verified (B1 default, toggles). dist + chrome.zip rebuilt.

## Fix (2026-06) — false "reload this page" alert
- Cause: content script never answered RUN_ACTION → sendMessage callback saw lastError (port closed) → alert even though delivered.
- Fix: content script sendResponse({received:true}); service worker deliverRunAction() = try → inject manifest content_scripts js → retry; alert removed.

## Iteration (2026-06) — sans-serif font + text size slider
- User choice: native system font (-apple-system/Segoe UI stack), +1px everywhere. Serif removed from panel-styles.ts & options.css.
- Settings.fontScale (80–150%, default 100) slider in Appearance & panel with live preview; Panel prop fontScale → --grh-fs; all panel font-size values are calc(Npx * var(--grh-fs)). Content script listens to chrome.storage.onChanged → re-renders open panel live.
- Demo: ?fs=125. Verified via screenshot (20px at 125%). dist + zip rebuilt.

## Fix (2026-06) — TTS pronouncing German words as English
- Cause: tts-1/tts-1-hd auto-detect language; short single words → English. They ignore `instructions`.
- Fix: TTS now uses gpt-4o-mini-tts, voice marin, with TTS_INSTRUCTIONS forcing Hochdeutsch reading. ttsModel setting + Settings select removed.
- Not executable in pod (needs user key); user to verify. dist + zip rebuilt.

## Iteration (2026-06) — 50 target languages, 4 slots
- shared/languages.ts: 50 languages {name, native} (no German). Settings.targetLanguages: LanguageSlot[] {name, enabled}, max 4 (MAX_TARGET_LANGUAGES).
- Options: slot rows = enable tickbox + dropdown (duplicates disabled) + remove; "+ Add language" capped at 4; count hint.
- storage.normalizeTargetLanguages migrates legacy enabledLanguages map, drops unknown/dupes, trims to 4, falls back to defaults.
- Prompt uses exact language names as JSON keys; Chinese Traditional/Simplified hint. Tests 40/40. Settings demo verified via screenshot.

## Iteration (2026-06) — Secure proxy + C1/C2
User choices: server uses the owner's OWN OpenAI key (OPENAI_API_KEY backend secret — card was SKIPPED, still unset);
open to anyone who installs; 100 requests/day per IP; "own key" mode kept as an option; levels C1 & C2 added.
- Backend: /app/backend/grh_proxy.py (router /api/grh: health, lookup, chat, tts), /app/backend/prompts.py (mirror of
  prompts.ts). httpx async, 60s timeout, error contract {detail:{code}}; Mongo grh_usage per-IP daily counter.
  tests/test_grh_proxy.py (fake upstream) 16/16 pass. Live calls return 503 SERVER_NOT_CONFIGURED until key is added.
- Extension: Settings.provider 'server'|'own' (default server), serverUrl (baked from frontend/.env at build via
  __GRH_SERVER_URL__; override GRH_SERVER_URL), Options → Connection section with Test connection; openai.ts branches
  per provider; host_permissions https://*/*; ERROR_COPY for new codes. @types/node added for vite.config.ts.
- NOTE: for real users the backend must be DEPLOYED and the extension rebuilt with GRH_SERVER_URL=<deployed URL>.
