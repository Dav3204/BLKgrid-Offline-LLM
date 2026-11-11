import ast
import json
source=open('/app/tests/ui_byok_iteration4.py').read()
prefix=source.split('try:\n    await visible')[0]
flow="""try:
    session=json.load(open('/app/tests/.ui_session4.json')); ids.append(session['user_id'])
    await page.evaluate('(token)=>localStorage.setItem("session_token",token)',session['session_token'])
    response=await page.request.put(base+'/api/provider-keys/perplexity',headers={'Authorization':'Bearer '+session['session_token']},data={'api_key':'TEST_FAKE_CACHE_ISOLATION_4444'})
    assert response.status==200
    await page.goto(base+'/models'); await visible('model-row-sonar')
    assert await page.get_by_test_id('model-row-sonar').get_attribute('aria-disabled')!='true'
    print('PASS owner Sonar enabled before switching accounts')
    await tap('tab-settings'); await visible('settings-screen'); await tap('sign-out-button'); await visible('signout-sheet'); await tap('confirm-signout-button')
    await visible('continue-as-guest-button')
    async with page.expect_response(lambda r:'/api/auth/dev' in r.url) as result:
        await tap('continue-as-guest-button')
    other=await (await result.value).json(); ids.append(other['user_id'])
    await visible('chats-cloud-locked'); await tap('tab-models'); await visible('model-row-sonar')
    await disabled('model-row-sonar'); await disabled('model-row-gpt-5.4-mini')
    await tap('tab-settings'); await tap('settings-cloud-keys-button'); await visible('key-status-perplexity')
    assert 'No key' in await page.get_by_test_id('key-status-perplexity').inner_text()
    print('PASS sign-out/sign-in cache isolation: prior enabled provider disabled for other account')
    await page.set_viewport_size({'width':320,'height':844}); await page.emulate_media(color_scheme='dark')
    await page.wait_for_timeout(300)
    await page.screenshot(path='/tmp/iteration4_keys_dark320.jpeg',quality=40,full_page=False)
    await tap('provider-key-perplexity'); await visible('provider-key-sheet'); await page.wait_for_timeout(400)
    await page.screenshot(path='/tmp/iteration4_key_sheet_dark320.jpeg',quality=40,full_page=False)
    box=await page.get_by_test_id('save-provider-key').bounding_box()
    assert box['y']+box['height']<=844
    print('PASS dark 320 key sheet fits; settled screenshot captured')
    print('Console errors:',console_errors)
except Exception as e:
    print('FAIL isolation flow:',str(e))
finally:
    with open('/app/test_reports/ui_created_ids4.json','w') as f: json.dump(ids,f)
    print('TEST_UI_EXACT_USER_IDS',json.dumps(ids))
"""
ns=dict(globals()); ns.update(locals()); ns['page']=page
await eval(compile(prefix+flow,'ui_isolation_iteration4.py','exec',flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT),ns,ns)