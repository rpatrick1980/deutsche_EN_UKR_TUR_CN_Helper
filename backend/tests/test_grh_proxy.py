"""Contract tests for the GRH proxy with a fake OpenAI upstream (no real key needed)."""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ["OPENAI_API_KEY"] = "sk-test-fake"

import grh_proxy  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

CALLS: list[dict] = []
UPSTREAM_STATUS = {"code": 200}


class FakeResponse:
    def __init__(self, status, payload=None, content=b""):
        self.status_code = status
        self._payload = payload
        self.content = content
        self.text = json.dumps(payload) if payload else ""
        self.is_error = status >= 400

    def json(self):
        return self._payload


class FakeClient:
    def __init__(self, *a, **k):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def post(self, path, json=None, headers=None):
        CALLS.append({"path": path, "json": json, "auth": headers.get("Authorization")})
        if UPSTREAM_STATUS["code"] != 200:
            return FakeResponse(UPSTREAM_STATUS["code"], {"error": {"message": "x"}})
        if path == "/audio/speech":
            return FakeResponse(200, content=b"ID3fakemp3")
        content = (
            {"translations": {"English": "dog"}, "entry": {"lemma": "der Hund", "examples": ["a", "b", "c"]}}
            if "dictionary entry" in json["messages"][-1]["content"]
            else {"reply": None}
        )
        if json.get("response_format"):
            return FakeResponse(200, {"choices": [{"message": {"content": __import__("json").dumps(content)}}]})
        return FakeResponse(200, {"choices": [{"message": {"content": "Das ist Genitiv."}}]})


grh_proxy.httpx.AsyncClient = FakeClient


class FakeUsage:
    def __init__(self):
        self.counts = {}

    async def find_one_and_update(self, flt, update, upsert, return_document):
        k = (flt["ip"], flt["day"])
        self.counts[k] = self.counts.get(k, 0) + update["$inc"]["count"]
        return {"count": self.counts[k]}


class FakeDb:
    grh_usage = FakeUsage()


app = FastAPI()
app.include_router(grh_proxy.make_router(FakeDb()))
c = TestClient(app)

results = []


def check(name, cond):
    results.append(cond)
    print(("  ok  - " if cond else "FAIL  - ") + name)


h = c.get("/api/grh/health").json()
check("health configured true", h["configured"] is True and h["dailyLimit"] == 100)

r = c.post("/api/grh/lookup", json={"mode": "word", "text": "Hund", "languages": ["English"], "level": "C2"})
check("lookup ok", r.status_code == 200 and r.json()["translations"]["English"] == "dog")
check("lookup returns entry in word mode", r.json()["entry"]["lemma"] == "der Hund")
check("upstream got bearer key", CALLS[-1]["auth"] == "Bearer sk-test-fake")
check("level C2 reached prompt", "Niveau C2" in CALLS[-1]["json"]["messages"][0]["content"])
check("json mode requested", CALLS[-1]["json"]["response_format"] == {"type": "json_object"})

r = c.post("/api/grh/lookup", json={"mode": "text", "text": "Der Hund läuft.", "languages": ["English"], "model": "gpt-9"})
check("text mode has no entry", r.status_code == 200 and r.json()["entry"] is None)
check("unknown model falls back", CALLS[-1]["json"]["model"] == "gpt-4o-mini")

r = c.post("/api/grh/chat", json={"sourceText": "Der Hund", "messages": [{"role": "user", "content": "Warum?"}], "level": "A1"})
check("chat ok", r.status_code == 200 and r.json()["reply"] == "Das ist Genitiv.")
check("chat prompt forces German", "IMMER auf Deutsch" in CALLS[-1]["json"]["messages"][0]["content"])

r = c.post("/api/grh/tts", json={"text": "Hund"})
check("tts returns mp3 bytes", r.status_code == 200 and r.headers["content-type"] == "audio/mpeg" and r.content == b"ID3fakemp3")
check("tts uses gpt-4o-mini-tts + instructions", CALLS[-1]["json"]["model"] == "gpt-4o-mini-tts" and "German" in CALLS[-1]["json"]["instructions"])

UPSTREAM_STATUS["code"] = 401
r = c.post("/api/grh/tts", json={"text": "Hund"})
check("401 mapped to OPENAI_AUTH_ERROR", r.status_code == 401 and r.json()["detail"]["code"] == "OPENAI_AUTH_ERROR")
UPSTREAM_STATUS["code"] = 429
r = c.post("/api/grh/tts", json={"text": "Hund"})
check("429 mapped to RATE_LIMIT", r.status_code == 429 and r.json()["detail"]["code"] == "RATE_LIMIT")
UPSTREAM_STATUS["code"] = 200

# daily limit: already used 6; push to 100 then expect 429 DAILY_LIMIT
used = FakeDb.grh_usage.counts[("testclient", list(FakeDb.grh_usage.counts)[0][1])]
for _ in range(100 - used):
    c.post("/api/grh/tts", json={"text": "Hund"})
r = c.post("/api/grh/tts", json={"text": "Hund"})
check("101st request hits DAILY_LIMIT", r.status_code == 429 and r.json()["detail"]["code"] == "DAILY_LIMIT")

r = c.post("/api/grh/lookup", json={"mode": "word", "text": "", "languages": ["English"]})
check("empty text rejected 422", r.status_code == 422)

print(f"\n{sum(results)} passed, {len(results) - sum(results)} failed")
sys.exit(0 if all(results) else 1)
