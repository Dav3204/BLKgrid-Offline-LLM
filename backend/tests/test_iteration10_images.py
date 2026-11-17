"""Iteration 10: validate /api/conversations/{id}/stream image attachment contract.

Scope:
- 422 when images list > 2 items
- 422 when an item contains non-base64 characters
- 422 when an item is longer than 4,000,000 chars
- 1 small valid base64 image on blk-lite-gpt -> accepted (SSE starts)
- Stored user message in Mongo contains only text (no base64 anywhere in messages)
"""
import os
import re
import base64
import uuid
from typing import Optional

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

# 1x1 transparent PNG, small valid base64
TINY_PNG_B64 = base64.b64encode(
    base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    )
).decode()


@pytest.fixture(scope="module")
def mongo():
    c = MongoClient(MONGO_URL)
    yield c[DB_NAME]
    c.close()


@pytest.fixture(scope="module")
def guest_session():
    r = requests.post(f"{BASE_URL}/api/auth/dev", json={"name": "TEST_iter10_images"}, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    return data["session_token"], data["user_id"]


@pytest.fixture(scope="module")
def auth_headers(guest_session):
    token, _ = guest_session
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def conversation(auth_headers):
    r = requests.post(
        f"{BASE_URL}/api/conversations",
        json={"title": "TEST_iter10", "model_id": "blk-lite-gpt", "engine": "cloud"},
        headers=auth_headers,
        timeout=15,
    )
    assert r.status_code == 200, r.text
    return r.json()["id"]


@pytest.fixture(scope="module", autouse=True)
def cleanup(mongo, guest_session):
    yield
    _, uid = guest_session
    convs = list(mongo.conversations.find({"user_id": uid}, {"id": 1}))
    for c in convs:
        mongo.messages.delete_many({"conversation_id": c["id"]})
    mongo.conversations.delete_many({"user_id": uid})
    mongo.sessions.delete_many({"user_id": uid})
    mongo.users.delete_one({"user_id": uid})


def _payload(images):
    return {
        "content": "please describe",
        "model_id": "blk-lite-gpt",
        "engine": "cloud",
        "images": images,
    }


class TestImageValidation:
    def test_too_many_images_rejected(self, auth_headers, conversation):
        r = requests.post(
            f"{BASE_URL}/api/conversations/{conversation}/stream",
            json=_payload([TINY_PNG_B64, TINY_PNG_B64, TINY_PNG_B64]),
            headers=auth_headers,
            timeout=20,
        )
        assert r.status_code == 422, f"expected 422 for >2 images, got {r.status_code}: {r.text[:300]}"

    def test_non_base64_characters_rejected(self, auth_headers, conversation):
        bad = TINY_PNG_B64[:-4] + "!!!!"  # inject invalid chars
        r = requests.post(
            f"{BASE_URL}/api/conversations/{conversation}/stream",
            json=_payload([bad]),
            headers=auth_headers,
            timeout=20,
        )
        assert r.status_code == 422, f"expected 422 for non-base64, got {r.status_code}: {r.text[:300]}"

    def test_item_too_long_rejected(self, auth_headers, conversation):
        huge = "A" * 4_000_001
        r = requests.post(
            f"{BASE_URL}/api/conversations/{conversation}/stream",
            json=_payload([huge]),
            headers=auth_headers,
            timeout=30,
        )
        assert r.status_code == 422, f"expected 422 for >4M char, got {r.status_code}: {r.text[:300]}"


class TestImageAccepted:
    def test_one_valid_image_opens_stream_and_persists_text_only(self, auth_headers, conversation, mongo):
        # Use stream=True to confirm SSE starts, then abort quickly to avoid waiting for 'temporarily unavailable'.
        with requests.post(
            f"{BASE_URL}/api/conversations/{conversation}/stream",
            json={**_payload([TINY_PNG_B64]), "content": "TEST_iter10 look at this"},
            headers=auth_headers,
            timeout=30,
            stream=True,
        ) as r:
            assert r.status_code == 200, f"expected 200 streaming, got {r.status_code}: {r.text[:300]}"
            ctype = r.headers.get("content-type", "")
            assert "text/event-stream" in ctype, f"not SSE: {ctype}"
            # Pull the first SSE event ('meta') to confirm SSE really started
            first = b""
            for chunk in r.iter_content(chunk_size=256):
                first += chunk
                if b"\n\n" in first or len(first) > 2048:
                    break
            assert b"event:" in first or b"data:" in first, f"no SSE event seen: {first[:200]!r}"
            r.close()

        # Give backend a moment to persist the user message
        import time
        time.sleep(1.0)

        # Verify no base64 of the image is stored anywhere in messages for this conversation
        msgs = list(mongo.messages.find({"conversation_id": conversation}))
        assert msgs, "no message was persisted for this conversation"
        # Content is encrypted at rest (seal_fields, prefix enc:v1:) so we assert no plaintext base64 appears
        # and no field contains the long base64 blob.
        needle = TINY_PNG_B64[:80]
        for m in msgs:
            for v in m.values():
                if isinstance(v, str):
                    assert needle not in v, f"base64 picture content leaked into stored message: field has len={len(v)}"


class TestImageValidationShapes:
    def test_images_default_empty_accepted(self, auth_headers, conversation):
        with requests.post(
            f"{BASE_URL}/api/conversations/{conversation}/stream",
            json={"content": "TEST_iter10 no images", "model_id": "blk-lite-gpt", "engine": "cloud"},
            headers=auth_headers,
            timeout=20,
            stream=True,
        ) as r:
            # Either accepted (200 SSE) or 409 busy from prior test; both prove schema accepts no images key
            assert r.status_code in (200, 409), f"unexpected: {r.status_code} {r.text[:200]}"
            r.close()
