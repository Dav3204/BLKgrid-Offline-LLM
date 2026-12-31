"""Public-preview browser/cloud disclosure, attachment entry, and short-screen sheet layout. No model sends."""
from pathlib import Path
from dotenv import dotenv_values


async def run(page):
    guest = None
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    base = dotenv_values('/app/frontend/.env')['EXPO_PUBLIC_BACKEND_URL'].rstrip('/')
    try:
        await page.set_viewport_size({'width': 390, 'height': 844})
        await page.wait_for_timeout(3000)
        await page.get_by_test_id('intro-skip').click(force=True)
        await page.get_by_test_id('age-adult').click(force=True)
        await page.get_by_test_id('terms-checkbox').click(force=True)
        await page.get_by_test_id('terms-agree').click(force=True)
        async with page.expect_response('**/api/auth/dev') as response:
            await page.get_by_test_id('continue-as-guest-button').click(force=True)
        guest = await (await response.value).json()
        with open('/app/memory/test_credentials.md', 'a') as f:
            f.write('\n- Iteration12 UI guest ID: ' + guest['user_id'] + '; temporary session not recorded.\n')
        await page.wait_for_timeout(700)
        if await page.get_by_test_id('onboarding-skip').is_visible():
            await page.get_by_test_id('onboarding-skip').click(force=True)
        await page.get_by_test_id('chat-screen').wait_for()
        await page.wait_for_timeout(700)
        await page.get_by_test_id('chat-attach-button').click(force=True)
        await page.wait_for_timeout(300)
        await page.get_by_test_id('attach-web').click(force=True)
        await page.get_by_test_id('browser-home-title').wait_for()
        await page.wait_for_timeout(700)
        print('PASS attachment sheet Web page opens browser')
        await page.set_viewport_size({'width': 320, 'height': 568})
        await page.get_by_test_id('browser-paste-without-page').click(force=True)
        await page.wait_for_timeout(700)
        text = await page.get_by_test_id('browser-excerpt-disclosure').inner_text()
        assert 'selected AI provider' in text
        print('PASS cloud disclosure', text)
        bounds = await page.get_by_test_id('browser-excerpt-sheet').bounding_box()
        confirm = await page.get_by_test_id('browser-excerpt-confirm').bounding_box()
        cancel = await page.get_by_test_id('browser-excerpt-cancel').bounding_box()
        print('SHORT320 SHEET', bounds, 'CONFIRM', confirm, 'CANCEL', cancel)
        print('FAIL sheet actions extend below viewport' if cancel['y'] + cancel['height'] > 568 else 'PASS actions inside viewport')
        await page.screenshot(path='/app/test_reports/screenshots/browser12_short320.jpeg', quality=40, full_page=False)
        await page.set_viewport_size({'width': 390, 'height': 844})
        await page.get_by_test_id('browser-excerpt-cancel').click(force=True)
        await page.get_by_test_id('browser-close').click(force=True)
        await page.wait_for_timeout(700)
        assert await page.get_by_test_id('chat-screen').is_visible()
        print('PASS cancel review returns without auto send')
        error_text = await page.evaluate('''() => { const errorElements = Array.from(document.querySelectorAll('.error, [class*="error"], [id*="error"]')); return errorElements.map(el => el.textContent).join(", "); }''')
        print('Found error message: ' + error_text if error_text else 'No error messages found on the page')
    except Exception as e:
        print('FAIL short-screen browser test', repr(e))
    finally:
        print('PAGE_ERRORS', errors)
        if guest:
            result = await page.request.post(base + '/api/account/delete', headers={'Authorization': 'Bearer ' + guest['session_token']}, data={})
            assert result.status == 200 and (await result.json())['deleted'] is True
            with open('/app/memory/test_credentials.md', 'a') as f:
                f.write('\n- Iteration12 exact-ID UI cleanup completed: ' + guest['user_id'] + '.\n')
            print('PASS exact-ID guest cleanup')