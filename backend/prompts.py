"""Prompt builders for the proxy — mirrors extension/src/services/prompts.ts (keep in sync)."""

LEVEL_GUIDE = {
    "A1": "Niveau A1 (Anfänger): sehr einfache, kurze Sätze; nur Grundwortschatz; Fachbegriffe immer kurz erklären.",
    "A2": "Niveau A2 (Grundstufe): einfache Sätze; häufiger Alltagswortschatz; grammatische Begriffe kurz erklären.",
    "B1": "Niveau B1 (Mittelstufe): klare, alltagsnahe Sprache; gängige grammatische Fachbegriffe dürfen verwendet werden.",
    "B2": "Niveau B2 (gehobene Mittelstufe): natürliche, differenzierte Sprache; Fachbegriffe und Nuancen sind willkommen.",
    "C1": "Niveau C1 (fortgeschritten): anspruchsvolle, idiomatische Sprache; Register, Stil und feine Bedeutungsunterschiede erläutern.",
    "C2": "Niveau C2 (annähernd muttersprachlich): präzise Fachsprache; Etymologie, Konnotationen und seltene Verwendungen sind willkommen.",
}

TTS_INSTRUCTIONS = (
    "You are a native German speaker. The input text is ALWAYS German — even a single short word that might look "
    "English. Read it aloud in clear standard German (Hochdeutsch) with correct German pronunciation of every letter, "
    "umlaut and ending. Do not translate, do not add or omit anything, read exactly what is written at a calm, "
    "natural learner-friendly pace."
)


def level_guide(level: str) -> str:
    return LEVEL_GUIDE.get(level, LEVEL_GUIDE["B1"])


def build_lookup_messages(text: str, languages: list[str], mode: str, level: str) -> list[dict]:
    lang_list = ", ".join(languages)
    system = [
        "You are a precise assistant for adult learners of German. The SOURCE text is always German.",
        "Return ONLY a JSON object. Do not add commentary.",
        'If the source is clearly NOT German, return {"error":"NOT_GERMAN"}.',
        f"Translate the source faithfully and compactly into EACH of these target languages: {lang_list}.",
        'Put them under "translations": {"<Language>": "<translation>", ...} using EXACTLY the language names given as keys. Keep each translation concise and natural.',
        'If a target is "Chinese (Traditional)" use Traditional characters (Taiwan usage); "Chinese (Simplified)" uses Simplified characters.',
    ]
    if mode == "word":
        system += [
            'The source is a single word (or a word with its article). ALSO add "entry": a dictionary-style entry written ENTIRELY in GERMAN (auf Deutsch, never English), like a learner dictionary.',
            f'Adapt the German of "notes" and "examples" to the learner\'s level — {level_guide(level)}',
            "Keys:",
            '"lemma": the Grundform — for nouns WITH the article (e.g. "der Hund"), for verbs the Infinitiv, otherwise the base form.',
            '"wordType": Wortart, e.g. "Nomen", "Verb", "Adjektiv", "Adverb", "Präposition", "Pronomen", "Konjunktion".',
            '"article": "der", "die" or "das" for nouns, otherwise null.',
            '"plural": for nouns the Plural with article (e.g. "die Hunde"), otherwise null.',
            '"inflection": "stark", "schwach", "gemischt" or "unregelmäßig" — for nouns the Deklinationsklasse, for verbs the Konjugationsklasse (schwach = regelmäßig, stark = unregelmäßig mit Vokalwechsel); null if not applicable.',
            '"forms": key forms as ONE short string — nouns: Genitiv Singular (e.g. "des Hundes"); verbs: "3. Person Präsens · Präteritum · Partizip II" (e.g. "läuft · lief · ist gelaufen"); adjectives: Komparativ und Superlativ; otherwise null.',
            '"notes": array of 2–4 short German bullet strings: Bedeutung, typische Verwendung/Präposition, and if the selected form is inflected, which form it is (e.g. "„Hunde" = Nominativ/Akkusativ Plural").',
            '"examples": array of EXACTLY 3 natural, simple German example sentences that use the word. German only, NO translations.',
        ]
    user = (
        f'Translate this German word into {lang_list} and give the dictionary entry:\n"""\n{text}\n"""'
        if mode == "word"
        else f'Translate this German text into: {lang_list}\n\nGERMAN TEXT:\n"""\n{text}\n"""'
    )
    return [{"role": "system", "content": " ".join(system)}, {"role": "user", "content": user}]


def build_chat_messages(
    source_text: str, translations: dict | None, entry: dict | None, history: list[dict], level: str
) -> list[dict]:
    context = [
        "Du bist ein geduldiger Deutsch-Tutor für erwachsene Lernende.",
        "Antworte IMMER auf Deutsch, egal in welcher Sprache die Frage gestellt wird. Antworte niemals auf Englisch "
        f"oder in einer anderen Sprache. Sprachniveau des Lernenden: {level_guide(level)}",
        'Antworte kompakt (höchstens 150 Wörter). Nutze bei Bedarf kurze Aufzählungen mit "-" am Zeilenanfang.',
        f'Kontext — der Lernende hat diesen deutschen Text ausgewählt:\n"""\n{source_text}\n"""',
    ]
    if translations:
        context.append("Bereits gezeigte Übersetzungen: " + " | ".join(f"{k}: {v}" for k, v in translations.items()))
    if entry:
        context.append(f"Bereits gezeigter Wörterbucheintrag: {entry}")
    return [{"role": "system", "content": "\n".join(context)}] + [
        {"role": m["role"], "content": m["content"]} for m in history if not m.get("error")
    ]
