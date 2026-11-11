import ast
source=open('/app/tests/ui_byok_iteration4.py').read()
prefix=source.split('try:\n    await visible')[0]
tail=source.split("    header=b'GGUF'")[1]
tail="    header=b'GGUF'"+tail
start="""try:
    await visible('offline-entry-button')
    requests_seen.clear()
    await tap('offline-entry-button'); await visible('chats-screen')
    await tap('tab-settings'); await tap('settings-cloud-keys-button'); await visible('keys-signin-required')
    await page.reload(); await visible('keys-signin-required')
    assert not requests_seen,requests_seen
    print('PASS offline Keys sign-in explanation and reload zero API')
    await page.goto(base+'/models'); await visible('import-model-button')
    assert not await page.get_by_test_id('cloud-section-title').is_visible()
    await page.reload(); await visible('import-model-button')
    assert not requests_seen,requests_seen
    print('PASS offline hydration initial On Device and zero API')
"""
ns=dict(globals()); ns.update(locals()); ns['page']=page
await eval(compile(prefix+start+tail,'ui_offline_iteration4.py','exec',flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT),ns,ns)