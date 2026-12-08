"""Bounded Chat Completions adapter; provider credentials stay on the server."""

import httpx

from app.config import get_settings
from app.errors import DomainError

_last_success = False


def configured():
    cfg = get_settings()
    return cfg.llm_provider == "openai" and bool(
        cfg.llm_model and cfg.llm_api_key.get_secret_value()
    )


def observed_available():
    return configured() and _last_success


def unavailable():
    return DomainError(
        503,
        "llm_unavailable",
        "AI provider unavailable or response not grounded",
        "المساعد غير متاح أو تعذّر توثيق إجابته",
    )


def complete(messages, tools=None, required=False, json_schema=None, timeout=20):
    global _last_success
    if not configured():
        raise unavailable()
    cfg = get_settings()
    payload = {
        "model": cfg.llm_model,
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
    try:
        with httpx.Client(timeout=min(20, timeout), follow_redirects=False) as client:
            response = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {cfg.llm_api_key.get_secret_value()}"},
                json=payload,
            )
            response.raise_for_status()
            message = response.json()["choices"][0]["message"]
        if not isinstance(message, dict):
            raise ValueError("Invalid provider message")
        _last_success = True
        return message
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
        _last_success = False
        raise unavailable() from None
