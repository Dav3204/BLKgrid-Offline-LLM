"""Iteration 9 backend tests.

Covers:
- PayPal gating: /api/paypal/config (enabled false),
  /api/paypal/order (403 guest, 503 non-guest when keys missing),
  /api/paypal/return?token=bogus and /api/paypal/cancel?token=bogus
  return 200 HTML without changing users.
- /api/plan: lifetime=false by default, lifetime=true when users.lifetime=true,
  can_invite stays false when guest-with-lifetime.
- Stream gating after lifetime: BYOK cloud request no longer refused with
  the "part of Premium" 403 - it now hits the "add your key" 403 instead.
"""
import os
import uuid
import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ.get("DB_NAME", "test_database")


# --- Fixtures ---------------------------------------------------------------

@pytest.fixture(scope="session")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def mongo():
    client = AsyncIOMotorClient(MONGO_URL)
    return client[DB_NAME]


@pytest.fixture(scope="session")
def created_ids():
    return []


@pytest.fixture(scope="session")
def guest_user(api, created_ids):
    resp = api.post(f"{BASE_URL}/api/auth/dev", json={"name": "TEST_iter9_guest"})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    created_ids.append(data["user_id"])
    return data  # {session_token, user_id}


@pytest.fixture(scope="session")
def nonguest_user(api, created_ids):
    """Create a guest then mutate auth_provider='apple' in Mongo so it is non-guest."""
    resp = api.post(f"{BASE_URL}/api/auth/dev", json={"name": "TEST_iter9_apple"})
    assert resp.status_code == 200
    data = resp.json()
    created_ids.append(data["user_id"])
    # Promote to apple (non-guest) via direct Mongo write
    import asyncio
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    asyncio.get_event_loop().run_until_complete(
        db.users.update_one({"user_id": data["user_id"]}, {"$set": {"auth_provider": "apple", "apple_sub": f"TEST_iter9_{data['user_id']}"}})
    )
    return data


@pytest.fixture(scope="session", autouse=True)
def cleanup(request, created_ids):
    yield
    import asyncio
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    async def _del():
        if not created_ids:
            return
        for uid in created_ids:
            await db.users.delete_many({"user_id": uid})
            await db.sessions.delete_many({"user_id": uid})
            await db.messages.delete_many({"user_id": uid})
            await db.conversations.delete_many({"user_id": uid})
            await db.paypal_orders.delete_many({"user_id": uid})
            await db.rate_limits.delete_many({"user_id": uid}) if False else None
    asyncio.get_event_loop().run_until_complete(_del())


# --- PayPal ----------------------------------------------------------------

class TestPayPalConfig:
    def test_config_disabled(self, api):
        r = api.get(f"{BASE_URL}/api/paypal/config")
        assert r.status_code == 200
        body = r.json()
        assert body["enabled"] is False
        assert body["price"] == "300.00"
        assert body["currency"] == "USD"


class TestPayPalOrder:
    def test_guest_forbidden(self, api, guest_user):
        r = api.post(
            f"{BASE_URL}/api/paypal/order",
            headers={"Authorization": f"Bearer {guest_user['session_token']}"},
        )
        assert r.status_code == 403, r.text
        assert "sign in" in r.json()["detail"].lower()

    def test_nonguest_503_when_keys_missing(self, api, nonguest_user):
        r = api.post(
            f"{BASE_URL}/api/paypal/order",
            headers={"Authorization": f"Bearer {nonguest_user['session_token']}"},
        )
        assert r.status_code == 503, r.text
        assert "paypal" in r.json()["detail"].lower()


class TestPayPalWebReturn:
    def test_return_bogus_200(self, api, guest_user, mongo):
        import asyncio
        before = asyncio.get_event_loop().run_until_complete(
            mongo.users.find_one({"user_id": guest_user["user_id"]}, {"_id": 0, "lifetime": 1})
        )
        r = requests.get(f"{BASE_URL}/api/paypal/return?token=bogus-{uuid.uuid4().hex}")
        assert r.status_code == 200
        assert "text/html" in r.headers.get("content-type", "").lower()
        assert "Payment not found" in r.text
        after = asyncio.get_event_loop().run_until_complete(
            mongo.users.find_one({"user_id": guest_user["user_id"]}, {"_id": 0, "lifetime": 1})
        )
        assert bool((before or {}).get("lifetime")) == bool((after or {}).get("lifetime"))

    def test_cancel_bogus_200(self, api):
        r = requests.get(f"{BASE_URL}/api/paypal/cancel?token=bogus-{uuid.uuid4().hex}")
        assert r.status_code == 200
        assert "text/html" in r.headers.get("content-type", "").lower()
        assert "cancelled" in r.text.lower()


# --- /api/plan + lifetime flip ---------------------------------------------

class TestPlanLifetime:
    def test_plan_lifetime_false_default(self, api, guest_user):
        r = api.get(f"{BASE_URL}/api/plan", headers={"Authorization": f"Bearer {guest_user['session_token']}"})
        assert r.status_code == 200
        body = r.json()
        assert body["lifetime"] is False
        assert body["can_invite"] is False

    def test_plan_lifetime_true_after_mongo_flip(self, api, guest_user, mongo):
        import asyncio
        asyncio.get_event_loop().run_until_complete(
            mongo.users.update_one({"user_id": guest_user["user_id"]}, {"$set": {"lifetime": True}})
        )
        r = api.get(f"{BASE_URL}/api/plan", headers={"Authorization": f"Bearer {guest_user['session_token']}"})
        assert r.status_code == 200
        body = r.json()
        assert body["lifetime"] is True
        # Guest with lifetime still cannot invite (requires access_code AND non-guest)
        assert body["can_invite"] is False


# --- BYOK stream gating -----------------------------------------------------

class TestLifetimeUnlocksBYOKGate:
    """After lifetime is set, a BYOK cloud request should no longer return
    the 'part of Premium' 403; it should reach the 'add your key' 403 instead."""

    def test_byok_gate_after_lifetime(self, api, guest_user, mongo):
        import asyncio
        # Ensure lifetime=true
        asyncio.get_event_loop().run_until_complete(
            mongo.users.update_one({"user_id": guest_user["user_id"]}, {"$set": {"lifetime": True}})
        )
        headers = {
            "Authorization": f"Bearer {guest_user['session_token']}",
            "Content-Type": "application/json",
        }
        # Create a conversation with a cloud (non-builtin) model
        conv = api.post(
            f"{BASE_URL}/api/conversations",
            headers=headers,
            json={"model_id": "gpt-5.4-mini"},
        )
        assert conv.status_code in (200, 201), conv.text
        conv_id = conv.json()["id"]
        # Stream without X-Provider-Key, non-premium body flag; server should elevate premium from lifetime
        stream = requests.post(
            f"{BASE_URL}/api/conversations/{conv_id}/stream",
            headers=headers,
            json={"content": "hello", "engine": "cloud", "model_id": "gpt-5.4-mini"},
        )
        assert stream.status_code == 403, stream.text
        detail = stream.json().get("detail", "").lower()
        # Should NOT be the "part of Premium" message; should be the key-missing message
        assert "part of premium" not in detail, detail
        assert "key" in detail, detail
