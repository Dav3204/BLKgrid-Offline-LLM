"""User-supplied provider keys. They live encrypted on the user's device and are only passed through."""
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

import httpx
from fastapi import Header, HTTPException
from pydantic import BaseModel, Field, SecretStr, field_validator
from pymongo import ReturnDocument

Provider = Literal['openai', 'anthropic', 'gemini', 'perplexity']
PROVIDERS = {'openai': 'OpenAI', 'anthropic': 'Anthropic', 'gemini': 'Google Gemini', 'perplexity': 'Perplexity'}


class KeyBody(BaseModel):
    api_key: SecretStr = Field(min_length=16, max_length=4096)

    @field_validator('api_key')
    @classmethod
    def clean_key(cls, value):
        key = value.get_secret_value().strip()
        if len(key) < 16 or any(c.isspace() for c in key) or not key.isascii():
            raise ValueError('Enter a valid provider API key without spaces')
        return SecretStr(key)


class KeyStatus(BaseModel):
    provider: Provider
    label: str
    configured: bool
    verified: bool = False
    last_four: Optional[str] = None
    updated_at: Optional[datetime] = None


class KeyList(BaseModel):
    providers: list[KeyStatus]


async def verify_key(provider, key):
    # Perplexity has no documented free key-check endpoint. Mark saved, not verified.
    if provider == 'perplexity':
        return False
    endpoints = {
        'openai': ('https://api.openai.com/v1/models', {'Authorization': f'Bearer {key}'}),
        'anthropic': ('https://api.anthropic.com/v1/models', {'x-api-key': key, 'anthropic-version': '2023-06-01'}),
        'gemini': ('https://generativelanguage.googleapis.com/v1beta/models', {'x-goog-api-key': key}),
    }
    url, headers = endpoints[provider]
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(url, headers=headers)
    except httpx.HTTPError as exc:
        raise HTTPException(503, 'Could not reach the provider to check your key. Nothing was changed; try again.') from exc
    if response.status_code in (400, 401, 403):
        raise HTTPException(400, 'The provider rejected this key. Check that it is active and has model-list access.')
    if response.status_code != 200:
        raise HTTPException(503, 'The provider could not check your key right now. Nothing was changed; try again.')
    return True


def provided_key(provider, header_value):
    """The user's key travels with each request from their device; it is never stored here."""
    key = (header_value or '').strip()
    if len(key) < 16 or not key.isascii() or any(c.isspace() for c in key):
        raise HTTPException(403, f'Add your own {PROVIDERS[provider]} API key in API keys to use this cloud model.')
    return key


def register_key_routes(api, db, get_current_user):
    @api.post('/provider-keys/{provider}/check')
    async def check_key(provider: Provider, body: KeyBody, authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        now = datetime.now(timezone.utc)
        period = int(now.timestamp()) // 60
        attempts = await db.key_attempts.find_one_and_update({'user_id': user['user_id'], 'period': period}, {'$inc': {'count': 1}, '$setOnInsert': {'expires_at': now + timedelta(minutes=2)}}, upsert=True, projection={'_id': 0}, return_document=ReturnDocument.AFTER)
        if attempts['count'] > 8:
            raise HTTPException(429, 'Too many key checks. Try again in a minute.')
        return {'verified': await verify_key(provider, body.api_key.get_secret_value())}
