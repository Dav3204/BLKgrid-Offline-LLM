"""Managed object storage; no permanent public URLs and no secrets in clients."""
import asyncio
import os
import httpx

STORAGE_URL = ((os.getenv("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com").rstrip("/") + "/objstore/api/v1/storage"
_key = None
_lock = asyncio.Lock()


def is_storage_ready():
    return bool(_key)


async def init_storage():
    global _key
    async with _lock:
        if not _key:
            async with httpx.AsyncClient(timeout=30) as client:
                res = await client.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]})
                res.raise_for_status()
                _key = res.json()["storage_key"]
    return _key


async def storage_request(method, path, data=None, content_type="image/png"):
    global _key
    for attempt in range(2):
        key = await init_storage()
        async with httpx.AsyncClient(timeout=120) as client:
            res = await client.request(method, f"{STORAGE_URL}/objects/{path}", content=data,
                                       headers={"X-Storage-Key": key, "Content-Type": content_type})
        if res.status_code == 503 and attempt == 0:
            _key = None
            continue
        res.raise_for_status()
        return res


async def put_object(path, data, content_type):
    return (await storage_request("PUT", path, data, content_type)).json()["path"]


async def get_object(path):
    res = await storage_request("GET", path)
    return res.content, res.headers.get("Content-Type", "image/png")