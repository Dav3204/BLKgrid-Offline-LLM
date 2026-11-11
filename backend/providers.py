import asyncio
import base64
import json
import uuid
from datetime import datetime, timezone

import httpx
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone
from object_storage import put_object


def sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def text_events(cfg, history, system, temperature, conv_id, api_key):
    chat = LlmChat(api_key=api_key, session_id=f"{conv_id}-{uuid.uuid4()}", system_message=system)
    chat.with_model(cfg["cloud_provider"], cfg["cloud_model"])
    # Reasoning GPT models manage sampling internally; other providers accept it.
    if cfg["cloud_provider"] != "openai":
        chat.with_params(temperature=temperature)
    # Most recent messages, including the new user message, exactly once.
    prompt = "\n\n".join(f"{m['role']}: {m['content']}" for m in history)
    async for event in chat.stream_message(UserMessage(text=prompt)):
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