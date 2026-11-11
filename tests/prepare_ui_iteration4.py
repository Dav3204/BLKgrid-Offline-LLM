"""Capture only this run's exact test identities; clean them with --cleanup."""
import json
import os
import sys
from dotenv import load_dotenv
from pymongo import MongoClient
load_dotenv('/app/backend/.env')
ids=['30f22072-b283-492f-9a58-dcd381832371','daa3f751-4026-45b2-a688-396dfcff06f3']
client=MongoClient(os.environ['MONGO_URL']); db=client[os.environ['DB_NAME']]
if '--cleanup' in sys.argv:
    if os.path.exists('/app/test_reports/ui_created_ids4.json'):
        ids += json.load(open('/app/test_reports/ui_created_ids4.json'))
    for uid in set(ids):
        for c in db.conversations.find({'user_id':uid}):
            db.messages.delete_many({'conversation_id':c['id']})
            db.conversations.delete_one({'id':c['id'],'user_id':uid})
        for collection in ['provider_keys','key_attempts','sessions']:
            db[collection].delete_many({'user_id':uid})
        db.users.delete_one({'user_id':uid})
    if os.path.exists('/app/tests/.ui_session4.json'): os.remove('/app/tests/.ui_session4.json')
    print('Cleaned exact test user IDs:',sorted(set(ids)))
else:
    session=db.sessions.find_one({'user_id':ids[-1]},{'_id':0,'session_token':1,'user_id':1})
    with open('/app/tests/.ui_session4.json','w') as f: json.dump(session,f)
    with open('/app/memory/test_credentials.md','a') as f:
        for uid in ids: f.write('\n- Iteration 4 UI identity `'+uid+'`; temporary Guest for BYOK browser tests; token not recorded.\n')
    print('Prepared continuation session without printing its token')
client.close()