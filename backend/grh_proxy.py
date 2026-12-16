"""OpenAI proxy for the German Reading Helper extension. The key lives only in this process."""
import json
import logging
import os
from datetime import UTC, datetime
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, Field

from prompts import TTS_INSTRUCTIONS, build_chat_messages, build_lookup_messages

logger = logging.getLogger(__name__)

OPENAI_BASE = "https://api.openai.com/v1"
TIMEOUT = httpx.Timeout(connect=5.0, read=60.0, write=10.0, pool=5.0)
DAILY_LIMIT = 100
ALLOWED_MODELS = {"gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"}
TTS_MODEL = "gpt-4o-mini-tts"
TTS_VOICE = "marin"
MAX_LANGUAGES = 4

Level = Literal["A1", "A2", "B1", "B2", "C1", "C2"]


class LookupIn(BaseModel):
    mode: Literal["word", "text"]
    text: str = Field(min_length=1, max_length=6000)
    languages: list[str] = Field(min_length=1, max_length=MAX_LANGUAGES)
    level: Level = "B1"
    model: str = "gpt-4o-mini"


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)
    error: bool = False


class ChatIn(BaseModel):
    sourceText: str = Field(min_length=1, max_length=6000)
    translations: dict[str, str] | None = None
    entry: dict | None = None
    messages: list[ChatMessage] = Field(min_length=1, max_length=40)
    level: Level = "B1"
    model: str = "gpt-4o-mini"


class TtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=4096)


def make_router(db: AsyncIOMotorDatabase) -> APIRouter:
    router = APIRouter(prefix="/api/grh")

    def api_key() -> str:
        key = os.environ.get("OPENAI_API_KEY", "")
        if not key:
            raise HTTPException(503, {"code": "SERVER_NOT_CONFIGURED", "message": "Server has no OpenAI key yet"})
        return key

    def client_ip(request: Request) -> str:
        fwd = request.headers.get("x-forwarded-for")
        return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")

    async def enforce_daily_limit(request: Request) -> None:
        day = datetime.now(UTC).strftime("%Y-%m-%d")
        doc = await db.grh_usage.find_one_and_update(
            {"ip": client_ip(request), "day": day},
            {"$inc": {"count": 1}, "$set": {"updated_at": datetime.now(UTC).isoformat()}},
            upsert=True,
            return_document=True,
        )
        if doc["count"] > DAILY_LIMIT:
            raise HTTPException(
                429, {"code": "DAILY_LIMIT", "message": f"Daily limit of {DAILY_LIMIT} requests reached"}
            )

    async def openai_post(path: str, payload: dict) -> httpx.Response:
        key = api_key()
        try:
            async with httpx.AsyncClient(base_url=OPENAI_BASE, timeout=TIMEOUT) as client:
                r = await client.post(path, json=payload, headers={"Authorization": f"Bearer {key}"})
        except httpx.TimeoutException:
            raise HTTPException(504, {"code": "TIMEOUT", "message": "OpenAI timed out"})
        except httpx.RequestError:
            raise HTTPException(502, {"code": "NETWORK", "message": "OpenAI unavailable"})
        if r.status_code == 401:
            logger.error("OpenAI rejected the server key")
            raise HTTPException(401, {"code": "OPENAI_AUTH_ERROR", "message": "Server OpenAI key rejected"})
        if r.status_code == 429:
            raise HTTPException(429, {"code": "RATE_LIMIT", "message": "OpenAI rate limit or quota reached"})
        if r.is_error:
            logger.error("OpenAI error %s: %s", r.status_code, r.text[:300])
            raise HTTPException(502, {"code": "OPENAI_ERROR", "message": "OpenAI request failed"})
        return r

    def pick_model(model: str) -> str:
        return model if model in ALLOWED_MODELS else "gpt-4o-mini"

    @router.get("/health")
    async def health() -> dict:
        return {"ok": True, "configured": bool(os.environ.get("OPENAI_API_KEY")), "dailyLimit": DAILY_LIMIT}

    @router.post("/lookup")
    async def lookup(body: LookupIn, request: Request) -> dict:
        api_key()
        await enforce_daily_limit(request)
        r = await openai_post(
            "/chat/completions",
            {
                "model": pick_model(body.model),
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
                "messages": build_lookup_messages(body.text, body.languages, body.mode, body.level),
            },
        )
        try:
            parsed = json.loads(r.json()["choices"][0]["message"]["content"])
        except (KeyError, IndexError, TypeError, ValueError):
            raise HTTPException(502, {"code": "BAD_RESPONSE", "message": "Model returned invalid JSON"})
        if parsed.get("error") == "NOT_GERMAN":
            raise HTTPException(422, {"code": "NOT_GERMAN", "message": "Source text is not German"})
        return {
            "ok": True,
            "translations": parsed.get("translations") or {},
            "entry": parsed.get("entry") if body.mode == "word" else None,
        }

    @router.post("/chat")
    async def chat(body: ChatIn, request: Request) -> dict:
        api_key()
        await enforce_daily_limit(request)
        history = [m.model_dump() for m in body.messages]
        r = await openai_post(
            "/chat/completions",
            {
                "model": pick_model(body.model),
                "temperature": 0.4,
                "messages": build_chat_messages(body.sourceText, body.translations, body.entry, history, body.level),
            },
        )
        reply = (r.json().get("choices", [{}])[0].get("message", {}).get("content") or "").strip()
        if not reply:
            raise HTTPException(502, {"code": "BAD_RESPONSE", "message": "Empty reply"})
        return {"ok": True, "reply": reply}

    @router.post("/tts")
    async def tts(body: TtsIn, request: Request) -> Response:
        api_key()
        await enforce_daily_limit(request)
        r = await openai_post(
            "/audio/speech",
            {
                "model": TTS_MODEL,
                "voice": TTS_VOICE,
                "input": body.text,
                "instructions": TTS_INSTRUCTIONS,
                "response_format": "mp3",
            },
        )
        return Response(content=r.content, media_type="audio/mpeg")

    return router
