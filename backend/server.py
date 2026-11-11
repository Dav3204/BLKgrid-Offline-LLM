import asyncio
import os
import uuid
import json
import logging
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List, Optional, AsyncGenerator

import jwt
import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Request, Header
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel
from pydantic import BaseModel, Field

from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
APPLE_AUDIENCES = [a.strip() for a in os.environ.get("APPLE_AUDIENCES", "").split(",") if a.strip()]
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"

# --- Available chat models (cloud mapping + on-device labels) ---
# cloud_* = actual provider+model used by Emergent universal key when cloud engine active.
# on_device = labels only; real local inference requires a custom native build.
MODELS = [
    {
        "id": "llama-3.2-1b",
        "name": "Llama 3.2",
        "params": "1B",
        "size": "1.3 GB",
        "vendor": "Meta",
        "on_device": True,
        "initials": "LL",
        "tint": "#FF4C65",
        "cloud_provider": "openai",
        "cloud_model": "gpt-5.4-mini",
    },
    {
        "id": "phi-3-mini",
        "name": "Phi-3 Mini",
        "params": "3.8B",
        "size": "2.3 GB",
        "vendor": "Microsoft",
        "on_device": True,
        "initials": "PH",
        "tint": "#32C5FF",
        "cloud_provider": "openai",
        "cloud_model": "gpt-5.4",
    },
    {
        "id": "gemma-2b",
        "name": "Gemma",
        "params": "2B",
        "size": "1.5 GB",
        "vendor": "Google",
        "on_device": True,
        "initials": "GE",
        "tint": "#D783FF",
        "cloud_provider": "gemini",
        "cloud_model": "gemini-3-flash-preview",
    },
    {
        "id": "claude-haiku",
        "name": "Claude Haiku 5.5",
        "params": "Cloud",
        "size": "—",
        "vendor": "Anthropic",
        "on_device": False,
        "initials": "CL",
        "tint": "#FF9343",
        "cloud_provider": "anthropic",
        "cloud_model": "claude-haiku-5-5",
    },
]
MODEL_INDEX = {m["id"]: m for m in MODELS}

INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
        IndexModel([("apple_sub", ASCENDING)], name="apple_sub", unique=True),
        IndexModel([("email", ASCENDING)], name="email", unique=True, sparse=True),
    ],
    "sessions": [
        IndexModel([("session_token", ASCENDING)], name="session_token", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("expires_at", ASCENDING)], name="expires_at_ttl", expireAfterSeconds=0),
    ],
    "conversations": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("user_id", ASCENDING), ("updated_at", DESCENDING)], name="user_updated"),
    ],
    "messages": [
        IndexModel([("conversation_id", ASCENDING), ("created_at", ASCENDING)], name="conv_created"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()


@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class AppleSignInBody(BaseModel):
    identity_token: str
    full_name: Optional[str] = None
    email: Optional[str] = None


class DevSignInBody(BaseModel):
    # Fallback for Android / web / Expo Go simulators without a real Apple ID.
    name: Optional[str] = "Guest"


class AuthResponse(BaseModel):
    session_token: str
    user_id: str


class User(BaseModel):
    user_id: str
    apple_sub: str
    name: Optional[str] = None
    email: Optional[str] = None
    created_at: datetime


class Conversation(BaseModel):
    id: str
    user_id: str
    title: str
    model_id: str
    engine: str  # "cloud" | "on_device"
    created_at: datetime
    updated_at: datetime
    last_preview: str = ""


class Message(BaseModel):
    id: str
    conversation_id: str
    role: str  # user | assistant
    content: str
    created_at: datetime


class CreateConversationBody(BaseModel):
    title: Optional[str] = "New Chat"
    model_id: str = "llama-3.2-1b"
    engine: str = "cloud"


class SendMessageBody(BaseModel):
    content: str
    model_id: Optional[str] = None
    engine: Optional[str] = None
    temperature: Optional[float] = 0.7
    system_prompt: Optional[str] = None


# ---------- Apple identity token verification ----------
_jwks_cache = {"keys": None, "fetched_at": None}


async def get_apple_jwks() -> dict:
    now = datetime.now(timezone.utc)
    if _jwks_cache["keys"] and _jwks_cache["fetched_at"] and (now - _jwks_cache["fetched_at"]).total_seconds() < 3600:
        return _jwks_cache["keys"]
    async with httpx.AsyncClient(timeout=10.0) as hc:
        resp = await hc.get(APPLE_JWKS_URL)
        resp.raise_for_status()
        _jwks_cache["keys"] = resp.json()
        _jwks_cache["fetched_at"] = now
    return _jwks_cache["keys"]


async def verify_apple_identity_token(identity_token: str) -> dict:
    try:
        unverified = jwt.get_unverified_header(identity_token)
        kid = unverified.get("kid")
        jwks = await get_apple_jwks()
        key = next((k for k in jwks["keys"] if k["kid"] == kid), None)
        if not key:
            raise HTTPException(status_code=401, detail="Apple key not found")
        public_key = jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(key))
        payload = jwt.decode(
            identity_token,
            public_key,
            algorithms=["RS256"],
            audience=APPLE_AUDIENCES if len(APPLE_AUDIENCES) > 1 else APPLE_AUDIENCES[0] if APPLE_AUDIENCES else None,
            issuer="https://appleid.apple.com",
        )
        return payload
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid Apple token: {exc}")


async def create_session(user_id: str) -> str:
    session_token = str(uuid.uuid4())
    await db.sessions.insert_one(
        {
            "session_token": session_token,
            "user_id": user_id,
            "created_at": datetime.now(timezone.utc),
            "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        }
    )
    return session_token


async def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(None, 1)[1].strip()
    session = await db.sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    if session["expires_at"].replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------- Auth routes ----------
@api_router.post("/auth/apple", response_model=AuthResponse)
async def auth_apple(body: AppleSignInBody):
    payload = await verify_apple_identity_token(body.identity_token)
    apple_sub = payload["sub"]
    email = payload.get("email") or body.email
    existing = await db.users.find_one({"apple_sub": apple_sub}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
    else:
        user_id = str(uuid.uuid4())
        doc = {
            "user_id": user_id,
            "apple_sub": apple_sub,
            "name": body.full_name,
            "created_at": datetime.now(timezone.utc),
        }
        if email:
            doc["email"] = email
        await db.users.insert_one(doc)
    token = await create_session(user_id)
    return AuthResponse(session_token=token, user_id=user_id)


@api_router.post("/auth/dev", response_model=AuthResponse)
async def auth_dev(body: DevSignInBody):
    # Non-iOS fallback for Expo Go preview / Android / web where Apple Sign-In is unavailable.
    apple_sub = f"dev-{uuid.uuid4()}"
    user_id = str(uuid.uuid4())
    # Omit `email` entirely: sparse unique index treats explicit null as a value.
    await db.users.insert_one(
        {
            "user_id": user_id,
            "apple_sub": apple_sub,
            "name": body.name or "Guest",
            "created_at": datetime.now(timezone.utc),
        }
    )
    token = await create_session(user_id)
    return AuthResponse(session_token=token, user_id=user_id)


@api_router.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(default=None)):
    user = await get_current_user(authorization)
    return user


@api_router.post("/auth/logout")
async def auth_logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(None, 1)[1].strip()
        await db.sessions.delete_one({"session_token": token})
    return {"ok": True}


# ---------- Models route ----------
@api_router.get("/models")
async def list_models():
    return {"models": MODELS}


# ---------- Conversations ----------
@api_router.get("/conversations")
async def list_conversations(authorization: Optional[str] = Header(default=None)):
    user = await get_current_user(authorization)
    rows = await db.conversations.find({"user_id": user["user_id"]}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    return {"conversations": rows}


@api_router.post("/conversations")
async def create_conversation(body: CreateConversationBody, authorization: Optional[str] = Header(default=None)):
    user = await get_current_user(authorization)
    now = datetime.now(timezone.utc)
    conv = {
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "title": body.title or "New Chat",
        "model_id": body.model_id,
        "engine": body.engine,
        "created_at": now,
        "updated_at": now,
        "last_preview": "",
    }
    await db.conversations.insert_one(conv)
    conv.pop("_id", None)
    return conv


@api_router.get("/conversations/{conv_id}/messages")
async def list_messages(conv_id: str, authorization: Optional[str] = Header(default=None)):
    user = await get_current_user(authorization)
    conv = await db.conversations.find_one({"id": conv_id, "user_id": user["user_id"]}, {"_id": 0})
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    msgs = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return {"messages": msgs, "conversation": conv}


@api_router.delete("/conversations/{conv_id}")
async def delete_conversation(conv_id: str, authorization: Optional[str] = Header(default=None)):
    user = await get_current_user(authorization)
    await db.conversations.delete_one({"id": conv_id, "user_id": user["user_id"]})
    await db.messages.delete_many({"conversation_id": conv_id})
    return {"ok": True}


# ---------- Chat streaming ----------
async def stream_llm_response(
    conv_id: str,
    user_id: str,
    user_text: str,
    model_id: str,
    engine: str,
    temperature: float,
    system_prompt: Optional[str],
) -> AsyncGenerator[str, None]:
    model_cfg = MODEL_INDEX.get(model_id) or MODELS[0]
    # On-device engine is a stub in preview: we still serve from cloud so the UX works,
    # but we tag the response so the client can show an "On-device (simulated)" badge.
    provider = model_cfg["cloud_provider"]
    cloud_model = model_cfg["cloud_model"]

    system = system_prompt or (
        f"You are Private Intelligence, a helpful on-device AI assistant. You are running as '{model_cfg['name']}'. "
        "Keep answers concise, Apple-style: friendly, clear, factual."
    )

    history = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", 1).to_list(50)

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=conv_id,
        system_message=system,
    ).with_model(provider, cloud_model)

    # Send prior context as a single rolled-up message so the session stays stateless.
    if history:
        rollup = "\n".join(f"{m['role']}: {m['content']}" for m in history[-20:])
        prompt = f"Prior conversation so far:\n{rollup}\n\nUser: {user_text}"
    else:
        prompt = user_text

    full_response = ""
    yield f"event: meta\ndata: {json.dumps({'engine': engine, 'model_id': model_id})}\n\n"
    try:
        async for event in chat.stream_message(UserMessage(text=prompt)):
            if isinstance(event, TextDelta):
                full_response += event.content
                yield f"event: delta\ndata: {json.dumps({'content': event.content})}\n\n"
            elif isinstance(event, StreamDone):
                break
    except Exception as exc:
        yield f"event: error\ndata: {json.dumps({'message': str(exc)})}\n\n"
        return

    # Persist assistant message
    now = datetime.now(timezone.utc)
    await db.messages.insert_one(
        {
            "id": str(uuid.uuid4()),
            "conversation_id": conv_id,
            "role": "assistant",
            "content": full_response,
            "created_at": now,
        }
    )
    await db.conversations.update_one(
        {"id": conv_id},
        {"$set": {"updated_at": now, "last_preview": full_response[:120], "model_id": model_id, "engine": engine}},
    )
    yield f"event: done\ndata: {json.dumps({'content': full_response})}\n\n"


@api_router.post("/conversations/{conv_id}/stream")
async def stream_chat(conv_id: str, body: SendMessageBody, authorization: Optional[str] = Header(default=None)):
    user = await get_current_user(authorization)
    conv = await db.conversations.find_one({"id": conv_id, "user_id": user["user_id"]}, {"_id": 0})
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    model_id = body.model_id or conv["model_id"]
    engine = body.engine or conv["engine"]

    now = datetime.now(timezone.utc)
    user_msg = {
        "id": str(uuid.uuid4()),
        "conversation_id": conv_id,
        "role": "user",
        "content": body.content,
        "created_at": now,
    }
    await db.messages.insert_one(user_msg)
    # Auto-title on first message
    message_count = await db.messages.count_documents({"conversation_id": conv_id})
    update = {"updated_at": now, "last_preview": body.content[:120]}
    if message_count <= 1 and (conv.get("title") in (None, "", "New Chat")):
        update["title"] = body.content[:40]
    await db.conversations.update_one({"id": conv_id}, {"$set": update})

    generator = stream_llm_response(
        conv_id=conv_id,
        user_id=user["user_id"],
        user_text=body.content,
        model_id=model_id,
        engine=engine,
        temperature=body.temperature or 0.7,
        system_prompt=body.system_prompt,
    )
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def start_index_build():
    app.state.index_task = asyncio.create_task(ensure_indexes())


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
