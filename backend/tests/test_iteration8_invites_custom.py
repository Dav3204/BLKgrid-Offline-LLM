"""Iteration 8: invite gating by access_code + custom model stream validation."""
import asyncio
import json
import os
import uuid
from typing import Optional

import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")
WEEK_CODE = "320FREE"

CREATED_USERS: list[str] = []
CREATED_INVITES: list[str] = []
CREATED_CONVS: list[str] = []


def _guest(suffix: str = "") -> tuple[str, str]:
    name = f"TEST_iter8_{suffix or uuid.uuid4().hex[:6]}"
    r = requests.post(f"{BASE_URL}/api/auth/dev", json={"name": name}, timeout=20)
    r.raise_for_status()
    data = r.json()
    CREATED_USERS.append(data["user_id"])
    return data["user_id"], data["session_token"]


def _headers(token: str, provider_key: Optional[str] = None) -> dict:
    h = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if provider_key is not None:
        h["X-Provider-Key"] = provider_key
    return h


def _promote(uid: str, provider: str = "apple", access_code: bool = False):
    async def _p():
        m = AsyncIOMotorClient(MONGO_URL)
        try:
            update = {"auth_provider": provider}
            if access_code:
                update["access_code"] = True
            await m[DB_NAME].users.update_one({"user_id": uid}, {"$set": update})
        finally:
            m.close()
    asyncio.run(_p())


def _unset_access(uid: str):
    async def _u():
        m = AsyncIOMotorClient(MONGO_URL)
        try:
            await m[DB_NAME].users.update_one({"user_id": uid}, {"$unset": {"access_code": "", "access_code_at": ""}})
        finally:
            m.close()
    asyncio.run(_u())


# ---------- Invite gating ----------

class TestInviteGating:
    def test_guest_cannot_create_invite(self):
        _, token = _guest("g1")
        r = requests.post(f"{BASE_URL}/api/invite", headers=_headers(token), timeout=20)
        assert r.status_code == 403, r.text

    def test_non_guest_without_access_code_forbidden(self):
        uid, token = _guest("ng-no-code")
        _promote(uid, "apple", access_code=False)
        r = requests.post(f"{BASE_URL}/api/invite", headers=_headers(token), timeout=20)
        assert r.status_code == 403, r.text

    def test_non_guest_with_access_code_can_invite_limit_4(self):
        uid, token = _guest("ng-with-code")
        _promote(uid, "apple", access_code=True)
        r = requests.post(f"{BASE_URL}/api/invite", headers=_headers(token), timeout=20)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["limit"] == 4, body
        assert body["uses"] == 0
        assert body["code"].startswith("INV-")
        CREATED_INVITES.append(body["code"])

    def test_four_distinct_users_can_redeem_fifth_rejected(self):
        uid, token = _guest("ng-share")
        _promote(uid, "google", access_code=True)
        r = requests.post(f"{BASE_URL}/api/invite", headers=_headers(token), timeout=20)
        assert r.status_code == 200, r.text
        invite = r.json()["code"]
        CREATED_INVITES.append(invite)
        assert r.json()["limit"] == 4
        # 4 friends redeem
        for i in range(4):
            _, ft = _guest(f"friend-{i}")
            rr = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": invite}, headers=_headers(ft), timeout=20)
            assert rr.status_code == 200, (i, rr.text)
        # Fifth distinct user must be rejected
        _, fifth = _guest("fifth")
        r5 = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": invite}, headers=_headers(fifth), timeout=20)
        assert r5.status_code == 400, r5.text

    def test_plan_can_invite_flag(self):
        # Guest with code → false
        gid, gtok = _guest("plan-guest-code")
        requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": WEEK_CODE}, headers=_headers(gtok), timeout=20)
        p = requests.get(f"{BASE_URL}/api/plan", headers=_headers(gtok), timeout=20).json()
        assert p.get("access_code") is True
        assert p.get("can_invite") is False, p
        # Non-guest without code → false
        aid, atok = _guest("plan-ng-nocode")
        _promote(aid, "apple", access_code=False)
        p2 = requests.get(f"{BASE_URL}/api/plan", headers=_headers(atok), timeout=20).json()
        assert p2.get("can_invite") is False, p2
        # Non-guest WITH code → true
        bid, btok = _guest("plan-ng-code")
        _promote(bid, "apple", access_code=True)
        p3 = requests.get(f"{BASE_URL}/api/plan", headers=_headers(btok), timeout=20).json()
        assert p3.get("can_invite") is True, p3


# ---------- Custom models ----------

def _make_custom_conv(token: str, model_id: str = "custom:abc123") -> str:
    r = requests.post(f"{BASE_URL}/api/conversations", json={"model_id": model_id}, headers=_headers(token), timeout=20)
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    CREATED_CONVS.append(cid)
    return cid


def _collect_sse(resp) -> list[tuple[str, dict]]:
    events = []
    event = None
    for raw in resp.iter_lines(decode_unicode=True):
        if raw is None:
            continue
        line = raw.strip()
        if not line:
            continue
        if line.startswith("event:"):
            event = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            data = line.split(":", 1)[1].strip()
            try:
                events.append((event or "message", json.loads(data)))
            except json.JSONDecodeError:
                events.append((event or "message", {"raw": data}))
    return events


class TestCustomModels:
    def test_create_conversation_with_custom_model_id(self):
        _, token = _guest("custom-create")
        cid = _make_custom_conv(token, "custom:abc123")
        assert cid

    def test_custom_validation_body(self):
        _, token = _guest("custom-422")
        cid = _make_custom_conv(token)
        # empty model → 422
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            json={"content": "hi", "model_id": "custom:abc123", "custom": {"model": "", "base_url": "https://example.com/v1"}},
            headers=_headers(token, "sk-test-key-123456"),
            timeout=20,
        )
        assert r.status_code == 422, r.text

    def test_free_user_custom_stream_403_premium(self):
        _, token = _guest("custom-free")
        cid = _make_custom_conv(token)
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            json={"content": "hi", "model_id": "custom:abc123", "custom": {"model": "gpt-4", "base_url": "https://example.com/v1"}},
            headers=_headers(token, "sk-key-1234567890"),
            timeout=30,
        )
        assert r.status_code == 403, r.text
        assert "premium" in r.text.lower() or "api keys" in r.text.lower()

    def test_premium_without_body_custom_400(self):
        uid, token = _guest("custom-nobody")
        _promote(uid, "apple", access_code=True)
        cid = _make_custom_conv(token)
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            json={"content": "hi", "model_id": "custom:abc123"},
            headers=_headers(token, "sk-key-1234567890"),
            timeout=30,
        )
        assert r.status_code == 400, r.text

    def test_premium_without_provider_key_403(self):
        uid, token = _guest("custom-nokey")
        _promote(uid, "apple", access_code=True)
        cid = _make_custom_conv(token)
        r = requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            json={"content": "hi", "model_id": "custom:abc123", "custom": {"model": "gpt-4", "base_url": "https://example.com/v1"}},
            headers=_headers(token, None),
            timeout=30,
        )
        assert r.status_code == 403, r.text

    @pytest.mark.parametrize(
        "bad_url",
        [
            "http://example.com/v1",       # non-https
            "https://127.0.0.1/v1",        # loopback
            "https://localhost/v1",         # loopback name
            "https://169.254.169.254/v1",  # link-local metadata
        ],
    )
    def test_private_or_http_url_stream_returns_error_event(self, bad_url):
        uid, token = _guest(f"custom-badurl-{uuid.uuid4().hex[:4]}")
        _promote(uid, "apple", access_code=True)
        cid = _make_custom_conv(token)
        # Count messages before
        async def _count_assistants():
            m = AsyncIOMotorClient(MONGO_URL)
            try:
                return await m[DB_NAME].messages.count_documents({"conversation_id": cid, "role": "assistant"})
            finally:
                m.close()
        before = asyncio.run(_count_assistants())

        with requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            json={"content": "hello", "model_id": "custom:abc123", "custom": {"model": "gpt-4", "base_url": bad_url}},
            headers=_headers(token, "sk-key-1234567890"),
            timeout=30,
            stream=True,
        ) as resp:
            assert resp.status_code == 200, (bad_url, resp.text)
            events = _collect_sse(resp)
        # Expect at least one error event
        error_events = [e for e in events if e[0] == "error"]
        assert error_events, (bad_url, events)
        msg = (error_events[0][1].get("message") or "").lower()
        assert "https" in msg or "public" in msg or "address" in msg, (bad_url, error_events)
        # No assistant message should have been stored
        after = asyncio.run(_count_assistants())
        assert after == before, (bad_url, before, after)

    def test_public_https_but_not_llm_api_returns_error_no_crash(self):
        uid, token = _guest("custom-public-bad")
        _promote(uid, "apple", access_code=True)
        cid = _make_custom_conv(token)
        with requests.post(
            f"{BASE_URL}/api/conversations/{cid}/stream",
            json={"content": "hello", "model_id": "custom:abc123", "custom": {"model": "gpt-4", "base_url": "https://example.com/v1"}},
            headers=_headers(token, "sk-key-1234567890"),
            timeout=30,
            stream=True,
        ) as resp:
            assert resp.status_code == 200, resp.text
            events = _collect_sse(resp)
        # Must emit an error event rather than crash; must not hang
        assert any(e[0] == "error" for e in events), events


# ---------- cleanup ----------

@pytest.fixture(scope="session", autouse=True)
def cleanup_after_session():
    yield
    async def _clean():
        m = AsyncIOMotorClient(MONGO_URL)
        try:
            if CREATED_USERS:
                await m[DB_NAME].users.delete_many({"user_id": {"$in": CREATED_USERS}})
                await m[DB_NAME].sessions.delete_many({"user_id": {"$in": CREATED_USERS}})
                await m[DB_NAME].code_attempts.delete_many({"user_id": {"$in": CREATED_USERS}})
                await m[DB_NAME].invites.delete_many({"creator": {"$in": CREATED_USERS}})
                await m[DB_NAME].usage.delete_many({"user_id": {"$in": CREATED_USERS}})
                # messages/conversations owned by these users
                convs = await m[DB_NAME].conversations.find({"owner_id": {"$in": CREATED_USERS}}, {"id": 1}).to_list(1000)
                conv_ids = [c["id"] for c in convs]
                if conv_ids:
                    await m[DB_NAME].messages.delete_many({"conversation_id": {"$in": conv_ids}})
                    await m[DB_NAME].conversations.delete_many({"id": {"$in": conv_ids}})
            if CREATED_INVITES:
                await m[DB_NAME].invites.delete_many({"token": {"$in": CREATED_INVITES}})
        finally:
            m.close()
    asyncio.run(_clean())
