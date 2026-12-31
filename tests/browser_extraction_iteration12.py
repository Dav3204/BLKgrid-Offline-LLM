"""Isolated DOM checks of the exact generated extraction script; NOT native WebView proof."""
import json
from pathlib import Path


async def run(page):
    try:
        dom = await page.context.new_page()
        await dom.set_viewport_size({'width': 390, 'height': 844})
        extraction = json.loads(Path('/app/test_reports/extraction_script12.json').read_text())
        await dom.set_content('''<title>TEST_article</title><article><p>PUBLIC_ARTICLE</p><input value="INPUT_SECRET"><textarea>TEXTAREA_SECRET</textarea><form>FORM_SECRET</form><div contenteditable>EDITABLE_SECRET</div><p hidden>HIDDEN_SECRET</p><div aria-hidden="true"><p>ARIA_SECRET</p></div><p style="display:none">DISPLAY_SECRET</p><p style="opacity:0">OPACITY_DIRECT_SECRET</p><div style="opacity:0"><p>OPACITY_ANCESTOR_SECRET</p></div><iframe srcdoc="FRAME_SECRET"></iframe><p>END_PUBLIC</p></article>''')
        await dom.evaluate('window.__messages=[];window.ReactNativeWebView={postMessage:s=>window.__messages.push(JSON.parse(s))}')
        assert await dom.evaluate('window.__messages.length') == 0
        print('PASS no extraction before explicit script execution')
        await dom.evaluate(extraction)
        result = await dom.evaluate('window.__messages[0]')
        print('EXTRACTION RESULT', result)
        assert result['requestId'] == 'TEST_EXPLICIT_NONCE' and result['type'] == 'page-excerpt'
        for secret in ['INPUT_SECRET', 'TEXTAREA_SECRET', 'FORM_SECRET', 'EDITABLE_SECRET', 'HIDDEN_SECRET', 'ARIA_SECRET', 'DISPLAY_SECRET', 'OPACITY_DIRECT_SECRET', 'FRAME_SECRET']:
            assert secret not in result['text'], secret
        print('PASS nonce, input/textarea/form/editable/hidden/frame exclusions')
        print('FAIL hidden ancestor-opacity text leaked' if 'OPACITY_ANCESTOR_SECRET' in result['text'] else 'PASS hidden ancestor-opacity excluded')
        for field in ['<input type="password" value="PASSWORD_SECRET">', '<input autocomplete="one-time-code" value="OTP_SECRET">']:
            await dom.set_content('<article>PUBLIC_TEXT' + field + '</article>')
            await dom.evaluate('window.__messages=[];window.ReactNativeWebView={postMessage:s=>window.__messages.push(JSON.parse(s))}')
            await dom.evaluate(extraction)
            blocked = await dom.evaluate('window.__messages[0]')
            assert blocked['blocked'] is True and blocked['text'] == ''
        print('PASS password/OTP pages blocked')
        await dom.set_content('<article><p>' + 'L' * 5000 + '</p></article>')
        await dom.evaluate('window.__messages=[];window.ReactNativeWebView={postMessage:s=>window.__messages.push(JSON.parse(s))}')
        await dom.evaluate(extraction)
        assert await dom.evaluate('window.__messages[0].text.length') == 4000
        print('PASS extraction4000 cap; isolated DOM only, not native device verification')
        Path('/app/test_reports/extraction_dom12.json').write_text(json.dumps({'result': result, 'password_otp_blocked': True, 'cap4000': True, 'native_verified': False}, indent=2))
        await dom.close()
    except Exception as e:
        print('FAIL extraction test', repr(e))