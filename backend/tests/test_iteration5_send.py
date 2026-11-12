# Iteration 5: guest auth, conversations CRUD, PATCH model, and
# POST /api/conversations/{id}/stream regenerate + history_limit contract.
import os
import re
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def guest(session):
    r = session.post(f"{BASE_URL}/api/auth/dev", json={"name": "TEST_iter5_guest"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "session_token" in data and "user_id" in data
    return data


@pytest.fixture(scope="module")
def auth_headers(guest):
    return {"Authorization": f"Bearer {guest['session_token']}"}


# --- Auth basics ---
class TestAuth:
    def test_health(self, session):
        r = session.get(f"{BASE_URL}/api/health")
        assert r.status_code == 200 and r.json() == {"status": "ok"}

    def test_me(self, session, auth_headers):
        r = session.get(f"{BASE_URL}/api/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json().get("auth_provider") == "guest"

    def test_me_requires_auth(self, session):
        r = session.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401


# --- Models listing ---
class TestModels:
    def test_models_public_disabled(self, session):
        r = session.get(f"{BASE_URL}/api/models")
        assert r.status_code == 200
        models = r.json()["models"]
        assert isinstance(models, list) and len(models) > 0
        # unauthenticated: none should be available
        assert all(not m.get("available", False) for m in models)

    def test_models_authenticated_still_locked_without_keys(self, session, auth_headers):
        r = session.get(f"{BASE_URL}/api/models", headers=auth_headers)
        assert r.status_code == 200
        models = r.json()["models"]
        assert all(not m.get("available", False) for m in models), "No provider keys => everything locked"


# --- Conversations CRUD gating (BYOK: creation must fail without key) ---
class TestConversationsBYOKGate:
    def test_list_empty(self, session, auth_headers):
        r = session.get(f"{BASE_URL}/api/conversations", headers=auth_headers)
        assert r.status_code == 200
        assert "conversations" in r.json()

    def test_create_without_key_rejected(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations", headers=auth_headers,
                         json={"title": "TEST_conv", "model_id": "gpt-5.4-mini", "engine": "cloud"})
        # BYOK gate should refuse (403/401 expected)
        assert r.status_code in (401, 403), f"Expected key gate, got {r.status_code}: {r.text}"

    def test_create_on_device_rejected(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations", headers=auth_headers,
                         json={"title": "TEST_conv", "model_id": "gpt-5.4-mini", "engine": "on_device"})
        assert r.status_code == 400


# --- Stream endpoint: SendBody validation ---
# We can't exercise a real stream (no provider key), but we can verify request validation
# of the new fields. We use a fake conversation id - the handler validates body first before
# looking up the conversation? Actually it looks up conv first. So we need a real conv.
# Since conv creation needs a key, test pure Pydantic validation by hitting an auth path
# with 404 after schema passes, and 422 when it fails.
class TestStreamValidation:
    def _fake_conv(self):
        return str(uuid.uuid4())

    def test_history_limit_too_low(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         headers=auth_headers,
                         json={"content": "hi", "history_limit": 3})
        assert r.status_code == 422, r.text
        detail = r.json().get("detail", [])
        assert any("history_limit" in ".".join(str(x) for x in d.get("loc", [])) for d in detail)

    def test_history_limit_too_high(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         headers=auth_headers,
                         json={"content": "hi", "history_limit": 41})
        assert r.status_code == 422, r.text

    def test_history_limit_boundary_accepted(self, session, auth_headers):
        # 4 and 40 should pass validation (then fail on 404 conversation / BYOK gate)
        for value in (4, 40):
            r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                             headers=auth_headers,
                             json={"content": "hi", "history_limit": value})
            # Not 422 -> validation accepted
            assert r.status_code != 422, f"history_limit={value} should be accepted; got {r.text}"
            assert r.status_code in (400, 401, 403, 404), r.status_code

    def test_regenerate_bool_accepted(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         headers=auth_headers,
                         json={"content": "hi", "regenerate": True})
        assert r.status_code != 422

    def test_regenerate_invalid_type(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         headers=auth_headers,
                         json={"content": "hi", "regenerate": "yes-please"})
        # Pydantic may coerce or reject; 422 is correct for non-bool-ish
        assert r.status_code in (422, 404, 400, 401, 403)

    def test_content_required(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         headers=auth_headers,
                         json={"content": "   "})
        assert r.status_code == 422

    def test_stream_requires_auth(self, session):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         json={"content": "hi"})
        assert r.status_code == 401

    def test_unknown_conversation_404(self, session, auth_headers):
        r = session.post(f"{BASE_URL}/api/conversations/{self._fake_conv()}/stream",
                         headers=auth_headers,
                         json={"content": "hi"})
        assert r.status_code == 404


# --- PATCH model BYOK gate on a non-existing/owned conv ---
class TestPatchModel:
    def test_patch_without_conversation(self, session, auth_headers):
        r = session.patch(f"{BASE_URL}/api/conversations/{uuid.uuid4()}/model",
                          headers=auth_headers,
                          json={"model_id": "gpt-5.4-mini"})
        # Since the handler reads conv first then enforces key — expect 404 or 401/403
        assert r.status_code in (401, 403, 404)

    def test_patch_requires_auth(self, session):
        r = session.patch(f"{BASE_URL}/api/conversations/{uuid.uuid4()}/model",
                          json={"model_id": "gpt-5.4-mini"})
        assert r.status_code == 401


# --- Guest cleanup: logout invalidates session ---
class TestGuestLifecycle:
    def test_logout_session(self, session):
        # Create a throwaway guest, log out, verify session rejected.
        r = session.post(f"{BASE_URL}/api/auth/dev", json={"name": "TEST_iter5_logout_guest"})
        assert r.status_code == 200
        tok = r.json()["session_token"]
        headers = {"Authorization": f"Bearer {tok}"}
        assert session.get(f"{BASE_URL}/api/auth/me", headers=headers).status_code == 200
        out = session.post(f"{BASE_URL}/api/auth/logout", headers=headers)
        assert out.status_code == 200
        assert session.get(f"{BASE_URL}/api/auth/me", headers=headers).status_code == 401
