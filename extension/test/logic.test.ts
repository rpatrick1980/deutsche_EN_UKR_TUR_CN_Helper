import { detectGerman } from '../src/services/germanDetect'
import { validateText } from '../src/services/textExtraction'
import { buildLookupMessages, buildChatMessages, detectLookupMode } from '../src/services/prompts'
import { DEFAULT_SETTINGS, MAX_TARGET_LANGUAGES } from '../src/shared/constants'
import { LANGUAGES } from '../src/shared/languages'
import { normalizeTargetLanguages } from '../src/services/storage'

const ALL_LANGUAGES = ['English', 'Ukrainian', 'Turkish']

let pass = 0
let fail = 0
function check(name: string, cond: boolean) {
  if (cond) { pass++; console.log('  ok  -', name) }
  else { fail++; console.log('FAIL  -', name) }
}

// German detection
check('German sentence detected', detectGerman('Der Rhein ist einer der längsten Flüsse Europas.').isGerman)
check('German w/o umlaut detected', detectGerman('Das ist ein sehr gutes Buch und ich lese es gern.').isGerman)
check('English rejected', !detectGerman('This is a long English sentence that should not pass the German filter.').isGerman)
check('single umlaut word lenient', detectGerman('Fürsten').isGerman)
check('single english word rejected', !detectGerman('the').isGerman)

// Validation
const long = Array(701).fill('Haus').join(' ')
check('over 700 words rejected', !validateText(long).ok)
check('noisy symbols rejected', !validateText('#### @@@ 12345 !!!!').ok)
check('empty rejected', !validateText('   ').ok)
check('valid german passes', validateText('Viele Städte wurden an seinen Ufern gegründet.').ok)
check('english fails german gate', !validateText('The quick brown fox jumps over the lazy dog today.').ok)

// Languages: 50-language catalogue, max 4 slots, defaults + legacy migration
check('catalogue has 50 languages', LANGUAGES.length === 50)
check('catalogue has no duplicates', new Set(LANGUAGES.map((l) => l.name)).size === 50)
check('German is not a target language', !LANGUAGES.some((l) => l.name === 'German'))
check('max 4 simultaneous languages', MAX_TARGET_LANGUAGES === 4)
check('default slots = English/Ukrainian/Turkish enabled',
  DEFAULT_SETTINGS.targetLanguages.map((s) => `${s.name}:${s.enabled}`).join(',') === 'English:true,Ukrainian:true,Turkish:true')
const migrated = normalizeTargetLanguages({ English: true, Ukrainian: false, Turkish: true, Chinese: true })
check('legacy map migrates (unknown "Chinese" dropped, enabled kept)',
  migrated.map((s) => `${s.name}:${s.enabled}`).join(',') === 'English:true,Ukrainian:false,Turkish:true')
const five = normalizeTargetLanguages(['English', 'French', 'Spanish', 'Italian', 'Polish'].map((name) => ({ name, enabled: true })))
check('more than 4 slots are trimmed to 4', five.length === 4)
check('duplicates removed', normalizeTargetLanguages([{ name: 'English', enabled: true }, { name: 'English', enabled: false }]).length === 1)
check('empty/invalid falls back to defaults', normalizeTargetLanguages(undefined).length === 3)

// Lookup mode detection
check('single word → word mode', detectLookupMode('Hund') === 'word')
check('article + noun → word mode', detectLookupMode('der Hund') === 'word')
check('three words → text mode', detectLookupMode('der große Hund') === 'text')
check('sentence → text mode', detectLookupMode('Der Hund läuft.') === 'text')

// Lookup prompt: word mode asks for dictionary entry in German + 3 examples
const wmsg = JSON.stringify(buildLookupMessages('Hund', ALL_LANGUAGES, 'word'))
check('word prompt requests dictionary entry', /\bentry\b/.test(wmsg) && /\barticle\b/.test(wmsg) && /\bplural\b/.test(wmsg))
check('word prompt asks for weak/strong', /stark/.test(wmsg) && /schwach/.test(wmsg))
check('word prompt asks for exactly 3 German examples', /EXACTLY 3/.test(wmsg) && /German only/.test(wmsg))
check('word prompt explanation in German', /ENTIRELY in GERMAN/.test(wmsg))
check('word prompt lists only chosen languages', /English, Ukrainian, Turkish/.test(wmsg) && !/Spanish/.test(wmsg))
check('Traditional Chinese hint present', /Chinese \(Traditional\)/.test(wmsg))

// Lookup prompt: text mode = translation only
const tmsg = JSON.stringify(buildLookupMessages('Der Hund läuft schnell.', ALL_LANGUAGES, 'text'))
check('text prompt has no dictionary entry', !/\bentry\b/.test(tmsg))
check('text prompt lists the three languages', /English, Ukrainian, Turkish/.test(tmsg))

// Chat prompt: always German, includes context + history
const cmsg = buildChatMessages('Der Hund läuft.', { English: 'The dog runs.' }, undefined, [
  { role: 'user', content: 'Why läuft?' },
  { role: 'assistant', content: 'Fehler', error: true },
  { role: 'user', content: 'Nochmal?' },
])
check('chat system forces German', /IMMER auf Deutsch/.test(cmsg[0].content))
check('chat system includes source text', /Der Hund läuft\./.test(cmsg[0].content))
check('chat system includes translations', /English: The dog runs\./.test(cmsg[0].content))
check('chat drops errored messages', cmsg.length === 3 && cmsg.every((m) => m.content !== 'Fehler'))

// Learner level (default B1)
check('default level is B1', DEFAULT_SETTINGS.level === 'B1')
check('lookup prompt defaults to B1 guidance', /Niveau B1/.test(JSON.stringify(buildLookupMessages('Hund', ALL_LANGUAGES, 'word'))))
check('lookup prompt respects A1', /Niveau A1/.test(JSON.stringify(buildLookupMessages('Hund', ALL_LANGUAGES, 'word', 'A1'))))
check('chat prompt respects B2', /Niveau B2/.test(buildChatMessages('Hallo', undefined, undefined, [], 'B2')[0].content))
check('chat prompt defaults to B1', /Niveau B1/.test(buildChatMessages('Hallo', undefined, undefined, [])[0].content))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)

// Levels C1/C2 + provider defaults
check('C1 and C2 available', /Niveau C1/.test(buildChatMessages('x', undefined, undefined, [], 'C1')[0].content) && /Niveau C2/.test(buildChatMessages('x', undefined, undefined, [], 'C2')[0].content))
check('default provider is server', DEFAULT_SETTINGS.provider === 'server')
