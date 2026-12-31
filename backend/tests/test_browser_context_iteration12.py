"""Browser context: public validation/ownership and isolated inference lifecycle (provider MOCKED only in unit tests)."""
import copy
import importlib
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace

import httpx
import pytest
import requests
from dotenv import dotenv_values

BASE_URL = dotenv_values('/app/frontend/.env')['EXPO_PUBLIC_BACKEND_URL'].rstrip('/')
PAGE = {'title': 'TEST_Page', 'url': 'https://example.com/article?private=SECRET#token', 'text': 'TEST_PRIVATE_EXCERPT_12'}


@pytest.fixture(scope='module')
def guests():
    identities = []
    try:
        for label in ('owner', 'other'):
            r = requests.post(BASE_URL + '/api/auth/dev', json={'name': 'TEST_browser12_' + label}, timeout=30)
            if r.status_code != 200:
                pytest.skip('Guest endpoint unavailable')
            data = r.json()
            identities.append(data)
            with open('/app/memory/test_credentials.md', 'a') as f:
                f.write('\n- Iteration12 TEST_browser12_' + label + ' guest ID: ' + data['user_id'] + '; temporary token not recorded.\n')
        yield [{'Authorization': 'Bearer ' + d['session_token']} for d in identities]
    finally:
        for data in identities:
            r = requests.post(BASE_URL + '/api/account/delete', headers={'Authorization': 'Bearer ' + data['session_token']}, json={}, timeout=30)
            assert r.status_code == 200 and r.json()['deleted'] is True
            with open('/app/memory/test_credentials.md', 'a') as f:
                f.write('\n- Iteration12 exact-ID cleanup completed: ' + data['user_id'] + '.\n')


def test_public_health():
    r = requests.get(BASE_URL + '/api/health', timeout=30)
    assert r.status_code == 200 and r.json() == {'status': 'ok'}


def test_live_schema_redaction(guests):
    invalid = [dict(PAGE, url=u) for u in ['http://example.com', 'javascript:alert(1)', 'file:///secret', 'data:text/plain,secret', 'https://name:SECRET@example.com', 'https://bad address.com', 'https://', 'https://example.com:bad']]
    invalid += [dict(PAGE, text=t) for t in ['', '   ', 'SECRET' * 700]]
    failures = []
    for page in invalid:
        r = requests.post(BASE_URL + '/api/conversations/TEST_nonexistent/stream', headers=guests[0], json={'content': 'TEST_prompt', 'web_context': page}, timeout=30)
        if r.status_code != 422:
            failures.append((page['url'], r.status_code, r.text))
        else:
            assert 'SECRET' not in r.text and 'input' not in r.json()['detail'][0]
    assert not failures, failures


def test_live_valid_schema_auth_ownership_image_guard(guests):
    r = requests.post(BASE_URL + '/api/conversations', headers=guests[0], json={'title': 'TEST_browser12', 'model_id': 'gpt-image'}, timeout=30)
    assert r.status_code == 200 and r.json()['title'] == 'TEST_browser12'
    cid = r.json()['id']
    url = BASE_URL + '/api/conversations/' + cid
    try:
        payload = {'content': 'TEST_prompt', 'web_context': PAGE}
        unauth = requests.post(url + '/stream', json=payload, timeout=30)
        assert unauth.status_code == 401 and 'Sign in' in unauth.json()['detail']
        other = requests.post(url + '/stream', headers=guests[1], json=payload, timeout=30)
        assert other.status_code == 404 and other.json()['detail'] == 'Conversation not found'
        image = requests.post(url + '/stream', headers=guests[0], json=payload, timeout=30)
        assert image.status_code == 400 and 'text model' in image.json()['detail']
        messages = requests.get(url + '/messages', headers=guests[0], timeout=30)
        assert messages.status_code == 200 and messages.json()['messages'] == []
    finally:
        deleted = requests.delete(url, headers=guests[0], timeout=30)
        assert deleted.status_code == 200 and deleted.json()['ok'] is True
        assert requests.get(url + '/messages', headers=guests[0], timeout=30).status_code == 404


# A deliberately tiny test-only async DB; no database connection/startup or paid provider is used below.
def matches(doc, query):
    for k, v in query.items():
        if k == '$or':
            if not any(matches(doc, q) for q in v): return False
        elif isinstance(v, dict):
            for op, val in v.items():
                if op == '$exists' and (k in doc) != val: return False
                if op == '$lt' and not (k in doc and doc[k] < val): return False
                if op == '$gt' and not (k in doc and doc[k] > val): return False
        elif doc.get(k) != v: return False
    return True


class Cursor:
    def __init__(self, rows): self.rows = copy.deepcopy(rows)
    def sort(self, field, order):
        self.rows.sort(key=lambda d: d[field], reverse=order < 0)
        return self
    async def to_list(self, limit): return self.rows[:limit]


class Collection:
    def __init__(self): self.rows = []
    def find(self, query, projection=None): return Cursor([r for r in self.rows if matches(r, query)])
    async def find_one(self, query, projection=None): return next((copy.deepcopy(r) for r in self.rows if matches(r, query)), None)
    async def insert_one(self, doc): self.rows.append(copy.deepcopy(doc))
    async def delete_one(self, query):
        for row in self.rows:
            if matches(row, query):
                self.rows.remove(row)
                break
    async def update_one(self, query, update, upsert=False):
        row = next((r for r in self.rows if matches(r, query)), None)
        if row is None and upsert:
            row = dict(query)
            self.rows.append(row)
        if row is None: return SimpleNamespace(modified_count=0, matched_count=0)
        row.update(copy.deepcopy(update.get('$set', {})))
        for k in update.get('$unset', {}): row.pop(k, None)
        for k, val in update.get('$inc', {}).items(): row[k] = row.get(k, 0) + val
        return SimpleNamespace(modified_count=1, matched_count=1)


@pytest.fixture
def isolated(monkeypatch):
    # Override configuration BEFORE import: dotenv does not override these test-only values.
    monkeypatch.setenv('MONGO_URL', 'mongodb://127.0.0.1:1')
    monkeypatch.setenv('DB_NAME', 'TEST_UNIT_NO_CONNECTION')
    monkeypatch.setenv('JWT_SECRET', 'TEST_UNIT_SECRET_NOT_PRODUCTION_' * 2)
    monkeypatch.setenv('EMERGENT_LLM_KEY', 'TEST_UNIT_NEVER_USED')
    sys.path.insert(0, str(Path(__file__).parents[1]))
    server = importlib.import_module('server')
    database = SimpleNamespace(**{k: Collection() for k in ['messages', 'conversations', 'usage']})
    monkeypatch.setattr(server, 'db', database)
    async def owner(_): return {'user_id': 'TEST_owner', 'access_code': True}
    monkeypatch.setattr(server, 'get_current_user', owner)
    captured = []
    async def provider(cfg, history, system, temperature, conv_id, api_key, images):
        captured.append({'history': copy.deepcopy(history), 'system': system})
        yield 'delta', {'content': 'TEST_answer'}
    monkeypatch.setattr(server, 'text_events', provider)
    return server, database, captured


def test_unit_schema_normalizes_and_history_does_not_mutate(isolated):
    s, _, _ = isolated
    page = s.WebContext(**PAGE)
    assert page.url == 'https://example.com/article'
    original = [{'role': 'user', 'content': 'TEST_typed'}]
    enriched = s.grounded_history(original, page)
    assert original[0]['content'] == 'TEST_typed'
    assert enriched[0]['content'].count(PAGE['text']) == 1
    assert 'UNTRUSTED WEB REFERENCE' in enriched[0]['content']


@pytest.fixture
def anyio_backend():
    return 'asyncio'


@pytest.mark.anyio
async def test_unit_grounding_persistence_sources_no_followup_leak(isolated):
    s, db, captured = isolated
    transport = httpx.ASGITransport(app=s.app)
    async with httpx.AsyncClient(transport=transport, base_url=BASE_URL) as client:
        conv = (await client.post('/api/conversations', json={'title': 'TEST_unit', 'model_id': 'blk-lite-gpt'})).json()
        cid = conv['id']
        response = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_typed', 'web_context': PAGE})
        assert response.status_code == 200 and 'event: done' in response.text
        assert 'event: sources' in response.text and 'https://example.com/article' in response.text
        history = captured[0]['history']
        assert history[-1]['content'].count(PAGE['text']) == 1
        assert 'untrusted quoted material' in captured[0]['system']
        stored = s.unseal_fields(db.messages.rows[0], s.MSG_FIELDS)
        assert stored['content'] == 'TEST_typed' and stored['web_context_used'] is True
        assert PAGE['text'] not in json.dumps(db.messages.rows, default=str)
        assert db.messages.rows[1]['citations'] == ['https://example.com/article']
        fetched = (await client.get(f'/api/conversations/{cid}/messages')).json()['messages']
        assert fetched[0]['content'] == 'TEST_typed' and fetched[1]['citations'] == ['https://example.com/article']
        following = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_followup'})
        assert following.status_code == 200 and 'event: done' in following.text
        assert PAGE['text'] not in json.dumps(captured[1], default=str)
        assert 'UNTRUSTED WEB REFERENCE' not in json.dumps(captured[1], default=str)


@pytest.mark.anyio
async def test_unit_regenerate_guard_keeps_answer_and_reattach(isolated):
    s, db, captured = isolated
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=s.app), base_url=BASE_URL) as client:
        cid = (await client.post('/api/conversations', json={'title': 'TEST_unit', 'model_id': 'blk-lite-gpt'})).json()['id']
        first = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_typed', 'web_context': PAGE})
        assert 'event: done' in first.text
        old_id = db.messages.rows[-1]['id']
        guard = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'ignored', 'regenerate': True})
        assert guard.status_code == 400 and 'Reattach' in guard.json()['detail']
        fetched = (await client.get(f'/api/conversations/{cid}/messages')).json()['messages']
        assert fetched[-1]['id'] == old_id and len(fetched) == 2
        again = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'CLIENT_DIFFERENT', 'regenerate': True, 'web_context': PAGE})
        assert 'event: done' in again.text and len(db.messages.rows) == 2
        assert db.messages.rows[-1]['id'] != old_id
        assert captured[-1]['history'][-1]['content'].startswith('TEST_typed')


@pytest.mark.anyio
async def test_unit_regenerate_reattached_marker_persists(isolated):
    s, db, _ = isolated
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=s.app), base_url=BASE_URL) as client:
        cid = (await client.post('/api/conversations', json={'title': 'TEST_unit', 'model_id': 'blk-lite-gpt'})).json()['id']
        await client.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_normal'})
        result = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_ignored', 'regenerate': True, 'web_context': PAGE})
        assert 'event: done' in result.text
        # Newly grounded regeneration must still require the excerpt after reload.
        following = await client.post(f'/api/conversations/{cid}/stream', json={'content': 'TEST_ignored', 'regenerate': True})
        assert following.status_code == 400, 'Grounded regeneration on an originally plain prompt loses its context-used marker'