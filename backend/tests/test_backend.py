"""Backend tests for Private Intelligence AI iOS app."""
import os
import json
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "http://localhost:8001").rstrip("/")


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def auth(session):
    r = session.post(f"{BASE_URL}/api/auth/dev", json={"name": "TEST_Tester"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "session_token" in data and "user_id" in data
    return data


@pytest.fixture(scope="module")
def auth_headers(auth):
    return {"Authorization": f"Bearer {auth['session_token']}", "Content-Type": "application/json"}


# --- Models endpoint ---
def test_models_list(session):
    r = session.get(f"{BASE_URL}/api/models")
    assert r.status_code == 200
    data = r.json()
    assert "models" in data and len(data["models"]) == 4
    ids = [m["id"] for m in data["models"]]
    assert set(ids) == {"llama-3.2-1b", "phi-3-mini", "gemma-2b", "claude-haiku"}


# --- Auth ---
def test_auth_dev(auth):
    assert auth["session_token"]
    assert auth["user_id"]


def test_auth_me(session, auth_headers):
    r = session.get(f"{BASE_URL}/api/auth/me", headers=auth_headers)
    assert r.status_code == 200
    body = r.json()
    assert body.get("name") == "TEST_Tester"
    assert "user_id" in body


def test_auth_me_missing_token(session):
    r = session.get(f"{BASE_URL}/api/auth/me")
    assert r.status_code == 401


def test_conversations_requires_auth(session):
    r = session.get(f"{BASE_URL}/api/conversations")
    assert r.status_code == 401


# --- Apple audiences config ---
def test_apple_audiences_config():
    audiences = os.environ.get("APPLE_AUDIENCES", "")
    # Read from backend .env directly if not in env
    if not audiences:
        with open("/app/backend/.env") as f:
            for line in f:
                if line.startswith("APPLE_AUDIENCES="):
                    audiences = line.split("=", 1)[1].strip()
    assert "com.emergent.aiiosstudio.wawdyk" in audiences
    assert "host.exp.Exponent" in audiences


# --- Conversation CRUD ---
_state = {}


def test_create_conversation(session, auth_headers):
    r = session.post(
        f"{BASE_URL}/api/conversations",
        headers=auth_headers,
        json={"title": "TEST_Chat", "model_id": "llama-3.2-1b", "engine": "cloud"},
    )
    assert r.status_code == 200, r.text
    conv = r.json()
    assert conv["title"] == "TEST_Chat"
    assert conv["model_id"] == "llama-3.2-1b"
    assert "_id" not in conv
    _state["conv_id"] = conv["id"]


def test_list_conversations(session, auth_headers):
    r = session.get(f"{BASE_URL}/api/conversations", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert "conversations" in data
    ids = [c["id"] for c in data["conversations"]]
    assert _state["conv_id"] in ids


def test_stream_chat_sse(auth_headers):
    """POST to the stream endpoint and parse SSE events."""
    conv_id = _state["conv_id"]
    url = f"{BASE_URL}/api/conversations/{conv_id}/stream"
    body = {"content": "Say hi in 3 words.", "temperature": 0.5}
    events = []
    with requests.post(url, headers=auth_headers, json=body, stream=True, timeout=60) as r:
        assert r.status_code == 200
        buf = ""
        for chunk in r.iter_content(chunk_size=None, decode_unicode=True):
            if not chunk:
                continue
            buf += chunk
            while "\n\n" in buf:
                raw, buf = buf.split("\n\n", 1)
                event_type = None
                data = None
                for line in raw.splitlines():
                    if line.startswith("event:"):
                        event_type = line[len("event:"):].strip()
                    elif line.startswith("data:"):
                        data = line[len("data:"):].strip()
                if event_type:
                    events.append((event_type, data))
                if event_type == "done":
                    break
            if events and events[-1][0] == "done":
                break
    kinds = [e[0] for e in events]
    assert "meta" in kinds, f"Missing meta event, got: {kinds}"
    assert "done" in kinds, f"Missing done event, got: {kinds}"
    # usually some deltas but not strictly required
    done_payload = json.loads(events[-1][1])
    assert "content" in done_payload
    _state["assistant_text"] = done_payload["content"]


def test_messages_persisted(session, auth_headers):
    conv_id = _state["conv_id"]
    r = session.get(f"{BASE_URL}/api/conversations/{conv_id}/messages", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    msgs = data["messages"]
    roles = [m["role"] for m in msgs]
    assert "user" in roles and "assistant" in roles


def test_conversations_sorted_updated_desc(session, auth_headers):
    # Create a second convo, then first should not be newest
    r2 = session.post(
        f"{BASE_URL}/api/conversations",
        headers=auth_headers,
        json={"title": "TEST_Chat2", "model_id": "phi-3-mini", "engine": "cloud"},
    )
    assert r2.status_code == 200
    second = r2.json()
    _state["conv_id_2"] = second["id"]
    r = session.get(f"{BASE_URL}/api/conversations", headers=auth_headers)
    convs = r.json()["conversations"]
    # sorted desc by updated_at
    updated = [c["updated_at"] for c in convs]
    assert updated == sorted(updated, reverse=True)


def test_delete_conversation(session, auth_headers):
    for key in ("conv_id", "conv_id_2"):
        cid = _state.get(key)
        if not cid:
            continue
        r = session.delete(f"{BASE_URL}/api/conversations/{cid}", headers=auth_headers)
        assert r.status_code == 200
        # verify messages gone
        r2 = session.get(f"{BASE_URL}/api/conversations/{cid}/messages", headers=auth_headers)
        assert r2.status_code == 404
