"""Voice features, run on the user's own OpenAI key. Recordings and speech are passed through and never stored."""
from typing import Literal, Optional

import httpx
from fastapi import File, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from provider_keys import provided_key

OPENAI = "https://api.openai.com/v1"
MAX_AUDIO = 25 * 1024 * 1024
AUDIO_TYPES = {"webm": "audio/webm", "ogg": "audio/ogg", "wav": "audio/wav", "mp3": "audio/mpeg", "m4a": "audio/mp4"}


class SpeechBody(BaseModel):
    text: str = Field(min_length=1, max_length=4096)
    voice: Literal["alloy", "ash", "coral", "sage"] = "alloy"
    # Reported by the app from the store entitlement.
    premium: bool = False


def check(res):
    """Turns an OpenAI failure into a message the user can act on. The key is never echoed."""
    if res.status_code < 400:
        return
    if res.status_code == 401:
        raise HTTPException(403, "OpenAI rejected your API key. Check it in API keys.")
    if res.status_code == 429:
        raise HTTPException(429, "Your OpenAI account is out of credit or over its limit.")
    raise HTTPException(502, f"OpenAI couldn't finish this request (status {res.status_code}).")


def register_media_routes(api, get_current_user):
    async def own_key(authorization, x_provider_key, claimed):
        user = await get_current_user(authorization)
        if not (claimed or user.get("access_code") or user.get("lifetime")):
            raise HTTPException(403, "Voice is part of Premium.")
        return provided_key("openai", x_provider_key)

    async def openai(key, path, **kwargs):
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=15)) as client:
                res = await client.post(OPENAI + path, headers={"Authorization": f"Bearer {key}"}, **kwargs)
        except httpx.HTTPError as exc:
            raise HTTPException(503, "OpenAI could not be reached. Please try again.") from exc
        check(res)
        return res

    @api.post("/voice/transcribe")
    async def transcribe(file: UploadFile = File(...), premium: str = Form("false"), authorization: Optional[str] = Header(None), x_provider_key: Optional[str] = Header(None)):
        key = await own_key(authorization, x_provider_key, premium == "true")
        data = await file.read(MAX_AUDIO + 1)
        if len(data) > MAX_AUDIO:
            raise HTTPException(413, "This recording is too long. Try a shorter one.")
        if len(data) < 200:
            return {"text": ""}
        kind = (file.content_type or "").lower()
        ext = next((e for e in ("webm", "ogg", "wav") if e in kind), "mp3" if "mpeg" in kind or "mp3" in kind else "m4a")
        res = await openai(key, "/audio/transcriptions", files={"file": (f"speech.{ext}", data, AUDIO_TYPES[ext])}, data={"model": "gpt-4o-mini-transcribe", "response_format": "json"})
        return {"text": (res.json().get("text") or "").strip()}

    @api.post("/voice/speech")
    async def speech(body: SpeechBody, authorization: Optional[str] = Header(None), x_provider_key: Optional[str] = Header(None)):
        key = await own_key(authorization, x_provider_key, body.premium)
        res = await openai(key, "/audio/speech", json={"model": "gpt-4o-mini-tts", "voice": body.voice, "input": body.text, "response_format": "mp3"})
        return Response(res.content, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
