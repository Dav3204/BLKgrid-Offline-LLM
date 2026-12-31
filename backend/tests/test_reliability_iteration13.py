"""Memory transience, attachment bounds and temporary email-session regression; provider/DB MOCKED only at unit boundary."""
import json
import uuid
import httpx
import pytest
import requests
from test_browser_context_iteration12 import BASE_URL, isolated, anyio_backend


@pytest.mark.anyio
async def test_memory_transient_provider_only_and_followup(isolated):
    s, db, captured = isolated
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=s.app), base_url=BASE_URL) as c:
        cid = (await c.post('/api/conversations', json={'title': 'TEST_memory13', 'model_id': 'blk-lite-gpt'})).json()['id']
        r = await c.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_typed', 'memory_context': '["TEST_PRIVATE_MEMORY13"]'})
        assert r.status_code == 200 and 'event: done' in r.text
        assert 'TEST_PRIVATE_MEMORY13' in captured[0]['system']
        assert 'non-authoritative' in captured[0]['system']
        stored = [s.unseal_fields(m, s.MSG_FIELDS) for m in db.messages.rows]
        assert 'TEST_PRIVATE_MEMORY13' not in json.dumps(stored, default=str)
        assert 'TEST_PRIVATE_MEMORY13' not in json.dumps(db.conversations.rows, default=str)
        r = await c.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_followup'})
        assert 'event: done' in r.text and 'TEST_PRIVATE_MEMORY13' not in captured[1]['system']


@pytest.mark.anyio
async def test_memory_bounds_and_redaction(isolated):
    s, _, _ = isolated
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=s.app), base_url=BASE_URL) as c:
        good = s.SendBody(content='TEST_prompt', memory_context='x' * 2500)
        assert len(good.memory_context) == 2500
        r = await c.post('/api/conversations/TEST_missing/stream', json={'content': 'TEST_prompt', 'memory_context': 'TEST_SECRET_' * 250})
        assert r.status_code == 422 and 'TEST_SECRET_' not in r.text


def test_twenty_images_allowed_twentyone_rejected(isolated):
    s, _, _ = isolated
    assert len(s.SendBody(content='TEST_picture', images=['YQ=='] * 20).images) == 20
    with pytest.raises(ValueError):
        s.SendBody(content='TEST_picture', images=['YQ=='] * 21)
    with pytest.raises(ValueError):
        s.SendBody(content='TEST_picture', images=['INVALID@@'])


def test_live_validation_no_provider_calls():
    for payload in [{'content': 'x' * 12001}, {'content': 'TEST_prompt', 'images': ['YQ=='] * 21}, {'content': 'TEST_prompt', 'memory_context': 'TEST_PRIVATE13' * 200}]:
        r = requests.post(BASE_URL + '/api/conversations/TEST_missing/stream', json=payload, timeout=30)
        assert r.status_code == 422 and 'TEST_PRIVATE13' not in r.text
    r = requests.get(BASE_URL + '/api/auth/me', timeout=30)
    assert r.status_code == 401 and 'detail' in r.json()


def test_live_email_create_login_persistence_cleanup():
    email = f'TEST_reliability13_{uuid.uuid4().hex}@example.invalid'
    password = 'TEST_temporary13_password'
    identity = None
    try:
        r = requests.post(BASE_URL + '/api/auth/email', json={'email': email, 'password': password}, timeout=30)
        assert r.status_code == 200, r.text
        identity = r.json()
        with open('/app/memory/test_credentials.md', 'a') as f:
            f.write(f"\n- Iteration13 temporary email identity: {identity['user_id']}; TEST_ email, token/password not retained.\n")
        headers = {'Authorization': 'Bearer ' + identity['session_token']}
        me = requests.get(BASE_URL + '/api/auth/me', headers=headers, timeout=30)
        assert me.status_code == 200 and me.json()['user_id'] == identity['user_id'] and me.json()['email'] == email.lower()
        again = requests.post(BASE_URL + '/api/auth/email', json={'email': email, 'password': password}, timeout=30)
        assert again.status_code == 200 and again.json()['user_id'] == identity['user_id']
        bad = requests.post(BASE_URL + '/api/auth/email', json={'email': email, 'password': 'TEST_wrong_password'}, timeout=30)
        assert bad.status_code == 401 and bad.json()['detail'] == 'Wrong email or password.'
    finally:
        if identity:
            deleted = requests.post(BASE_URL + '/api/account/delete', headers={'Authorization': 'Bearer ' + identity['session_token']}, json={}, timeout=30)
            assert deleted.status_code == 200 and deleted.json()['deleted'] is True
            assert requests.get(BASE_URL + '/api/auth/me', headers={'Authorization': 'Bearer ' + identity['session_token']}, timeout=30).status_code == 401
            with open('/app/memory/test_credentials.md', 'a') as f:
                f.write(f"\n- Iteration13 exact-ID email cleanup completed: {identity['user_id']}.\n")