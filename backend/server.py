import asyncio
import json
import logging
import os
import uuid
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal, Optional

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, Header, HTTPException
from fastapi.responses import Response, StreamingResponse
from fastapi.exceptions import RequestValidationError
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.cors import CORSMiddleware

load_dotenv(Path(__file__).parent / ".env")
from model_catalog import model_config, public_models
from object_storage import get_object, init_storage, is_storage_ready
from providers import image_events, sonar_events, sse, text_events
from provider_keys import key_statuses, read_key, register_key_routes

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
APPLE_AUDIENCES = [s.strip() for s in os.getenv("APPLE_AUDIENCES", "").split(",") if s.strip()]
app = FastAPI()
api = APIRouter(prefix="/api")


@app.exception_handler(RequestValidationError)
async def safe_validation_error(request, exc):
    from fastapi.responses import JSONResponse
    # Never echo secret input values (or token bodies) in validation errors.
    return JSONResponse(status_code=422, content={'detail': [{'loc': list(e['loc']), 'msg': e['msg'], 'type': e['type']} for e in exc.errors()]})


class AuthResponse(BaseModel):
    session_token: str
    user_id: str


class User(BaseModel):
    user_id: str
    name: Optional[str] = None
    email: Optional[str] = None
    auth_provider: str = "apple"


class SessionResponse(BaseModel):
    session_token: str
    user: User


class AppleBody(BaseModel):
    identity_token: str = Field(min_length=1, max_length=20000)
    full_name: Optional[str] = Field(default=None, max_length=150)
    email: Optional[str] = None


class GuestBody(BaseModel):
    name: str = Field(default="Guest", max_length=100)


class SessionBody(BaseModel):
    session_id: str = Field(min_length=1, max_length=2000)


class Conversation(BaseModel):
    id: str
    user_id: str
    title: str
    model_id: str
    engine: str
    created_at: datetime
    updated_at: datetime
    last_preview: str = ""


class ConversationList(BaseModel):
    conversations: list[Conversation]


class Message(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    created_at: datetime
    image_id: Optional[str] = None
    citations: list[str] = Field(default_factory=list)


class MessageList(BaseModel):
    conversation: Conversation
    messages: list[Message]


class CreateBody(BaseModel):
    title: str = Field(default="New Chat", max_length=150)
    model_id: str = "gpt-5.4-mini"
    engine: Literal["cloud", "on_device"] = "cloud"


class ModelChoiceBody(BaseModel):
    model_id: str = Field(min_length=1, max_length=150)


class SendBody(BaseModel):
    content: str = Field(min_length=1, max_length=12000)
    model_id: Optional[str] = None
    engine: Optional[Literal["cloud", "on_device"]] = None
    temperature: float = Field(default=0.7, ge=0, le=2)
    system_prompt: Optional[str] = Field(default=None, max_length=4000)
    # Answer the latest user message again instead of adding a new one.
    regenerate: bool = False
    history_limit: int = Field(default=20, ge=4, le=40)

    @field_validator("content")
    @classmethod
    def nonempty(cls, value):
        if not value.strip():
            raise ValueError("Write a message first")
        return value.strip()


def now():
    return datetime.now(timezone.utc)


async def create_session(user_id, token=None):
    token = token or str(uuid.uuid4())
    await db.sessions.update_one({"session_token": token}, {"$set": {"user_id": user_id, "created_at": now(), "expires_at": now() + timedelta(days=7)}}, upsert=True)
    return token


async def get_current_user(authorization):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in to use cloud features")
    token = authorization.split(" ", 1)[1].strip()
    session = await db.sessions.find_one({"session_token": token}, {"_id": 0})
    if not session or session["expires_at"].replace(tzinfo=timezone.utc) <= now():
        raise HTTPException(401, "Session expired. Sign in again.")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(401, "Account not found")
    return user


_jwks = {"keys": None, "expires": 0}


async def verify_apple(token):
    if not APPLE_AUDIENCES:
        raise HTTPException(503, "Apple sign-in is not configured")
    try:
        if now().timestamp() > _jwks["expires"]:
            async with httpx.AsyncClient(timeout=15) as hc:
                res = await hc.get("https://appleid.apple.com/auth/keys")
                res.raise_for_status()
                _jwks.update(keys=res.json()["keys"], expires=now().timestamp() + 3600)
        kid = jwt.get_unverified_header(token).get("kid")
        key = next((key for key in _jwks["keys"] if key["kid"] == kid), None)
        if not key:
            _jwks["expires"] = 0
            raise ValueError("Unknown signing key")
        return jwt.decode(token, jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(key)), algorithms=["RS256"], audience=APPLE_AUDIENCES, issuer="https://appleid.apple.com", options={"require": ["exp", "sub", "iss", "aud"]})
    except Exception as exc:
        raise HTTPException(401, "Apple sign-in could not be verified") from exc


@api.post("/auth/apple", response_model=AuthResponse)
async def auth_apple(body: AppleBody):
    identity = await verify_apple(body.identity_token)
    user = await db.users.find_one({"apple_sub": identity["sub"]}, {"_id": 0})
    if not user:
        user = {"user_id": str(uuid.uuid4()), "apple_sub": identity["sub"], "name": body.full_name, "auth_provider": "apple", "created_at": now()}
        # Never trust the client-supplied email for account linking.
        if identity.get("email"):
            user["email"] = identity["email"].lower()
        # A known email must be linked deliberately, not merged from a client claim.
        if user.get("email") and await db.users.find_one({"email": user["email"]}):
            raise HTTPException(409, "This email already has an account. Continue with Google.")
        await db.users.insert_one(user.copy())
    return AuthResponse(session_token=await create_session(user["user_id"]), user_id=user["user_id"])


@api.post("/auth/dev", response_model=AuthResponse)
async def auth_guest(body: GuestBody):
    user_id = str(uuid.uuid4())
    await db.users.insert_one({"user_id": user_id, "apple_sub": f"guest-{user_id}", "name": body.name, "auth_provider": "guest", "created_at": now()})
    return AuthResponse(session_token=await create_session(user_id), user_id=user_id)


@api.post("/auth/session", response_model=SessionResponse)
async def auth_google(body: SessionBody):
    try:
        async with httpx.AsyncClient(timeout=25) as hc:
            res = await hc.get("https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data", headers={"X-Session-ID": body.session_id})
        if res.status_code != 200:
            raise HTTPException(401, "Google sign-in expired. Please try again.")
        data = res.json()
        email, token = data.get("email"), data.get("session_token")
        if not email or not token:
            raise HTTPException(401, "Google did not return a valid account")
        await db.users.update_one({"email": email.lower()}, {"$setOnInsert": {"user_id": str(uuid.uuid4()), "apple_sub": f"google-{uuid.uuid4()}", "created_at": now()}, "$set": {"name": data.get("name"), "auth_provider": "google"}}, upsert=True)
        user = await db.users.find_one({"email": email.lower()}, {"_id": 0})
        await create_session(user["user_id"], token)
        return SessionResponse(session_token=token, user=User(**user))
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Google sign-in is temporarily unavailable") from exc


@api.get("/auth/me", response_model=User)
async def auth_me(authorization: Optional[str] = Header(None)):
    return User(**await get_current_user(authorization))


@api.post("/auth/logout")
async def auth_logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        await db.sessions.delete_one({"session_token": authorization.split(" ", 1)[1].strip()})
    return {"ok": True}


@api.get("/models")
async def models(authorization: Optional[str] = Header(None)):
    configured = set()
    if authorization:
        user = await get_current_user(authorization)
        configured = {s.provider for s in await key_statuses(db, user['user_id']) if s.configured}
    return {"models": public_models(configured, is_storage_ready())}


@api.get("/conversations", response_model=ConversationList)
async def conversations(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    rows = await db.conversations.find({"user_id": user["user_id"]}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    return ConversationList(conversations=[Conversation(**row) for row in rows])


@api.post("/conversations", response_model=Conversation)
async def create_conversation(body: CreateBody, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if body.engine != "cloud":
        raise HTTPException(400, "Offline conversations must stay on the device; nothing was uploaded.")
    cfg = model_config(body.model_id)
    await read_key(db, user['user_id'], cfg['cloud_provider'])
    conv = Conversation(id=str(uuid.uuid4()), user_id=user["user_id"], title=body.title or "New Chat", model_id=cfg["id"], engine="cloud", created_at=now(), updated_at=now())
    await db.conversations.insert_one(conv.model_dump())
    return conv


async def owned_conversation(conv_id, authorization):
    user = await get_current_user(authorization)
    conv = await db.conversations.find_one({"id": conv_id, "user_id": user["user_id"]}, {"_id": 0})
    if not conv:
        raise HTTPException(404, "Conversation not found")
    return user, conv


@api.get("/conversations/{conv_id}/messages", response_model=MessageList)
async def messages(conv_id: str, authorization: Optional[str] = Header(None)):
    _, conv = await owned_conversation(conv_id, authorization)
    rows = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return MessageList(conversation=Conversation(**conv), messages=[Message(**row) for row in rows])


@api.delete("/conversations/{conv_id}")
async def delete_conversation(conv_id: str, authorization: Optional[str] = Header(None)):
    user, _ = await owned_conversation(conv_id, authorization)
    await db.conversations.delete_one({"id": conv_id, "user_id": user["user_id"]})
    await db.messages.delete_many({"conversation_id": conv_id})
    await db.media.update_many({"conversation_id": conv_id}, {"$set": {"deleted": True}})
    return {"ok": True}


@api.patch("/conversations/{conv_id}/model", response_model=Conversation)
async def choose_conversation_model(conv_id: str, body: ModelChoiceBody, authorization: Optional[str] = Header(None)):
    user, conv = await owned_conversation(conv_id, authorization)
    cfg = model_config(body.model_id)
    await read_key(db, user['user_id'], cfg['cloud_provider'])
    update = {"model_id": cfg["id"], "engine": "cloud", "updated_at": now()}
    result = await db.conversations.update_one({"id": conv_id, "user_id": user["user_id"], "$or": [{"busy_until": {"$exists": False}}, {"busy_until": {"$lt": now()}}]}, {"$set": update})
    if not result.matched_count:
        raise HTTPException(409, "Wait for the current reply before changing models.")
    return Conversation(**{**conv, **update})


@api.get("/media/{image_id}")
async def image(image_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    media = await db.media.find_one({"id": image_id, "owner_id": user["user_id"], "deleted": {"$ne": True}}, {"_id": 0})
    if not media or not await db.conversations.find_one({"id": media["conversation_id"], "user_id": user["user_id"]}, {"_id": 1}):
        raise HTTPException(404, "Image not found")
    try:
        data, mime = await get_object(media["storage_path"])
        return Response(data, media_type=mime, headers={"Cache-Control": "private, max-age=3600"})
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Image is temporarily unavailable") from exc


async def generate(conv_id, user_id, cfg, body, api_key):
    full, image_id, citations = "", None, []
    yield sse("meta", {"engine": "cloud", "model_id": cfg["id"], "name": cfg["name"]})
    try:
        history = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", -1).to_list(body.history_limit)
        history.reverse()
        system = body.system_prompt or "You are a helpful AI assistant. Be clear, thoughtful and factual. You are running in the cloud, not on the user's device."
        if cfg["kind"] == "image":
            events = image_events(cfg, body.content, conv_id, user_id, db, api_key)
        elif cfg["kind"] == "search":
            events = sonar_events(history, system, body.temperature, api_key)
        else:
            events = text_events(cfg, history, system, body.temperature, conv_id, api_key)
        async with asyncio.timeout(270):
            async for event, data in events:
                if event == "delta":
                    full += data["content"]
                elif event == "image":
                    image_id = data["image_id"]
                elif event == "sources":
                    citations = data["citations"]
                yield sse(event, data)
        if not full and not image_id:
            raise ValueError("The model returned no answer. Please try again.")
        if not await db.conversations.find_one({"id": conv_id, "user_id": user_id}, {"_id": 1}):
            return
        msg = Message(id=str(uuid.uuid4()), conversation_id=conv_id, role="assistant", content=full, created_at=now(), image_id=image_id, citations=citations)
        await db.messages.insert_one(msg.model_dump())
        await db.conversations.update_one({"id": conv_id, "user_id": user_id}, {"$set": {"updated_at": now(), "last_preview": full[:120] or "Generated image", "model_id": cfg["id"], "engine": "cloud"}})
        yield sse("done", {"content": full, "image_id": image_id, "citations": citations, "id": msg.id})
    except Exception as exc:
        logger.warning("Generation failed: %s", type(exc).__name__)
        detail = "The provider couldn't finish this request. Check your API key, provider balance and model access in Settings."
        if isinstance(exc, ValueError):
            detail = str(exc)[:250]
        elif isinstance(exc, (TimeoutError, httpx.TimeoutException)):
            detail = "The model took too long. Try a shorter request."
        elif isinstance(exc, httpx.HTTPStatusError):
            detail = f"The provider is unavailable (status {exc.response.status_code}). Please check its connection."
        yield sse("error", {"message": detail})
    finally:
        await db.conversations.update_one({"id": conv_id}, {"$unset": {"busy_until": ""}})


@api.post("/conversations/{conv_id}/stream")
async def stream(conv_id: str, body: SendBody, authorization: Optional[str] = Header(None)):
    user, conv = await owned_conversation(conv_id, authorization)
    if body.engine == "on_device":
        raise HTTPException(400, "Offline messages never go to a cloud service.")
    cfg = model_config(body.model_id or conv["model_id"])
    api_key = await read_key(db, user['user_id'], cfg['cloud_provider'])
    if cfg['kind'] == 'image':
        try:
            await init_storage()
        except Exception as exc:
            raise HTTPException(503, 'Image storage is unavailable. No generation request was sent.') from exc
    lease = await db.conversations.update_one({"id": conv_id, "$or": [{"busy_until": {"$exists": False}}, {"busy_until": {"$lt": now()}}]}, {"$set": {"busy_until": now() + timedelta(minutes=5)}})
    if not lease.modified_count:
        raise HTTPException(409, "This conversation is already generating a reply.")
    try:
        if body.regenerate:
            recent = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", -1).to_list(2)
            if recent and recent[0]["role"] == "assistant":
                await db.messages.delete_one({"id": recent.pop(0)["id"]})
            if not recent or recent[0]["role"] != "user":
                raise HTTPException(400, "There is no message to answer again.")
            # The stored message is the source of truth, not the client's copy.
            body.content = recent[0]["content"]
        else:
            msg = Message(id=str(uuid.uuid4()), conversation_id=conv_id, role="user", content=body.content, created_at=now())
            await db.messages.insert_one(msg.model_dump())
        update = {"updated_at": now(), "last_preview": body.content[:120]}
        if conv["title"] == "New Chat":
            update["title"] = body.content[:48]
        await db.conversations.update_one({"id": conv_id}, {"$set": update})
    except Exception:
        await db.conversations.update_one({"id": conv_id}, {"$unset": {"busy_until": ""}})
        raise
    return StreamingResponse(generate(conv_id, user["user_id"], cfg, body, api_key), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@api.get("/health")
@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


async def startup_tasks():
    for collection, field in [("users", "user_id"), ("sessions", "session_token"), ("conversations", "id"), ("media", "id")]:
        await db[collection].create_index(field, unique=True, name=field)
    await db.users.create_index("email", unique=True, sparse=True, name="email")
    await db.sessions.create_index("expires_at", expireAfterSeconds=0, name="expires_at_ttl")
    await db.messages.create_index([("conversation_id", 1), ("created_at", 1)], name="conv_created")
    await db.provider_keys.create_index([('user_id', 1), ('provider', 1)], unique=True)
    await db.provider_keys.create_index('expires_at', expireAfterSeconds=0)
    await db.key_attempts.create_index([('user_id', 1), ('period', 1)], unique=True)
    await db.key_attempts.create_index('expires_at', expireAfterSeconds=0)
    try:
        await init_storage()
    except Exception as exc:
        logger.warning("Storage initialization deferred: %s", type(exc).__name__)


@app.on_event("startup")
async def startup():
    app.state.startup_task = asyncio.create_task(startup_tasks())


@app.on_event("shutdown")
async def shutdown():
    app.state.startup_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.startup_task
    client.close()


register_key_routes(api, db, get_current_user)
app.include_router(api)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])