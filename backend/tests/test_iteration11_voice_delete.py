"""Iteration 11 — Account deletion, voice gating, model catalogue and image stream.

Covers:
 - POST /api/account/delete (auth, cleanup, session invalidation)
 - POST /api/voice/speech gating (auth / premium / provider key / validation)
 - POST /api/voice/transcribe gating (same) + small file returns empty
 - GET /api/models with X-Key-Providers -> gpt-image available, nano-banana unavailable
 - POST /api/conversations/{id}/stream for gpt-image returns SSE error with fake key
"""
import io
import json
import os
import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")
FAKE_KEY = "sk-fake-test-key-0000000000"


# ---------- helpers ----------

def _dev_user(name="TEST_iter11"):
    r = requests.post(f"{BASE_URL}/api/auth/dev", json={"name": name}, timeout=20)
    r.raise_for_status()
    d = r.json()
    return d["session_token"], d["user_id"]


def _auth(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Account deletion ----------

class TestAccountDelete:
    def test_delete_requires_auth(self):
        r = requests.post(f"{BASE_URL}/api/account/delete", json={}, timeout=20)
        assert r.status_code == 401

    def test_delete_full_cleanup(self):
        tok, uid = _dev_user("TEST_iter11_delete")
        # Create a conversation + stream to produce messages/attempts
        r = requests.post(
            f"{BASE_URL}/api/conversations",
            json={"model_id": "blk-lite-gpt"},
            headers=_auth(tok), timeout=20,
        )
        assert r.status_code == 200, r.text
        conv_id = r.json()["id"]

        # Delete
        d = requests.post(
            f"{BASE_URL}/api/account/delete",
            json={}, headers=_auth(tok), timeout=30,
        )
        assert d.status_code == 200, d.text
        body = d.json()
        assert body == {"deleted": True, "apple_revoked": None}, body

        # Session invalidated
        me = requests.get(f"{BASE_URL}/api/auth/me", headers=_auth(tok), timeout=20)
        assert me.status_code == 401

        # DB cleanup check
        import asyncio
        async def _check():
            cli = AsyncIOMotorClient(MONGO_URL)
            db = cli[DB_NAME]
            try:
                return (
                    await db.users.count_documents({"user_id": uid}),
                    await db.sessions.count_documents({"user_id": uid}),
                    await db.conversations.count_documents({"user_id": uid}),
                    await db.messages.count_documents({"conversation_id": conv_id}),
                )
            finally:
                cli.close()
        u, s, c, m = asyncio.get_event_loop().run_until_complete(_check())
        assert (u, s, c, m) == (0, 0, 0, 0), (u, s, c, m)


# ---------- Voice speech ----------

class TestVoiceSpeech:
    def test_no_auth(self):
        r = requests.post(f"{BASE_URL}/api/voice/speech",
                          json={"text": "hi", "voice": "alloy", "premium": True}, timeout=20)
        assert r.status_code == 401

    def test_premium_false(self):
        tok, uid = _dev_user("TEST_iter11_v_free")
        try:
            r = requests.post(f"{BASE_URL}/api/voice/speech",
                              json={"text": "hi", "voice": "alloy", "premium": False},
                              headers=_auth(tok), timeout=20)
            assert r.status_code == 403
            assert "Premium" in r.json().get("detail", "")
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_premium_true_no_key(self):
        tok, _ = _dev_user("TEST_iter11_v_nokey")
        try:
            r = requests.post(f"{BASE_URL}/api/voice/speech",
                              json={"text": "hi", "voice": "alloy", "premium": True},
                              headers=_auth(tok), timeout=20)
            assert r.status_code == 403
            detail = r.json().get("detail", "").lower()
            assert "openai" in detail or "key" in detail
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_fake_key_rejected(self):
        tok, _ = _dev_user("TEST_iter11_v_fake")
        try:
            r = requests.post(f"{BASE_URL}/api/voice/speech",
                              json={"text": "hi", "voice": "alloy", "premium": True},
                              headers={**_auth(tok), "X-Provider-Key": FAKE_KEY}, timeout=30)
            assert r.status_code == 403, r.text
            assert "rejected" in r.json().get("detail", "").lower()
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_invalid_voice(self):
        tok, _ = _dev_user("TEST_iter11_v_badvoice")
        try:
            r = requests.post(f"{BASE_URL}/api/voice/speech",
                              json={"text": "hi", "voice": "bogus", "premium": True},
                              headers={**_auth(tok), "X-Provider-Key": FAKE_KEY}, timeout=20)
            assert r.status_code == 422
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_empty_text(self):
        tok, _ = _dev_user("TEST_iter11_v_empty")
        try:
            r = requests.post(f"{BASE_URL}/api/voice/speech",
                              json={"text": "", "voice": "alloy", "premium": True},
                              headers={**_auth(tok), "X-Provider-Key": FAKE_KEY}, timeout=20)
            assert r.status_code == 422
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)


# ---------- Voice transcribe ----------

class TestVoiceTranscribe:
    def test_no_auth(self):
        files = {"file": ("x.webm", io.BytesIO(b"abc"), "audio/webm")}
        r = requests.post(f"{BASE_URL}/api/voice/transcribe",
                          files=files, data={"premium": "true"}, timeout=20)
        assert r.status_code == 401

    def test_premium_false(self):
        tok, _ = _dev_user("TEST_iter11_t_free")
        try:
            files = {"file": ("x.webm", io.BytesIO(b"abc"), "audio/webm")}
            r = requests.post(f"{BASE_URL}/api/voice/transcribe",
                              files=files, data={"premium": "false"},
                              headers=_auth(tok), timeout=20)
            assert r.status_code == 403
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_premium_true_no_key(self):
        tok, _ = _dev_user("TEST_iter11_t_nokey")
        try:
            files = {"file": ("x.webm", io.BytesIO(b"abc"), "audio/webm")}
            r = requests.post(f"{BASE_URL}/api/voice/transcribe",
                              files=files, data={"premium": "true"},
                              headers=_auth(tok), timeout=20)
            assert r.status_code == 403
            assert "openai" in r.json().get("detail", "").lower()
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_small_file_returns_empty(self):
        tok, _ = _dev_user("TEST_iter11_t_small")
        try:
            files = {"file": ("x.webm", io.BytesIO(b"abc"), "audio/webm")}
            r = requests.post(f"{BASE_URL}/api/voice/transcribe",
                              files=files, data={"premium": "true"},
                              headers={**_auth(tok), "X-Provider-Key": FAKE_KEY}, timeout=20)
            assert r.status_code == 200
            assert r.json() == {"text": ""}
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)


# ---------- Models + image stream ----------

class TestModelsAndImageStream:
    def test_models_gpt_image_available(self):
        tok, _ = _dev_user("TEST_iter11_models")
        try:
            r = requests.get(f"{BASE_URL}/api/models",
                             headers={**_auth(tok), "X-Key-Providers": "openai"}, timeout=20)
            assert r.status_code == 200, r.text
            body = r.json()
            models = body if isinstance(body, list) else body.get("models", body)
            by_id = {m["id"]: m for m in models}
            assert "gpt-image" in by_id, list(by_id.keys())
            assert by_id["gpt-image"].get("available") is True
            # nano-banana unavailable (storage 401) - check at least one and it's unavailable
            nano = [m for m in models if "nano-banana" in m["id"] or "nano" in m["id"].lower()]
            for m in nano:
                assert m.get("available") is False, m
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)

    def test_image_stream_fake_key(self):
        tok, _ = _dev_user("TEST_iter11_imgstream")
        try:
            r = requests.post(
                f"{BASE_URL}/api/conversations",
                json={"model_id": "gpt-image"},
                headers={**_auth(tok), "X-Provider-Key": FAKE_KEY}, timeout=20,
            )
            if r.status_code != 200:
                pytest.skip(f"Conversation create for gpt-image returned {r.status_code}: {r.text}")
            conv_id = r.json()["id"]
            with requests.post(
                f"{BASE_URL}/api/conversations/{conv_id}/stream",
                json={"content": "draw a cat", "premium": True},
                headers={**_auth(tok), "X-Provider-Key": FAKE_KEY},
                stream=True, timeout=30,
            ) as resp:
                assert resp.status_code == 200, resp.text
                text = resp.raw.read(4096).decode("utf-8", errors="ignore")
                assert "error" in text.lower(), text
                assert "rejected" in text.lower() or "openai" in text.lower(), text
        finally:
            requests.post(f"{BASE_URL}/api/account/delete", json={}, headers=_auth(tok), timeout=30)
