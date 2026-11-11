import ast
import json
source=open('/app/tests/ui_byok_iteration4.py').read()
prefix=source.split('try:\n    await visible')[0]
remainder=source.split('    # Known product defect:')[1]
remainder='    # Known product defect:'+remainder
session=json.load(open('/app/tests/.ui_session4.json'))
await page.evaluate('(token)=>localStorage.setItem("session_token",token)',session['session_token'])
ns=dict(globals()); ns.update(locals()); ns['page']=page
await eval(compile(prefix+'ids.append(session["user_id"])\ntry:\n'+remainder,'ui_continue_iteration4.py','exec',flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT),ns,ns)
with open('/app/test_reports/ui_created_ids4.json','w') as f: json.dump(ns['ids'],f)