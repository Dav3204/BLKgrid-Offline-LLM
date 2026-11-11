"""BYOK gates/lifecycle live; verification/encryption ASGI checks use test-only stubs, never generation."""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv('/app/frontend/.env')
load_dotenv('/app/backend/.env')
BASE = os.environ['EXPO_PUBLIC_BACKEND_URL'].rstrip('/')
sys.path.insert(0, '/app/backend')
import provider_keys as keys

FAKE = 'TEST_FAKE_NOT_A_REAL_PROVIDER_KEY_4444'

def call(method, path, account=None, **kwargs):
    headers = {'Authorization': 'Bearer ' + account['session_token']} if account else {}
    return requests.request(method, BASE + '/api' + path, headers=headers, timeout=45, **kwargs)

@pytest.fixture(scope='module')
def scope():
    client = MongoClient(os.environ['MONGO_URL'])
    db = client[os.environ['DB_NAME']]
    accounts = []
    for label in ('owner', 'other'):
        r = call('POST', '/auth/dev', json={'name': 'TEST_BYOK_iteration4_' + label})
        if r.status_code != 200:
            pytest.skip('Guest auth unavailable')
        accounts.append(r.json())
        with open('/app/memory/test_credentials.md', 'a') as f:
            f.write('\n- Iteration 4 API identity `' + r.json()['user_id'] + '`; isolated TEST_BYOK guest, token not recorded.\n')
    yield db, accounts
    for a in accounts:
        ids = [c['id'] for c in db.conversations.find({'user_id': a['user_id']})]
        for cid in ids:
            db.messages.delete_many({'conversation_id': cid})
            db.conversations.delete_one({'id': cid, 'user_id': a['user_id']})
        for collection in ('provider_keys', 'key_attempts', 'sessions'):
            db[collection].delete_many({'user_id': a['user_id']})
        db.users.delete_one({'user_id': a['user_id']})
    client.close()
    with open('/app/memory/test_credentials.md', 'a') as f:
        f.write('\n- Iteration 4 API identities and exact-ID test-owned records cleaned after pytest. No reusable credentials.\n')

def test_health_public_catalog():
    assert call('GET', '/health').json() == {'status': 'ok'}
    rows = call('GET', '/models').json()['models']
    assert len(rows) == 7 and all(not m['available'] and m['unavailable_reason'] == 'Add your API key' for m in rows)

def test_auth_protection():
    for method, path, kwargs in [('GET','/provider-keys',{}),('PUT','/provider-keys/perplexity',{'json': {'api_key': FAKE}}),('DELETE','/provider-keys/perplexity',{})]:
        r = call(method, path, **kwargs)
        assert r.status_code == 401 and 'Sign in' in r.json()['detail']

def test_new_account_gate_all_models(scope):
    db, (owner, _) = scope
    rows = call('GET','/models',owner).json()['models']
    assert all(not m['available'] for m in rows)
    for row in rows:
        r = call('POST','/conversations',owner,json={'title':'TEST_gate','model_id':row['id']})
        assert r.status_code == 403 and 'API key' in r.json()['detail']
    assert db.conversations.count_documents({'user_id':owner['user_id']}) == 0

def test_validation_redacts_input(scope):
    owner = scope[1][0]
    for invalid in ['SECRET_short', 'TEST_SECRET_invalid key 4444', 'TEST_SECRET_' + 'x'*4097]:
        r = call('PUT','/provider-keys/openai',owner,json={'api_key':invalid})
        assert r.status_code == 422 and invalid not in r.text and all('input' not in e for e in r.json()['detail'])

def test_real_bad_key_rejection(scope):
    owner = scope[1][0]
    for provider in ('openai','anthropic','gemini'):
        r = call('PUT','/provider-keys/'+provider,owner,json={'api_key':FAKE})
        assert r.status_code == 400 and 'rejected' in r.json()['detail'], (provider,r.status_code,r.text)
    assert all(not s['configured'] for s in call('GET','/provider-keys',owner).json()['providers'])

def test_perplexity_encryption_isolation_and_persistence(scope):
    db, (owner, other) = scope
    r = call('PUT','/provider-keys/perplexity',owner,json={'api_key':FAKE})
    assert r.status_code == 200 and r.json()['verified'] is False and r.json()['last_four'] == '4444' and FAKE not in r.text
    row = db.provider_keys.find_one({'user_id':owner['user_id'],'provider':'perplexity'})
    assert FAKE not in str(row) and row['encrypted_key'] and row['expires_at'] > datetime.now()
    assert call('GET','/provider-keys',owner).json()['providers'][-1]['configured'] is True
    assert all(not s['configured'] for s in call('GET','/provider-keys',other).json()['providers'])
    token = str(uuid.uuid4())
    db.sessions.insert_one({'session_token':token,'user_id':owner['user_id'],'expires_at':datetime.now(timezone.utc)+timedelta(hours=1)})
    second = {'session_token':token}
    assert call('GET','/provider-keys',second).json() == call('GET','/provider-keys',owner).json()
    models = call('GET','/models',second).json()['models']
    assert [m['id'] for m in models if m['available']] == ['sonar']

def test_patch_persistence_ownership_and_removal_history(scope):
    db, (owner, other) = scope
    r = call('POST','/conversations',owner,json={'title':'TEST_history','model_id':'sonar'})
    assert r.status_code == 200 and r.json()['model_id'] == 'sonar'
    cid = r.json()['id']
    assert call('PATCH',f'/conversations/{cid}/model',owner,json={'model_id':'sonar'}).json()['model_id'] == 'sonar'
    assert call('GET',f'/conversations/{cid}/messages',owner).json()['conversation']['model_id'] == 'sonar'
    assert call('PATCH',f'/conversations/{cid}/model',other,json={'model_id':'sonar'}).status_code == 404
    assert call('PATCH',f'/conversations/{cid}/model',owner,json={'model_id':'gpt-5.4'}).status_code == 403
    mid = str(uuid.uuid4())
    db.messages.insert_one({'id':mid,'conversation_id':cid,'role':'assistant','content':'TEST_saved_history','created_at':datetime.now(timezone.utc)})
    assert call('DELETE','/provider-keys/perplexity',owner).json() == {'ok':True}
    assert not call('GET','/provider-keys',owner).json()['providers'][-1]['configured']
    history = call('GET',f'/conversations/{cid}/messages',owner).json()
    assert history['messages'][0]['content'] == 'TEST_saved_history'
    for method, path, payload in [('PATCH',f'/conversations/{cid}/model',{'model_id':'sonar'}),('POST',f'/conversations/{cid}/stream',{'content':'TEST_do_not_generate'}),('POST','/conversations',{'model_id':'sonar'})]:
        reject = call(method,path,owner,json=payload)
        assert reject.status_code == 403 and 'API key' in reject.json()['detail']
    assert db.messages.count_documents({'conversation_id':cid}) == 1
    assert call('DELETE',f'/conversations/{cid}',owner).json() == {'ok':True}
    assert call('GET',f'/conversations/{cid}/messages',owner).status_code == 404

def test_expired_guest_key_disabled(scope):
    db, (owner, _) = scope
    db.provider_keys.update_one({'user_id':owner['user_id'],'provider':'perplexity'},{'$set':{'encrypted_key':keys.encrypt_key(owner['user_id'],'perplexity',FAKE),'expires_at':datetime.now(timezone.utc)-timedelta(seconds=1)}},upsert=True)
    assert all(not m['available'] for m in call('GET','/models',owner).json()['models'])
    r = call('POST','/conversations',owner,json={'model_id':'sonar'})
    assert r.status_code == 403 and ('expired' in r.json()['detail'] or 'API key' in r.json()['detail'])
    db.provider_keys.delete_one({'user_id':owner['user_id'],'provider':'perplexity'})

def test_cipher_bound_to_account_and_provider(scope):
    db, (owner, other) = scope
    from motor.motor_asyncio import AsyncIOMotorClient
    ciphertext = keys.encrypt_key(owner['user_id'],'openai',FAKE)
    async def check():
        mc = AsyncIOMotorClient(os.environ['MONGO_URL']); md = mc[os.environ['DB_NAME']]
        for user, provider in [(other['user_id'],'openai'),(owner['user_id'],'gemini')]:
            await md.provider_keys.update_one({'user_id':user,'provider':provider},{'$set':{'encrypted_key':ciphertext}},upsert=True)
            with pytest.raises(Exception) as error:
                await keys.read_key(md,user,provider)
            assert error.value.status_code == 503 and 'could not be read' in error.value.detail
            await md.provider_keys.delete_one({'user_id':user,'provider':provider})
        mc.close()
    asyncio.run(check())

def test_isolated_verified_save_failed_replace_keeps_key(scope,monkeypatch):
    # SIMULATED read-only verification response, isolated ASGI app; production app is not patched.
    from fastapi import FastAPI, APIRouter, HTTPException
    from motor.motor_asyncio import AsyncIOMotorClient
    db, (owner, _) = scope
    async def run():
        mc = AsyncIOMotorClient(os.environ['MONGO_URL']); md = mc[os.environ['DB_NAME']]
        api = APIRouter(prefix='/api'); app = FastAPI()
        async def user(auth): return {'user_id':owner['user_id'],'auth_provider':'guest'}
        async def verified(provider,key): return True
        monkeypatch.setattr(keys,'verify_key',verified)
        keys.register_key_routes(api,md,user); app.include_router(api)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url=BASE) as hc:
            r = await hc.put('/api/provider-keys/openai',json={'api_key':FAKE})
            assert r.status_code == 200 and r.json()['verified'] and FAKE not in r.text
            original = db.provider_keys.find_one({'user_id':owner['user_id'],'provider':'openai'})['encrypted_key']
            async def rejected(provider,key): raise HTTPException(400,'TEST_provider_rejected')
            monkeypatch.setattr(keys,'verify_key',rejected)
            assert (await hc.put('/api/provider-keys/openai',json={'api_key':FAKE+'invalid'})).status_code == 400
            assert db.provider_keys.find_one({'user_id':owner['user_id'],'provider':'openai'})['encrypted_key'] == original
            assert await keys.read_key(md,owner['user_id'],'openai') == FAKE
        mc.close()
    asyncio.run(run())
    # Live bad-key replacement must also retain the simulated saved key.
    monkeypatch.undo()
    r = call('PUT','/provider-keys/openai',owner,json={'api_key':FAKE+'bad'})
    assert r.status_code == 400 and call('GET','/provider-keys',owner).json()['providers'][0]['last_four'] == '4444'
    created = call('POST','/conversations',owner,json={'title':'TEST_patch_without_generation','model_id':'gpt-5.4-mini'})
    assert created.status_code == 200
    cid = created.json()['id']
    patched = call('PATCH',f'/conversations/{cid}/model',owner,json={'model_id':'gpt-5.4'})
    assert patched.status_code == 200 and patched.json()['model_id'] == 'gpt-5.4'
    persisted = call('GET',f'/conversations/{cid}/messages',owner).json()
    assert persisted['conversation']['model_id'] == 'gpt-5.4' and persisted['messages'] == []
    call('DELETE',f'/conversations/{cid}',owner)
    call('DELETE','/provider-keys/openai',owner)

def test_image_storage_safe_preflight(scope):
    # Encrypted fake Google fixture: never call generation if storage advertises readiness.
    db, (owner, _) = scope
    db.provider_keys.update_one({'user_id':owner['user_id'],'provider':'gemini'},{'$set':{'encrypted_key':keys.encrypt_key(owner['user_id'],'gemini',FAKE),'last_four':'4444','verified':False}},upsert=True)
    try:
        rows = call('GET','/models',owner).json()['models']
        images = [m for m in rows if m['kind']=='image']
        if any(m['available'] for m in images): pytest.skip('Storage now ready; never generate with fake key')
        assert all(m['unavailable_reason']=='Image storage unavailable' for m in images)
        r = call('POST','/conversations',owner,json={'title':'TEST_storage','model_id':'nano-banana'})
        assert r.status_code == 200
        cid = r.json()['id']
        result = call('POST',f'/conversations/{cid}/stream',owner,json={'content':'TEST_NEVER_GENERATE'})
        assert result.status_code == 503 and 'No generation request was sent' in result.json()['detail']
        assert call('GET',f'/conversations/{cid}/messages',owner).json()['messages'] == []
        call('DELETE',f'/conversations/{cid}',owner)
    finally: db.provider_keys.delete_one({'user_id':owner['user_id'],'provider':'gemini'})

def test_perplexity_verification_never_http(monkeypatch):
    def forbidden(*a,**k): raise AssertionError('Perplexity verification made HTTP request')
    monkeypatch.setattr(keys.httpx,'AsyncClient',forbidden)
    assert asyncio.run(keys.verify_key('perplexity',FAKE)) is False

def test_verification_only_readonly_model_lists(monkeypatch):
    # MOCKED responses only in this unit test; assert GET paths and matching headers.
    calls = []
    class Client:
        def __init__(self,**kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self,*args): pass
        async def get(self,url,headers):
            calls.append((url,headers)); return httpx.Response(200,json={'data':[]})
    monkeypatch.setattr(keys.httpx,'AsyncClient',Client)
    for provider in ('openai','anthropic','gemini'):
        assert asyncio.run(keys.verify_key(provider,FAKE)) is True
    assert [u for u,h in calls] == ['https://api.openai.com/v1/models','https://api.anthropic.com/v1/models','https://generativelanguage.googleapis.com/v1beta/models']
    assert calls[0][1]['Authorization']=='Bearer '+FAKE and calls[1][1]['x-api-key']==FAKE and calls[2][1]['x-goog-api-key']==FAKE

def test_branding_packaged_artwork():
    import json
    from PIL import Image
    root = Path('/app/frontend')
    expo=json.loads((root/'app.json').read_text())['expo']
    assert expo['name']=='BLKgrid' and expo['ios']['icon']=='./assets/BLKgrid.icon'
    original=json.loads((root/'assets/BLKgrid.icon/icon.json').read_text())
    assert (root/'assets/BLKgrid.icon/Assets'/original['groups'][0]['layers'][0]['image-name']).exists()
    paths=[expo['icon'],expo['android']['adaptiveIcon']['foregroundImage'],expo['web']['favicon'],expo['plugins'][1][1]['image']]
    for path in paths:
        with Image.open(root/path) as image:
            assert image.format=='PNG' and image.width>0
    for directory in ('app','src'):
        for file in (root/directory).rglob('*.tsx'):
            text=file.read_text()
            assert 'siri-glow' not in text and 'sparkles' not in text and '<Logo' not in text
    assert (root/expo['icon']).read_bytes()==(root/expo['plugins'][1][1]['image']).read_bytes()