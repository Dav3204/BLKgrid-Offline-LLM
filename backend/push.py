"""Emergent managed push relay: device registration and sending."""
import asyncio
import logging
import os

import httpx
from fastapi import Header, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

logger = logging.getLogger(__name__)

PUSH_BASE_URL = "https://integrations.emergentagent.com"
PUSH_KEY = os.environ.get("EMERGENT_PUSH_KEY", "placeholder")

_client = httpx.AsyncClient(base_url=PUSH_BASE_URL, headers={"X-Push-Key": PUSH_KEY}, timeout=10.0)


class RegisterPushBody(BaseModel):
    user_id: str = Field(min_length=1, max_length=200)
    platform: str = Field(pattern="^(android|ios)$")
    device_token: str = Field(min_length=1, max_length=4096)


async def send_push(recipients: list[str], data: dict, idempotency_key: str | None = None, _attempt: int = 0) -> None:
    if not recipients:
        return
    if len(recipients) > 100:
        raise ValueError("max 100 recipients per /trigger call; chunk before sending")
    if "title" not in data or "message" not in data:
        raise ValueError("data must include title and message")
    payload: dict = {"recipients": recipients, "data": data}
    if idempotency_key:
        payload["$idempotency_key"] = idempotency_key
    resp = await _client.post("/api/v1/push/trigger", json=payload)
    if resp.status_code == 401:
        raise HTTPException(500, "EMERGENT_PUSH_KEY missing or invalid")
    code = resp.json().get("code", "") if resp.headers.get("content-type", "").startswith("application/json") else ""
    if code == "idempotency_key_in_progress" and idempotency_key and _attempt < 3:
        await asyncio.sleep(3)
        return await send_push(recipients, data, idempotency_key=idempotency_key, _attempt=_attempt + 1)
    if code in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
        # Billing state on the app owner's account; not retried.
        logger.warning("Push paused: %s (%s): %s", code, resp.status_code, resp.json().get("message", ""))
        return
    if resp.status_code >= 500:
        raise HTTPException(502, "Push provider unavailable")
    resp.raise_for_status()


async def safe_push(user_id: str, data: dict, idempotency_key: str | None = None) -> None:
    """A failed notification must never break the action that triggered it."""
    try:
        await send_push([user_id], data, idempotency_key=idempotency_key)
    except Exception as exc:
        logger.warning("Push failed (non-blocking): %s", type(exc).__name__)


def register_push_routes(api, get_current_user):
    @api.post("/register-push", status_code=201)
    async def register_push(body: RegisterPushBody, authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        # A device can only be registered to the signed-in account.
        if body.user_id != user["user_id"]:
            raise HTTPException(403, "You can only register your own device.")
        resp = await _client.post("/api/v1/push/users/register", json=body.model_dump())
        if resp.status_code == 401:
            raise HTTPException(500, "EMERGENT_PUSH_KEY missing or invalid")
        if resp.status_code >= 500:
            raise HTTPException(502, "Push provider unavailable")
        resp.raise_for_status()
        return {"status": "registered"}
