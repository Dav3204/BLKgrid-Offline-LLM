import asyncio
import base64
import json
import uuid
from datetime import datetime, timezone

import httpx
from emergentintegrations.llm.chat import ImageContent, LlmChat, UserMessage, TextDelta, StreamDone
from object_storage import put_object


def sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def text_events(cfg, history, system, temperature, conv_id, api_key, images=()):
    chat = LlmChat(api_key=api_key, session_id=f"{conv_id}-{uuid.uuid4()}", system_message=system)
    chat.with_model(cfg["cloud_provider"], cfg["cloud_model"])
    # Reasoning GPT models manage sampling internally; other providers accept it.
    if cfg["cloud_provider"] != "openai":
        chat.with_params(temperature=temperature)
    # Most recent messages, including the new user message, exactly once.
    prompt = "\n\n".join(f"{m['role']}: {m['content']}" for m in history)
    # Pictures attached to the newest message are shown to the model for this reply only; they are not stored.
    message = UserMessage(text=prompt, file_contents=[ImageContent(image_base64=i) for i in images]) if images else UserMessage(text=prompt)
    async for event in chat.stream_message(message):
        if isinstance(event, TextDelta):
            yield "delta", {"content": event.content}
        elif isinstance(event, StreamDone):
            break


async def sonar_events(history, system, temperature, api_key):
    messages = [{"role": "system", "content": system}] + [{"role": m["role"], "content": m["content"]} for m in history]
    payload = {"model": "sonar", "messages": messages, "temperature": min(temperature, 1.99), "stream": True}
    headers = {"Authorization": f"Bearer {api_key}", "Accept": "text/event-stream"}
    citations = []
    async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=15)) as client:
        async with client.stream("POST", "https://api.perplexity.ai/v1/sonar", headers=headers, json=payload) as res:
            res.raise_for_status()
            async for line in res.aiter_lines():
                if not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if raw == "[DONE]":
                    break
                try:
                    chunk = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                choices = chunk.get("choices") or [{}]
                content = choices[0].get("delta", {}).get("content")
                if content:
                    yield "delta", {"content": content}
                for url in chunk.get("citations", []):
                    if isinstance(url, str) and url.startswith("https://") and url not in citations:
                        citations.append(url)
    yield "sources", {"citations": citations}


async def image_events(cfg, prompt, conv_id, user_id, db, api_key):
    chat = LlmChat(api_key=api_key, session_id=str(uuid.uuid4()), system_message="Create an image matching the user's request.")
    chat.with_model("gemini", cfg["cloud_model"]).with_params(modalities=["image", "text"])
    text, images = await asyncio.wait_for(chat.send_message_multimodal_response(UserMessage(text=prompt)), timeout=180)
    if not images:
        raise ValueError(text or "The model did not return an image. Try a different description.")
    image = images[0]
    mime = image.get("mime_type", "image/png")
    ext = "jpg" if mime == "image/jpeg" else "png"
    image_id = str(uuid.uuid4())
    path = await put_object(f"private-intelligence/uploads/{user_id}/{image_id}.{ext}", base64.b64decode(image["data"]), mime)
    await db.media.insert_one({"id": image_id, "owner_id": user_id, "conversation_id": conv_id, "storage_path": path, "created_at": datetime.now(timezone.utc)})
    yield "image", {"image_id": image_id}
    if text:
        yield "delta", {"content": text}

async def openai_image_events(prompt, api_key, images=()):
    """Creates a picture, or edits the attached ones, on the user's own OpenAI key.
    The picture goes straight back to the device that asked for it and is not stored here."""
    fields = {"model": "gpt-image-1", "prompt": prompt[:4000], "size": "1024x1024", "quality": "medium", "output_format": "jpeg"}
    headers = {"Authorization": f"Bearer {api_key}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(240, connect=15)) as client:
        if images:
            files = []
            for n, item in enumerate(images):
                raw = base64.b64decode(item)
                ext, mime = ("png", "image/png") if raw[:4] == b"\x89PNG" else ("webp", "image/webp") if raw[:4] == b"RIFF" else ("jpg", "image/jpeg")
                files.append(("image[]", (f"picture-{n}.{ext}", raw, mime)))
            res = await client.post("https://api.openai.com/v1/images/edits", data=fields, files=files, headers=headers)
        else:
            res = await client.post("https://api.openai.com/v1/images/generations", json=fields, headers=headers)
    if res.status_code == 401:
        raise ValueError("OpenAI rejected your API key. Check it in API keys.")
    if res.status_code == 403:
        raise ValueError("Your OpenAI account can't use image models yet. OpenAI may ask you to verify your organisation first.")
    if res.status_code == 429:
        raise ValueError("Your OpenAI account is out of credit or over its limit.")
    if res.status_code == 400:
        try:
            reason = str(res.json()["error"]["message"])[:200]
        except (ValueError, KeyError, TypeError):
            reason = ""
        raise ValueError(reason or "OpenAI couldn't make this picture. Try describing it differently.")
    if res.status_code >= 400:
        raise ValueError(f"OpenAI couldn't make this picture (status {res.status_code}).")
    yield "image", {"image_id": f"device:{uuid.uuid4()}", "data": res.json()["data"][0]["b64_json"]}


def check_public_https(url: str) -> str:
    """Custom endpoints must be public https addresses, never this server's own network."""
    import ipaddress, socket
    from urllib.parse import urlparse
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("The custom model address must start with https://")
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or 443, proto=socket.IPPROTO_TCP)
    except OSError:
        raise ValueError("The custom model address could not be found.")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global:
            raise ValueError("The custom model address must be a public internet address.")
    return url.strip().rstrip("/")


async def custom_events(custom, history, system, temperature, api_key, images=()):
    """Any OpenAI-compatible chat endpoint the user configured with their own key."""
    base = await asyncio.to_thread(check_public_https, custom.base_url)
    payload = {"model": custom.model, "stream": True, "temperature": min(temperature, 1.99),
               "messages": [{"role": "system", "content": system}, *({"role": m["role"], "content": m["content"]} for m in history)]}
    if images and payload["messages"][-1]["role"] == "user":
        last = payload["messages"][-1]
        last["content"] = [{"type": "text", "text": last["content"]}, *({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{i}"}} for i in images)]
    async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=15), follow_redirects=False) as client:
        async with client.stream("POST", f"{base}/chat/completions", json=payload, headers={"Authorization": f"Bearer {api_key}"}) as resp:
            if resp.status_code in (401, 403):
                raise ValueError("Your custom model's API key was rejected by its provider.")
            if resp.status_code == 404:
                raise ValueError("The custom model name or address was not found. Check them in API keys.")
            if resp.status_code >= 400:
                raise ValueError(f"Your custom model's provider returned an error ({resp.status_code}).")
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                try:
                    delta = json.loads(data)["choices"][0]["delta"].get("content")
                except (ValueError, KeyError, IndexError, TypeError, AttributeError):
                    continue
                if delta:
                    yield "delta", {"content": delta}
