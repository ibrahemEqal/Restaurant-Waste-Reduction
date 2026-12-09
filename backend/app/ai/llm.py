"""Run the configured language model; provider credentials stay on the server."""

import httpx

from app.ai import ollama
from app.config import get_settings
from app.errors import DomainError

_last_success = False
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OPENAI_URL = "https://api.openai.com/v1/chat/completions"


def configured():
    cfg = get_settings()
    if not cfg.llm_model.strip():
        return False
    return cfg.llm_provider == "ollama" or (
        cfg.llm_provider == "openai" and bool(cfg.llm_api_key.get_secret_value().strip())
    )


def request_timeout():
    # Leave room for model loading and CPU inference on a local machine.
    return 90 if get_settings().llm_provider == "ollama" else 20


def observed_available():
    return configured() and _last_success


def unavailable():
    return DomainError(
        503,
        "llm_unavailable",
        "AI provider unavailable or response not grounded",
        "المساعد غير متاح أو تعذّر توثيق إجابته",
    )


def require_configuration():
    if not configured():
        raise DomainError(
            503,
            "llm_unavailable",
            "Set an AI provider and model on the backend to start the advisor.",
            "اضبط مزوّد الذكاء الاصطناعي والموديل على السيرفر لتشغيل المساعد.",
        )


def openai_payload(model, messages, tools, required, json_schema):
    payload = {
        "model": model,
        "messages": messages,
        "max_completion_tokens": 1200,
        "store": False,
    }
    if tools:
        payload.update(
            tools=tools, tool_choice="required" if required else "auto", parallel_tool_calls=False
        )
    if json_schema:
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": "waste_draft", "strict": True, "schema": json_schema},
        }
    return payload


def complete(messages, tools=None, required=False, json_schema=None, timeout=None):
    global _last_success
    require_configuration()
    cfg = get_settings()
    local = cfg.llm_provider == "ollama"
    budget = request_timeout()
    if timeout is not None:
        budget = min(budget, timeout)
    try:
        if local:
            url = OLLAMA_URL
            headers = {}
            payload = ollama.request_payload(cfg.llm_model, messages, tools, required, json_schema)
        else:
            url = OPENAI_URL
            headers = {"Authorization": f"Bearer {cfg.llm_api_key.get_secret_value()}"}
            payload = openai_payload(cfg.llm_model, messages, tools, required, json_schema)
        with httpx.Client(timeout=budget, follow_redirects=False, trust_env=not local) as client:
            response = client.post(url, headers=headers, json=payload)
            response.raise_for_status()
            body = response.json()
        message = ollama.response_message(body) if local else body["choices"][0]["message"]
        if not isinstance(message, dict):
            raise ValueError("Invalid provider message")
        _last_success = True
        return message
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError):
        _last_success = False
        raise unavailable() from None
