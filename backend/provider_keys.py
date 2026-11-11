"""Account-scoped cloud credentials. Raw keys never leave write requests/provider calls."""
import base64
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

import httpx
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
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


def cipher():
    secret = os.getenv('JWT_SECRET', '')
    if len(secret) < 32:
        raise HTTPException(503, 'Secure key storage is not configured')
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b'private-intelligence/provider-keys/v1').derive(secret.encode())
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt_key(user_id, provider, key):
    return cipher().encrypt(json.dumps({'user_id': user_id, 'provider': provider, 'key': key}).encode()).decode()


async def read_key(db, user_id, provider):
    row = await db.provider_keys.find_one({'user_id': user_id, 'provider': provider}, {'_id': 0})
    if not row:
        raise HTTPException(403, f'Add your {PROVIDERS[provider]} API key in Settings to enable this cloud model.')
    expiry = row.get('expires_at')
    if expiry and expiry.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc):
        raise HTTPException(403, 'Your saved key has expired. Add it again in Settings.')
    try:
        payload = json.loads(cipher().decrypt(row['encrypted_key'].encode()))
        if payload['user_id'] != user_id or payload['provider'] != provider:
            raise ValueError('Credential scope mismatch')
        return payload['key']
    except (InvalidToken, ValueError, KeyError) as exc:
        raise HTTPException(503, 'Your saved key could not be read. Replace it in Settings.') from exc


async def key_statuses(db, user_id):
    rows = await db.provider_keys.find({'user_id': user_id}, {'_id': 0, 'encrypted_key': 0}).to_list(4)
    now = datetime.now(timezone.utc)
    stored = {row['provider']: row for row in rows if not row.get('expires_at') or row['expires_at'].replace(tzinfo=timezone.utc) > now}
    return [KeyStatus(provider=provider, label=label, configured=provider in stored,
                      verified=stored.get(provider, {}).get('verified', False),
                      last_four=stored.get(provider, {}).get('last_four'),
                      updated_at=stored.get(provider, {}).get('updated_at')) for provider, label in PROVIDERS.items()]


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


def register_key_routes(api, db, get_current_user):
    @api.get('/provider-keys', response_model=KeyList)
    async def list_keys(authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        return KeyList(providers=await key_statuses(db, user['user_id']))

    @api.put('/provider-keys/{provider}', response_model=KeyStatus)
    async def save_key(provider: Provider, body: KeyBody, authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        now = datetime.now(timezone.utc)
        period = int(now.timestamp()) // 60
        attempts = await db.key_attempts.find_one_and_update({'user_id': user['user_id'], 'period': period}, {'$inc': {'count': 1}, '$setOnInsert': {'expires_at': now + timedelta(minutes=2)}}, upsert=True, projection={'_id': 0}, return_document=ReturnDocument.AFTER)
        if attempts['count'] > 8:
            raise HTTPException(429, 'Too many key checks. Try again in a minute.')
        raw = body.api_key.get_secret_value()
        encrypted = encrypt_key(user['user_id'], provider, raw)
        verified = await verify_key(provider, raw)
        record = {'encrypted_key': encrypted, 'last_four': raw[-4:], 'verified': verified, 'updated_at': now}
        if user.get('auth_provider') == 'guest':
            record['expires_at'] = now + timedelta(days=7)
        await db.provider_keys.update_one({'user_id': user['user_id'], 'provider': provider}, {'$set': record}, upsert=True)
        return KeyStatus(provider=provider, label=PROVIDERS[provider], configured=True, verified=verified, last_four=raw[-4:], updated_at=now)

    @api.delete('/provider-keys/{provider}')
    async def remove_key(provider: Provider, authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        await db.provider_keys.delete_one({'user_id': user['user_id'], 'provider': provider})
        return {'ok': True}