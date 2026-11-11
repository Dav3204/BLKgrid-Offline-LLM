import json
import struct

await page.set_viewport_size({'width':390,'height':844})
base = page.url.split('/')[0] + '//' + page.url.split('/')[2]
ids = []
requests_seen = []
console_errors = []
page.on('request',lambda r: requests_seen.append(r.url) if '/api/' in r.url else None)
page.on('console',lambda m: console_errors.append(m.text) if m.type == 'error' else None)

async def tap(tid):
    await page.get_by_test_id(tid).scroll_into_view_if_needed()
    await page.wait_for_function('(id)=>{const e=document.querySelector(`[data-testid="${id}"]`); if(!e)return false;const r=e.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight && r.width>0}',arg=tid,timeout=10000)
    await page.get_by_test_id(tid).click(force=True)

async def visible(tid):
    await page.get_by_test_id(tid).wait_for(state='visible',timeout=15000)

async def disabled(tid):
    assert await page.get_by_test_id(tid).get_attribute('aria-disabled') == 'true',tid

try:
    await visible('login-screen')
    values=[]; boxes=[]
    for i in range(48):
        values.append(await page.get_by_test_id('login-rotating-text').inner_text())
        boxes.append(await page.get_by_test_id('login-title').bounding_box())
        await page.wait_for_timeout(100)
    assert len(set(values))>8 and any(len(values[i])<len(values[i-1]) for i in range(1,len(values)))
    assert max(b['height'] for b in boxes)==min(b['height'] for b in boxes)
    print('PASS login deletes/types with stable title height')
    await page.emulate_media(reduced_motion='reduce',color_scheme='dark')
    await page.wait_for_timeout(300)
    a=await page.get_by_test_id('login-rotating-text').inner_text()
    await page.wait_for_timeout(2300)
    assert a==await page.get_by_test_id('login-rotating-text').inner_text()
    await page.set_viewport_size({'width':320,'height':844})
    await page.screenshot(path='/tmp/iteration4_login_dark320.jpeg',quality=40,full_page=False)
    print('PASS reduced motion stable; dark 320 login captured')
    await page.set_viewport_size({'width':390,'height':844})
    await page.emulate_media(color_scheme='light')
    async with page.expect_response(lambda r:'/api/auth/dev' in r.url) as result:
        await tap('continue-as-guest-button')
    account=await (await result.value).json(); ids.append(account['user_id'])
    await visible('chats-cloud-locked'); await disabled('new-chat-fab')
    await page.screenshot(path='/tmp/iteration4_chats_locked.jpeg',quality=40,full_page=False)
    print('PASS no-key new chat locked with setup actions')
    await tap('tab-models'); await visible('model-row-sonar')
    for model in ['gpt-5.4-mini','gpt-5.4','gemini-flash','claude-sonnet','sonar']:
        await disabled('model-row-'+model)
    await tap('model-segments-2'); await disabled('model-row-nano-banana'); await disabled('model-row-nano-banana-pro')
    print('PASS all cloud and image rows disabled')
    await tap('tab-settings'); await visible('settings-screen'); await tap('settings-cloud-keys-button')
    await visible('provider-key-openai'); await tap('provider-key-openai'); await visible('provider-api-key-input')
    assert await page.get_by_test_id('provider-api-key-input').get_attribute('type')=='password'
    await page.get_by_test_id('provider-api-key-input').fill('short'); await disabled('save-provider-key')
    await page.get_by_test_id('provider-api-key-input').fill('TEST_FAKE_PROVIDER_KEY_4444')
    await tap('save-provider-key'); await visible('key-save-error')
    assert 'rejected' in await page.get_by_test_id('key-save-error').inner_text()
    print('PASS input masked; short-key disabled; real invalid OpenAI rejection shown')
    await tap('provider-key-sheet-close'); await tap('provider-key-perplexity'); await visible('provider-api-key-input')
    await page.get_by_test_id('provider-api-key-input').fill('TEST_FAKE_PERPLEXITY_KEY_4444')
    await tap('save-provider-key'); await visible('keys-success')
    assert 'Saved, not checked' in await page.get_by_test_id('key-status-perplexity').inner_text()
    await page.reload(); await visible('key-status-perplexity')
    assert '4444' in await page.get_by_test_id('key-status-perplexity').inner_text()
    print('PASS Perplexity unverified save and reload persistence, no generation')
    # Known product defect: root Keys reload has no back stack. Continue via direct Models route.
    await page.goto(base+'/models'); await tap('model-segments-0'); await visible('model-row-sonar')
    assert await page.get_by_test_id('model-row-sonar').get_attribute('aria-disabled')!='true'
    await disabled('model-row-gpt-5.4-mini'); await tap('model-row-sonar')
    await tap('tab-chats'); await tap('new-chat-fab'); await visible('chat-screen')
    cloud_url=page.url
    print('PASS only matching provider unlocks; cloud chat created without generation')
    await tap('chat-back-button'); await tap('tab-settings'); await tap('settings-cloud-keys-button')
    await visible('provider-key-perplexity'); await tap('provider-key-perplexity'); await tap('remove-provider-key'); await visible('remove-key-warning')
    await tap('provider-key-sheet-close'); await visible('key-status-perplexity')
    assert '4444' in await page.get_by_test_id('key-status-perplexity').inner_text()
    await tap('provider-key-perplexity'); await tap('remove-provider-key'); await tap('confirm-remove-key'); await visible('keys-success')
    assert 'No key' in await page.get_by_test_id('key-status-perplexity').inner_text()
    await page.goto(cloud_url); await visible('chat-key-required'); await page.get_by_test_id('chat-input').fill('TEST_never_send')
    await disabled('chat-send-button')
    await page.screenshot(path='/tmp/iteration4_existing_chat_locked.jpeg',quality=40,full_page=False)
    print('PASS removal cancel/confirm; existing cloud chat readable/send locked')
    await tap('chat-model-picker-button'); await visible('chat-model-sheet')
    await disabled('chat-select-model-sonar'); await tap('chat-model-sheet-close')
    await tap('chat-back-button'); await tap('tab-models'); await tap('model-segments-0'); await disabled('model-row-sonar')
    print('PASS key removal refreshes model catalogue and chat picker')
    await tap('tab-settings'); await tap('sign-out-button'); await visible('confirm-signout-button'); await tap('confirm-signout-button')
    await visible('continue-as-guest-button')
    async with page.expect_response(lambda r:'/api/auth/dev' in r.url) as result:
        await tap('continue-as-guest-button')
    other=await (await result.value).json(); ids.append(other['user_id'])
    await visible('chats-cloud-locked'); await tap('tab-models'); await tap('model-segments-0'); await disabled('model-row-sonar')
    await tap('tab-settings'); await tap('settings-cloud-keys-button'); await visible('key-status-perplexity')
    assert 'No key' in await page.get_by_test_id('key-status-perplexity').inner_text()
    print('PASS account switch does not leak key status/model enabled flags')
    await tap('keys-back-button'); await tap('switch-offline-mode'); await visible('settings-screen')
    requests_seen.clear()
    await tap('settings-cloud-keys-button'); await visible('keys-signin-required')
    await page.reload(); await visible('keys-signin-required')
    assert not requests_seen,requests_seen
    print('PASS local-only keys explanation and reload: zero API calls')
    await tap('keys-back-button'); await tap('tab-models'); await visible('import-model-button')
    assert await page.get_by_test_id('model-segments-1').get_attribute('aria-selected')=='true'
    await page.reload(); await visible('import-model-button')
    assert await page.get_by_test_id('model-segments-1').get_attribute('aria-selected')=='true'
    assert not requests_seen,requests_seen
    print('PASS offline hydration no API traffic and initial On Device tab')
    header=b'GGUF'+struct.pack('<IQQ',3,0,0)
    for name in ['TEST_First.gguf','TEST_Second.gguf']:
        async with page.expect_file_chooser() as chooser:
            await tap('import-model-button')
        await (await chooser.value).set_files({'name':name,'mimeType':'application/octet-stream','buffer':header})
        await visible('model-feedback')
        assert 'imported' in await page.get_by_test_id('model-feedback').inner_text()
    modelids=await page.locator('[data-testid^="manage-model-local-model-"]').evaluate_all('(els)=>els.map(e=>e.dataset.testid.replace("manage-model-",""))')
    assert len(modelids)==2,modelids
    await tap('manage-model-'+modelids[0]); await visible('rename-model-input')
    await page.get_by_test_id('rename-model-input').fill('TEST_Renamed'); await tap('save-model-name')
    await page.reload(); await visible('local-model-name-'+modelids[0])
    assert await page.get_by_test_id('local-model-name-'+modelids[0]).inner_text()=='TEST_Renamed'
    print('PASS actual GGUF file chooser import, rename/reload persistence (header-only test files)')
    await tap('local-model-'+modelids[0]); await tap('tab-chats'); await tap('new-chat-fab'); await visible('chat-offline-unavailable')
    local_url=page.url
    await page.get_by_test_id('chat-input').fill('TEST_never_generate'); await disabled('chat-send-button')
    await tap('chat-model-picker-button'); await visible('chat-model-sheet'); await page.wait_for_timeout(200)
    await tap('chat-select-model-'+modelids[1]); await page.get_by_test_id('chat-model-sheet').wait_for(state='hidden')
    await page.reload(); await visible('chat-model-name')
    assert await page.get_by_test_id('chat-model-name').inner_text()=='TEST_Second'
    print('PASS local chat key-free; unavailable browser runtime honest; immediate model persistence')
    await page.emulate_media(color_scheme='dark'); await page.set_viewport_size({'width':320,'height':844})
    await page.wait_for_timeout(300)
    await page.screenshot(path='/tmp/iteration4_local_chat_dark320.jpeg',quality=40,full_page=False)
    await tap('delete-chat-button'); await visible('delete-chat-sheet'); await tap('delete-chat-sheet-close')
    await visible('chat-screen'); await tap('delete-chat-button'); await tap('confirm-delete-chat'); await visible('chats-screen')
    await tap('tab-models'); await visible('import-model-button')
    for mid in modelids:
        await tap('manage-model-'+mid); await visible('delete-model-button'); await tap('delete-model-button'); await visible('confirm-delete-model')
        if mid==modelids[0]:
            await tap('manage-model-sheet-close'); await visible('local-model-name-'+mid)
            await tap('manage-model-'+mid); await tap('delete-model-button')
        await tap('confirm-delete-model'); await page.get_by_test_id('local-model-name-'+mid).wait_for(state='hidden')
    await page.reload(); await visible('import-model-button')
    assert await page.locator('[data-testid^="manage-model-local-model-"]').count()==0
    assert not requests_seen,requests_seen
    assert not any('Unexpected text node' in e for e in console_errors),console_errors
    print('PASS delete cancel/confirm/persistence, no RN raw-text error, entire offline flow zero API')
    print('Console errors:',console_errors)
except Exception as e:
    print('FAIL UI flow:',str(e))
    await page.screenshot(path='/tmp/iteration4_failure.jpeg',quality=40,full_page=False)
finally:
    print('TEST_UI_EXACT_USER_IDS',json.dumps(ids))
    error_text = await page.evaluate("""() => {
    const errorElements = Array.from(document.querySelectorAll('.error, [class*="error"], [id*="error"]'));
    return errorElements.map(el => el.textContent).join(", ");
    }""")
    print(f'Found error message: {error_text}' if error_text else 'No error messages found on the page')