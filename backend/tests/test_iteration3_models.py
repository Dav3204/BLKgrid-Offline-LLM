"""Iteration 3: immediate model PATCH persistence/ownership/lease and real Sonnet/Gemini."""
import asyncio
import os
from pathlib import Path

import pytest
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from test_private_intelligence import call, events


@pytest.fixture(scope='module')
def accounts():
    identities = []
    for name in ['TEST_API_owner_iteration3', 'TEST_API_other_iteration3']:
        r = call('POST', '/auth/dev', json={'name': name})
        if r.status_code != 200:
            pytest.skip('Guest auth unavailable')
        identity = r.json()
        identities.append(identity)
        with open('/app/memory/test_credentials.md', 'a') as f:
            f.write(f"\n- Iteration 3 API identity `{identity['user_id']}` ({name}); temporary token not recorded.\n")
    yield identities
    async def cleanup():
        load_dotenv('/app/backend/.env')
        client = AsyncIOMotorClient(os.environ['MONGO_URL'])
        db = client[os.environ['DB_NAME']]
        for a in identities:
            await db.sessions.delete_many({'user_id': a['user_id']})
            await db.users.delete_one({'user_id': a['user_id']})
        client.close()
    asyncio.run(cleanup())


@pytest.fixture
def conv(accounts):
    r = call('POST', '/conversations', accounts[0], json={'title': 'TEST_Model_iteration3'})
    assert r.status_code == 200, r.text
    data = r.json()
    yield data
    call('DELETE', f"/conversations/{data['id']}", accounts[0])
    assert call('GET', f"/conversations/{data['id']}/messages", accounts[0]).status_code == 404


def saved(conv, accounts):
    r = call('GET', f"/conversations/{conv['id']}/messages", accounts[0])
    assert r.status_code == 200
    return r.json()


def test_health_and_catalog():
    assert call('GET', '/health').json() == {'status': 'ok'}
    models = {m['id']: m for m in call('GET', '/models').json()['models']}
    assert models['claude-sonnet']['name'] == 'Claude Sonnet 4.6'
    assert models['gemini-flash']['available'] is True
    assert models['sonar']['available'] is False


def test_patch_owner_immediate_persistence(conv, accounts):
    r = call('PATCH', f"/conversations/{conv['id']}/model", accounts[0], json={'model_id': 'gemini-flash'})
    assert r.status_code == 200 and r.json()['model_id'] == 'gemini-flash', r.text
    data = saved(conv, accounts)
    assert data['conversation']['model_id'] == 'gemini-flash' and data['messages'] == []


def test_patch_other_denied(conv, accounts):
    r = call('PATCH', f"/conversations/{conv['id']}/model", accounts[1], json={'model_id': 'gemini-flash'})
    assert r.status_code == 404 and r.json()['detail'] == 'Conversation not found'
    assert saved(conv, accounts)['conversation']['model_id'] == 'gpt-5.4-mini'


@pytest.mark.parametrize('model,status,detail', [('local-model-TEST',400,'device'),('sonar',503,'Perplexity'),('',422,None)])
def test_patch_rejections(conv, accounts, model, status, detail):
    r = call('PATCH', f"/conversations/{conv['id']}/model", accounts[0], json={'model_id': model})
    assert r.status_code == status, r.text
    assert detail in r.json()['detail'] if detail else isinstance(r.json()['detail'], list)
    assert saved(conv, accounts)['conversation']['model_id'] == 'gpt-5.4-mini'


def test_patch_alias(conv, accounts):
    r = call('PATCH', f"/conversations/{conv['id']}/model", accounts[0], json={'model_id': 'claude-haiku'})
    assert r.status_code == 200 and r.json()['model_id'] == 'claude-sonnet'
    assert saved(conv, accounts)['conversation']['model_id'] == 'claude-sonnet'


def test_patch_busy_denied(conv, accounts):
    with call('POST', f"/conversations/{conv['id']}/stream", accounts[0], json={'content': 'TEST_Write 300 words on oceans.'}, stream=True) as r:
        assert r.status_code == 200
        iterator = r.iter_lines(decode_unicode=True)
        assert next(iterator) == 'event: meta'
        patch = call('PATCH', f"/conversations/{conv['id']}/model", accounts[0], json={'model_id': 'gemini-flash'})
        assert patch.status_code == 409 and 'current reply' in patch.json()['detail'], patch.text
        raw = '\n'.join(iterator)
        assert 'event: done' in raw and 'event: error' not in raw
    assert saved(conv, accounts)['conversation']['model_id'] == 'gpt-5.4-mini'


@pytest.mark.parametrize('model', ['claude-sonnet','gemini-flash'])
def test_real_supported_text(conv, accounts, model):
    with call('POST', f"/conversations/{conv['id']}/stream", accounts[0], json={'content': 'TEST_Reply with exactly HELLO REAL WORLD.', 'model_id': model}, stream=True) as r:
        assert r.status_code == 200
        result = events(r)
    assert result[-1][0] == 'done', result
    assert 'HELLO REAL WORLD' in result[-1][1]['content'], result
    data = saved(conv, accounts)
    assert data['conversation']['model_id'] == model
    assert [m['role'] for m in data['messages']] == ['user','assistant']
    assert data['messages'][-1]['content'] == result[-1][1]['content']