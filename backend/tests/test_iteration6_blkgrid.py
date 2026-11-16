"""
Iteration 6 backend verification for BLKgrid.

Covers: guest auth, plan/redeem (wrong code, 320FREE, rate-limit, lowercase),
models list with/without X-Key-Providers, stream refusals (BYOK free->403,
BYOK premium no-key->403, free at limit->402 and no orphan user message),
import/conversations validation + list/read, export decrypts and omits keys,
Mongo stores enc:v1: prefix while API returns plaintext, PATCH model for
builtin, provider-keys/{provider}/check rejects fake key (nothing stored),
old GET/PUT/DELETE /api/provider-keys routes removed, register-push mismatch
403, conversations/{id}/away.
"""

# --- imports and config
import os
import time
import uuid
import pytest
import requests
from pymongo import MongoClient

from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parents[1] / ".env")
# frontend env has the public preview URL
_f_env = Path(__file__).resolve().parents[2] / "frontend" / ".env"
if _f_env.exists():
    load_dotenv(_f_env)
BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]

_mongo = MongoClient(MONGO_URL)
_db = _mongo[DB_NAME]

_created_user_ids: list[str] = []
_created_conv_ids: list[str] = []


# --- helpers
def _guest(name: str = "TEST_iter6") -> dict:
    r = requests.post(f"{BASE_URL}/api/auth/dev", json={"name": name}, timeout=20)
    assert r.status_code == 200, r.text
    data = r.json()
    _created_user_ids.append(data["user_id"])
    return data  # {session_token, user_id}


def _auth(tok: str) -> dict:
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def guest():
    return _guest("TEST_iter6_primary")


@pytest.fixture(scope="module")
def guest2():
    return _guest("TEST_iter6_secondary")


# --- teardown: delete only the records we created
def teardown_module(_mod):
    for uid in _created_user_ids:
        _db.users.delete_one({"user_id": uid})
        _db.sessions.delete_many({"user_id": uid})
        _db.usage.delete_many({"user_id": uid})
        _db.code_attempts.delete_many({"user_id": uid})
        _db.key_attempts.delete_many({"user_id": uid})
        convs = list(_db.conversations.find({"user_id": uid}, {"id": 1}))
        for c in convs:
            _db.messages.delete_many({"conversation_id": c["id"]})
        _db.conversations.delete_many({"user_id": uid})
    for cid in _created_conv_ids:
        _db.conversations.delete_many({"id": cid})
        _db.messages.delete_many({"conversation_id": cid})


# --- guest auth
class TestAuth:
    def test_guest_auth(self, guest):
        assert len(guest["session_token"]) > 10
        assert len(guest["user_id"]) > 10

    def test_me(self, guest):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=_auth(guest["session_token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["user_id"] == guest["user_id"]


# --- plan + redeem
class TestPlan:
    def test_plan_default(self, guest):
        r = requests.get(f"{BASE_URL}/api/plan", headers=_auth(guest["session_token"]), timeout=15)
        assert r.status_code == 200
        body = r.json()
        assert body["access_code"] is False
        assert body["free_limit"] == 20
        assert body["remaining"] <= 20
        assert "resets_at" in body

    def test_redeem_wrong_code(self, guest):
        r = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": "WRONGCODE"}, headers=_auth(guest["session_token"]), timeout=15)
        assert r.status_code == 400
        assert "valid" in r.json()["detail"].lower()

    def test_redeem_lowercase_320free(self, guest):
        r = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": "320free"}, headers=_auth(guest["session_token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["access_code"] is True
        # plan now shows access_code True
        p = requests.get(f"{BASE_URL}/api/plan", headers=_auth(guest["session_token"]), timeout=15).json()
        assert p["access_code"] is True

    def test_redeem_rate_limit(self):
        """6th attempt within an hour must return 429. Uses its own guest."""
        g = _guest("TEST_iter6_ratelimit")
        headers = _auth(g["session_token"])
        codes = []
        for _ in range(6):
            r = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": "BAD1BAD1"}, headers=headers, timeout=15)
            codes.append(r.status_code)
        # first 5 are 400, 6th is 429
        assert codes[:5] == [400, 400, 400, 400, 400], codes
        assert codes[5] == 429, codes


# --- models
class TestModels:
    def test_models_unauth_builtin_only(self):
        r = requests.get(f"{BASE_URL}/api/models", timeout=15)
        assert r.status_code == 200
        models = r.json()["models"]
        assert isinstance(models, list) and models
        builtins = [m for m in models if m.get("builtin")]
        assert builtins, "builtin models must always be present"
        byok = [m for m in models if not m.get("builtin")]
        for m in byok:
            assert m.get("available") is False, f"byok model should be gated when no providers: {m}"

    def test_models_with_providers_header(self, guest):
        r = requests.get(
            f"{BASE_URL}/api/models",
            headers={**_auth(guest["session_token"]), "X-Key-Providers": "openai"},
            timeout=15,
        )
        assert r.status_code == 200
        models = r.json()["models"]
        openai_byok = [m for m in models if m.get("key_provider") == "openai" and not m.get("builtin")]
        assert openai_byok, "expected at least one openai byok model"
        # with openai provider configured, those must be available=True
        assert any(m.get("available") is True for m in openai_byok), f"openai byok not enabled: {openai_byok}"
        # without the header, byok openai models must be unavailable
        r2 = requests.get(
            f"{BASE_URL}/api/models",
            headers=_auth(guest["session_token"]),
            timeout=15,
        )
        m2 = r2.json()["models"]
        openai_byok2 = [m for m in m2 if m.get("key_provider") == "openai" and not m.get("builtin")]
        assert all(m.get("available") is False for m in openai_byok2), "openai byok should lock without header"


# --- conversation + stream refusals
class TestStreamRefusals:
    def _make_conv(self, token, model_id="blk-lite-gpt"):
        r = requests.post(
            f"{BASE_URL}/api/conversations",
            headers=_auth(token),
            json={"title": "TEST_iter6_conv", "model_id": model_id, "engine": "cloud"},
            timeout=15,
        )
        assert r.status_code == 200, r.text
        cid = r.json()["id"]
        _created_conv_ids.append(cid)
        return cid

    def test_byok_as_free_user_403(self, guest2):
        """Non-builtin model, free user -> 403 premium message, no orphan user msg."""
        # Pick a non-builtin model
        models = requests.get(f"{BASE_URL}/api/models", timeout=15).json()["models"]
        byok = next((m for m in models if not m.get("builtin")), None)
        assert byok is not None
        cid = self._make_conv(guest2["session_token"], model_id=byok["id"])
        before = _db.messages.count_documents({"conversation_id": cid})
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            headers=_auth(guest2["session_token"]),
            json={"content": "hi", "model_id": byok["id"]},
            timeout=20,
        )
        assert r.status_code == 403
        assert "premium" in r.json()["detail"].lower() or "part of premium" in r.json()["detail"].lower()
        after = _db.messages.count_documents({"conversation_id": cid})
        assert after == before, "no orphan user message should be stored on refusal"

    def test_byok_as_premium_without_key_403(self, guest):
        """guest has access_code from plan redeem test. BYOK model, no X-Provider-Key -> 403 add-key."""
        models = requests.get(f"{BASE_URL}/api/models", timeout=15).json()["models"]
        byok = next((m for m in models if not m.get("builtin")), None)
        assert byok is not None
        cid = self._make_conv(guest["session_token"], model_id=byok["id"])
        before = _db.messages.count_documents({"conversation_id": cid})
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            headers=_auth(guest["session_token"]),
            json={"content": "hi", "model_id": byok["id"]},
            timeout=20,
        )
        assert r.status_code == 403
        d = r.json()["detail"].lower()
        assert "add your own" in d or "api key" in d
        after = _db.messages.count_documents({"conversation_id": cid})
        assert after == before, "no orphan user message on byok refusal"

    def test_free_user_at_limit_402(self):
        """Seed usage=20 for a free guest -> 402 on builtin, no orphan user msg."""
        g = _guest("TEST_iter6_at_limit")
        day = time.strftime("%Y-%m-%d", time.gmtime())
        _db.usage.update_one(
            {"user_id": g["user_id"], "day": day},
            {"$set": {"count": 20}},
            upsert=True,
        )
        cid = self._make_conv(g["session_token"], model_id="blk-lite-gpt")
        before = _db.messages.count_documents({"conversation_id": cid})
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            headers=_auth(g["session_token"]),
            json={"content": "hi"},
            timeout=20,
        )
        assert r.status_code == 402, r.text
        after = _db.messages.count_documents({"conversation_id": cid})
        assert after == before


# --- patch model
class TestPatchModel:
    def test_patch_builtin(self, guest):
        r = requests.post(
            f"{BASE_URL}/api/conversations",
            headers=_auth(guest["session_token"]),
            json={"title": "TEST_iter6_patch", "model_id": "blk-lite-gpt", "engine": "cloud"},
            timeout=15,
        )
        cid = r.json()["id"]
        _created_conv_ids.append(cid)
        r2 = requests.patch(
            f"{BASE_URL}/api/conversations/{cid}/model",
            headers=_auth(guest["session_token"]),
            json={"model_id": "blk-lite-gemini"},
            timeout=15,
        )
        assert r2.status_code == 200
        assert r2.json()["model_id"] == "blk-lite-gemini"


# --- encryption at rest + export
class TestEncryptionAndExport:
    def test_1_import_then_mongo_encrypted_api_plain(self, guest):
        payload = {
            "source": "chatgpt",
            "conversations": [
                {
                    "title": "TEST_iter6_import_title",
                    "messages": [
                        {"role": "user", "content": "TEST_iter6 plaintext user content"},
                        {"role": "assistant", "content": "TEST_iter6 plaintext assistant content"},
                    ],
                }
            ],
        }
        r = requests.post(
            f"{BASE_URL}/api/import/conversations",
            json=payload,
            headers=_auth(guest["session_token"]),
            timeout=20,
        )
        assert r.status_code == 200, r.text
        assert r.json()["imported"] == 1

        # List and read
        lst = requests.get(f"{BASE_URL}/api/conversations", headers=_auth(guest["session_token"]), timeout=15).json()
        conv = next((c for c in lst["conversations"] if c["title"] == "TEST_iter6_import_title"), None)
        assert conv is not None, "imported conv not visible"
        _created_conv_ids.append(conv["id"])

        msgs = requests.get(f"{BASE_URL}/api/conversations/{conv['id']}/messages", headers=_auth(guest["session_token"]), timeout=15).json()
        texts = [m["content"] for m in msgs["messages"]]
        assert "TEST_iter6 plaintext user content" in texts
        assert "TEST_iter6 plaintext assistant content" in texts

        # Mongo raw rows must have enc:v1: prefix
        raw_conv = _db.conversations.find_one({"id": conv["id"]})
        assert raw_conv["title"].startswith("enc:v1:"), raw_conv["title"][:20]
        assert raw_conv["last_preview"].startswith("enc:v1:")
        raw_msgs = list(_db.messages.find({"conversation_id": conv["id"]}))
        for m in raw_msgs:
            assert m["content"].startswith("enc:v1:"), m["content"][:20]

    def test_2_export_decrypted_no_keys(self, guest):
        r = requests.get(f"{BASE_URL}/api/export", headers=_auth(guest["session_token"]), timeout=25)
        assert r.status_code == 200
        body = r.json()
        assert "conversations" in body and "account" in body
        serialized = requests.get(f"{BASE_URL}/api/export", headers=_auth(guest["session_token"]), timeout=25).text.lower()
        assert "api_key" not in serialized
        assert "x-provider-key" not in serialized
        assert "provider_keys" not in serialized
        found = False
        for c in body["conversations"]:
            for m in c.get("messages", []):
                if "TEST_iter6 plaintext" in m["content"]:
                    found = True
                assert not m["content"].startswith("enc:v1:")
        assert found, "expected imported plaintext in export"


# --- import validation (uses the primary guest)
class TestImportValidation:
    def test_invalid_source_rejected(self, guest):
        r = requests.post(
            f"{BASE_URL}/api/import/conversations",
            json={"source": "unknown_source", "conversations": [{"title": "x", "messages": [{"role": "user", "content": "hi"}]}]},
            headers=_auth(guest["session_token"]),
            timeout=15,
        )
        assert r.status_code == 422

    def test_empty_conversations_rejected(self, guest):
        r = requests.post(
            f"{BASE_URL}/api/import/conversations",
            json={"source": "chatgpt", "conversations": []},
            headers=_auth(guest["session_token"]),
            timeout=15,
        )
        assert r.status_code == 422


# --- (export merged into TestEncryptionAndExport above)


# --- provider key check
class TestProviderKeyCheck:
    def test_fake_key_rejected_nothing_stored(self, guest):
        before = _db.provider_keys.count_documents({}) if "provider_keys" in _db.list_collection_names() else 0
        fake = "sk-" + "a" * 48  # 51 chars, fake but shaped like openai
        r = requests.post(
            f"{BASE_URL}/api/provider-keys/openai/check",
            json={"api_key": fake},
            headers=_auth(guest["session_token"]),
            timeout=30,
        )
        # Provider list endpoint will reject -> 400
        assert r.status_code == 400, r.text
        after = _db.provider_keys.count_documents({}) if "provider_keys" in _db.list_collection_names() else 0
        assert after == before, "no provider_keys doc should be created by /check"

    def test_old_routes_removed(self, guest):
        for method, path in [
            ("GET", "/api/provider-keys"),
            ("PUT", "/api/provider-keys/openai"),
            ("DELETE", "/api/provider-keys/openai"),
        ]:
            r = requests.request(method, f"{BASE_URL}{path}", headers=_auth(guest["session_token"]), json={"api_key": "x" * 20}, timeout=10)
            assert r.status_code in (404, 405), f"{method} {path} returned {r.status_code}"


# --- push
class TestPush:
    def test_register_push_user_mismatch_403(self, guest):
        r = requests.post(
            f"{BASE_URL}/api/register-push",
            json={"user_id": "not-" + guest["user_id"], "platform": "ios", "device_token": "x" * 32},
            headers=_auth(guest["session_token"]),
            timeout=15,
        )
        assert r.status_code == 403


# --- away toggle
class TestAway:
    def test_away_toggle(self, guest):
        r = requests.post(
            f"{BASE_URL}/api/conversations",
            headers=_auth(guest["session_token"]),
            json={"title": "TEST_iter6_away", "model_id": "blk-lite-gpt", "engine": "cloud"},
            timeout=15,
        )
        cid = r.json()["id"]
        _created_conv_ids.append(cid)
        r2 = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/away",
            json={"away": True},
            headers=_auth(guest["session_token"]),
            timeout=15,
        )
        assert r2.status_code == 200
        assert r2.json()["away"] is True
