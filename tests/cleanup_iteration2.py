"""Remove only the exact database identities recorded by this UI test run."""
import asyncio
import json
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient


async def main():
    load_dotenv('/app/backend/.env')
    ids = json.loads(Path('/app/test_reports/ui_created_ids.json').read_text())
    client = AsyncIOMotorClient(os.environ['MONGO_URL'])
    db = client[os.environ['DB_NAME']]
    for cid in ids['conversation_ids']:
        row = await db.conversations.find_one({'id': cid})
        if row and row['user_id'] in ids['user_ids']:
            await db.messages.delete_many({'conversation_id': cid})
            await db.media.update_many({'conversation_id': cid}, {'$set': {'deleted': True}})
            await db.conversations.delete_one({'id': cid, 'user_id': row['user_id']})
            print('Deleted test-owned UI conversation:', cid)
    for uid in ids['user_ids']:
        await db.sessions.delete_many({'user_id': uid})
        await db.users.delete_one({'user_id': uid})
        with open('/app/memory/test_credentials.md', 'a') as f:
            f.write(f'\n- Iteration 2 UI guest identity `{uid}` (UI defaults name to Guest), cleaned by exact ID after the test; no reusable credential.\n')
        print('Deleted test-owned UI guest:', uid)
    client.close()


asyncio.run(main())