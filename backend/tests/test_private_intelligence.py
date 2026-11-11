"""Public-endpoint regression: auth, private conversations, real cloud SSE and images."""
import asyncio
import json
import os
from pathlib import Path

import pytest
import requests
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv('/app/frontend/.env')
BASE_URL = os.environ['EXPO_PUBLIC_BACKEND_URL'].rstrip('/')


def call(method, path, auth=None, **kwargs):
    headers = {'Authorization': f"Bearer {auth['session_token']}"} if auth else {}
    return requests.request(method, BASE_URL + '/api' + path, headers=headers, timeout=290, **kwargs)


def events(response):
    result = []
    event = None
    for line in response.iter_lines(decode_unicode=True):
        if line.startswith('event:'):
            event = line[6:].strip()
        elif line.startswith('data:'):
            result.append((event, json.loads(line[5:])))
    return result


@pytest.fixture(scope='module')
def accounts():
    identities = []
    for name in ['TEST_API_owner_iteration2', 'TEST_API_other_iteration2']:
        r = call('POST', '/auth/dev', json={'name': name})
        if r.status_code != 200:
            pytest.skip('Guest auth unavailable: ' + r.text)
        identity = r.json()
        identity['name'] = name
        identities.append(identity)
        with open('/app/memory/test_credentials.md', 'a') as f:
            f.write(f"\n- Iteration 2 API test identity: `{identity['user_id']}` ({name}); temporary session not recorded.\n")
    yield identities
    # Delete only exact identities created by this fixture; no seeded accounts.
    async def cleanup():
        load_dotenv('/app/backend/.env')
        client = AsyncIOMotorClient(os.environ['MONGO_URL'])
        db = client[os.environ['DB_NAME']]
        for a in identities:
            await db.sessions.delete_many({'user_id': a['user_id']})
            await db.users.delete_one({'user_id': a['user_id']})
        client.close()
    asyncio.run(cleanup())


@pytest.fixture(scope='module')
def conversations(accounts):
    ids = []
    def create(model='gpt-5.4-mini', title='TEST_Conversation'):
        r = call('POST', '/conversations', accounts[0], json={'model_id': model, 'title': title})
        assert r.status_code == 200, r.text
        data = r.json()
        ids.append(data['id'])
        saved = call('GET', f"/conversations/{data['id']}/messages", accounts[0]).json()
        assert saved['conversation']['model_id'] == model
        assert saved['conversation']['title'] == title
        return data
    yield create
    for cid in ids:
        r = call('DELETE', f'/conversations/{cid}', accounts[0])
        assert r.status_code in (200, 404), r.text


def test_health():
    r = call('GET', '/health')
    assert r.status_code == 200 and r.json() == {'status': 'ok'}


def test_catalog():
    r = call('GET', '/models')
    assert r.status_code == 200
    rows = r.json()['models']
    assert len(rows) == 7
    models = {m['id']: m for m in rows}
    assert models['gpt-5.4-mini']['vendor'] == 'OpenAI'
    assert models['nano-banana']['kind'] == 'image'
    assert models['sonar']['available'] is False
    assert all(m['on_device'] is False for m in rows)


def test_guest_identity(accounts):
    for a in accounts:
        r = call('GET', '/auth/me', a)
        assert r.status_code == 200
        assert r.json() == {'user_id': a['user_id'], 'name': a['name'], 'email': None, 'auth_provider': 'guest'}
    assert accounts[0]['user_id'] != accounts[1]['user_id']


def test_unauthorized():
    for path in ['/auth/me', '/conversations', '/media/TEST_missing']:
        r = call('GET', path)
        assert r.status_code == 401 and isinstance(r.json()['detail'], str)


def test_malformed_apple():
    r = call('POST', '/auth/apple', json={'identity_token': 'TEST_not_a_token'})
    assert r.status_code == 401 and 'verified' in r.json()['detail']


def test_malformed_google():
    r = call('POST', '/auth/session', json={'session_id': 'TEST_invalid_google_session'})
    assert r.status_code == 401 and 'Google' in r.json()['detail']


def test_invalid_models_and_device_rejected(accounts):
    for payload in [{'model_id': 'TEST_unknown'}, {'model_id': 'local-model-TEST'}, {'engine': 'on_device'}]:
        r = call('POST', '/conversations', accounts[0], json=payload)
        assert r.status_code == 400 and isinstance(r.json()['detail'], str)


def test_sonar_unavailable(accounts, conversations):
    r = call('POST', '/conversations', accounts[0], json={'model_id': 'sonar'})
    assert r.status_code == 503 and 'Perplexity' in r.json()['detail']
    conv = conversations()
    r = call('POST', f"/conversations/{conv['id']}/stream", accounts[0], json={'model_id': 'sonar', 'content': 'TEST_Search'})
    assert r.status_code == 503 and 'API key' in r.json()['detail']
    assert call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json()['messages'] == []


def test_send_validation(accounts, conversations):
    conv = conversations()
    path = f"/conversations/{conv['id']}/stream"
    for content in ['   \n ', 'x' * 12001, '']:
        r = call('POST', path, accounts[0], json={'content': content})
        assert r.status_code == 422 and isinstance(r.json()['detail'], list)
    for payload in [{'content': 'TEST_text', 'engine': 'on_device'}, {'content': 'TEST_text', 'model_id': 'TEST_unknown'}]:
        r = call('POST', path, accounts[0], json=payload)
        assert r.status_code == 400 and isinstance(r.json()['detail'], str)
    assert call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json()['messages'] == []


def test_real_chat_history_title_and_lease(accounts, conversations):
    conv = conversations(title='New Chat')
    path = f"/conversations/{conv['id']}/stream"
    prompt = 'TEST_Remember the codeword AZURE742. Write a 150-word explanation of why the sky is blue.'
    with call('POST', path, accounts[0], json={'content': prompt}, stream=True) as r:
        assert r.status_code == 200
        iterator = r.iter_lines(decode_unicode=True)
        first = next(iterator)
        assert first == 'event: meta'
        concurrent = call('POST', path, accounts[0], json={'content': 'TEST_concurrent'})
        assert concurrent.status_code == 409 and 'already generating' in concurrent.json()['detail']
        raw = '\n'.join(iterator)
    assert 'event: delta' in raw and 'event: done' in raw and 'event: error' not in raw, raw
    done = json.loads(raw.rsplit('event: done\ndata: ', 1)[1].strip())
    saved = call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json()
    assert saved['conversation']['title'] == prompt[:48]
    assert [m['role'] for m in saved['messages']] == ['user', 'assistant']
    assert saved['messages'][1]['content'] == done['content'] and len(done['content']) > 100
    assert saved['messages'][1]['citations'] == []
    with call('POST', path, accounts[0], json={'content': 'TEST_Repeat only the codeword I previously gave you.'}, stream=True) as r:
        replies = events(r)
    assert replies[-1][0] == 'done', replies
    assert 'AZURE742' in replies[-1][1]['content']
    saved = call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json()
    assert len(saved['messages']) == 4
    times = [m['created_at'] for m in saved['messages']]
    assert times == sorted(times)


def test_cross_user_read_delete_preserves_owner(accounts, conversations):
    conv = conversations()
    with call('POST', f"/conversations/{conv['id']}/stream", accounts[0], json={'content': 'TEST_Say hello in two words.'}, stream=True) as r:
        result = events(r)
    assert result[-1][0] == 'done', result
    original = call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json()
    for method, suffix in [('GET', '/messages'), ('DELETE', '')]:
        r = call(method, f"/conversations/{conv['id']}{suffix}", accounts[1])
        assert r.status_code == 404 and r.json()['detail'] == 'Conversation not found'
    assert call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json() == original
    assert call('GET', '/conversations', accounts[1]).json()['conversations'] == []


def test_per_conversation_model_persistence(accounts, conversations):
    first = conversations()
    second = conversations('gpt-5.4')
    with call('POST', f"/conversations/{first['id']}/stream", accounts[0], json={'content': 'TEST_Reply with OK.', 'model_id': 'gpt-5.4'}, stream=True) as r:
        result = events(r)
    assert result[-1][0] == 'done', result
    assert call('GET', f"/conversations/{first['id']}/messages", accounts[0]).json()['conversation']['model_id'] == 'gpt-5.4'
    assert call('GET', f"/conversations/{second['id']}/messages", accounts[0]).json()['conversation']['model_id'] == 'gpt-5.4'


def test_delete_and_verify(accounts, conversations):
    conv = conversations()
    r = call('DELETE', f"/conversations/{conv['id']}", accounts[0])
    assert r.status_code == 200 and r.json() == {'ok': True}
    r = call('GET', f"/conversations/{conv['id']}/messages", accounts[0])
    assert r.status_code == 404 and r.json()['detail'] == 'Conversation not found'


@pytest.mark.parametrize('model', ['nano-banana', 'nano-banana-pro'])
def test_real_image_private_storage(accounts, conversations, model):
    conv = conversations(model)
    with call('POST', f"/conversations/{conv['id']}/stream", accounts[0], json={'content': 'TEST_Generate a simple image of a blue ceramic teacup on a white background, no text.'}, stream=True) as r:
        assert r.status_code == 200
        result = events(r)
    assert result[-1][0] == 'done', result
    image_id = result[-1][1]['image_id']
    assert image_id and any(kind == 'image' for kind, _ in result)
    saved = call('GET', f"/conversations/{conv['id']}/messages", accounts[0]).json()
    assert saved['messages'][-1]['image_id'] == image_id
    for _ in range(2):
        image = call('GET', f'/media/{image_id}', accounts[0])
        assert image.status_code == 200 and image.headers['Content-Type'].startswith('image/')
        assert len(image.content) > 1000
        assert any(rule in image.headers['Cache-Control'] for rule in ('private', 'no-store'))
    denied = call('GET', f'/media/{image_id}', accounts[1])
    assert denied.status_code == 404 and denied.json()['detail'] == 'Image not found'
    assert call('GET', f'/media/{image_id}').status_code == 401
    assert call('DELETE', f"/conversations/{conv['id']}", accounts[0]).json() == {'ok': True}
    assert call('GET', f'/media/{image_id}', accounts[0]).status_code == 404


def test_logout_invalidates_session(accounts):
    r = call('POST', '/auth/logout', accounts[1])
    assert r.status_code == 200 and r.json() == {'ok': True}
    r = call('GET', '/auth/me', accounts[1])
    assert r.status_code == 401 and 'expired' in r.json()['detail']