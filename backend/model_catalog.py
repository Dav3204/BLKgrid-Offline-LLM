"""Only advertise the provider and model actually used for a request."""
from fastapi import HTTPException

# Built-in models need no user key; free accounts get a daily allowance of them.
MODELS = [
    dict(id="blk-lite-gpt", name="GPT Mini", vendor="OpenAI", kind="chat", description="A small, quick GPT model", cloud_provider="openai", cloud_model="gpt-5-nano", builtin=True),
    dict(id="blk-lite-gemini", name="Gemini Flash", vendor="Google", kind="chat", description="A small, quick Gemini model", cloud_provider="gemini", cloud_model="gemini-2.5-flash", builtin=True),
    dict(id="gpt-5.4-mini", name="GPT 5.4 mini", vendor="OpenAI", kind="chat", description="Quick, thoughtful everyday help", cloud_provider="openai", cloud_model="gpt-5.4-mini"),
    dict(id="gpt-5.4", name="GPT 5.4", vendor="OpenAI", kind="chat", description="Reasoning, writing and complex ideas", cloud_provider="openai", cloud_model="gpt-5.4"),
    dict(id="gemini-flash", name="Gemini Flash", vendor="Google", kind="chat", description="Fast answers with a fresh perspective", cloud_provider="gemini", cloud_model="gemini-3-flash-preview"),
    dict(id="claude-sonnet", name="Claude Sonnet 4.6", vendor="Anthropic", kind="chat", description="Clear writing and considered answers", cloud_provider="anthropic", cloud_model="claude-sonnet-4-6"),
    dict(id="sonar", name="Perplexity Sonar", vendor="Perplexity", kind="search", description="Search the web, with sources", cloud_provider="perplexity", cloud_model="sonar"),
    dict(id="gpt-image", name="GPT Image", vendor="OpenAI", kind="image", description="Create and edit pictures", cloud_provider="openai", cloud_model="gpt-image-1"),
    dict(id="nano-banana", name="Nano Banana", vendor="Google", kind="image", description="Turn a thought into an image", cloud_provider="gemini", cloud_model="gemini-3.1-flash-image-preview"),
    dict(id="nano-banana-pro", name="Nano Banana Pro", vendor="Google", kind="image", description="Detailed images and visual exploration", cloud_provider="gemini", cloud_model="gemini-3-pro-image-preview"),
]
MODEL_INDEX = {m["id"]: m for m in MODELS}
ALIASES = {"llama-3.2-1b": "gpt-5.4-mini", "phi-3-mini": "gpt-5.4", "gemma-2b": "gemini-flash", "claude-haiku": "claude-sonnet"}


def model_config(model_id: str) -> dict:
    # A model the user set up themselves on their device (any OpenAI-compatible service).
    if model_id.startswith("custom:") and len(model_id) <= 80:
        return {"id": model_id, "name": "Custom model", "kind": "chat", "cloud_provider": "custom", "cloud_model": ""}
    cfg = MODEL_INDEX.get(ALIASES.get(model_id, model_id))
    if not cfg:
        raise HTTPException(400, "Choose a supported cloud model. Imported models run only on your device.")
    return cfg


def public_models(configured: set[str] | None = None, image_storage_ready: bool = True) -> list[dict]:
    configured = configured or set()
    # OpenAI pictures are returned to the device, so they don't depend on image storage.
    stored = lambda m: m['kind'] == 'image' and m['cloud_provider'] != 'openai'
    return [{**{k: v for k, v in m.items() if not k.startswith("cloud_")}, "on_device": False, 'key_provider': m['cloud_provider'],
             "available": True if m.get('builtin') else m['cloud_provider'] in configured and (not stored(m) or image_storage_ready),
             "unavailable_reason": None if m.get('builtin') else "Add your API key" if m['cloud_provider'] not in configured else 'Image storage unavailable' if stored(m) and not image_storage_ready else None}
            for m in MODELS]