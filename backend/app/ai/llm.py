"""Run the configured language model; provider credentials stay on the server."""

import logging
import time

import httpx

from app.ai import ollama
from app.config import get_settings
from app.errors import DomainError

_last_success = False
logger = logging.getLogger(__name__)
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OPENAI_URL = "https://api.openai.com/v1/chat/completions"


def configured():
    cfg = get_settings()
    if not cfg.llm_model.strip():
        return False
    return cfg.llm_provider == "ollama" or (
        cfg.llm_provider == "openai" and bool(cfg.llm_api_key.get_secret_value().strip())
    )


def use_local_provider():
    return get_settings().llm_provider == "ollama"


def request_timeout():
    # Leave room for model loading and CPU inference on a local machine.
    return 90 if use_local_provider() else 20


def observed_available():
    return configured() and _last_success


def unavailable():
    return DomainError(
        503,
        "llm_unavailable",
        "The advisor could not verify an answer from restaurant data. Try a narrower question.",
        "المساعد ما قدر يتحقق من الإجابة باستخدام بيانات المطعم. جرّب سؤالاً أكثر تحديداً.",
    )


def timed_out():
    return DomainError(
        503,
        "llm_unavailable",
        "The AI model took too long to respond. Try a short question.",
        "الموديل أخذ وقتاً أطول من مهلة الرد. جرّب سؤالاً قصيراً.",
    )


def require_configuration():
    if not configured():
        raise DomainError(
            503,
            "llm_unavailable",
            "Set an AI provider and model on the backend to start the advisor.",
            "اضبط مزوّد الذكاء الاصطناعي والموديل على السيرفر لتشغيل المساعد.",
        )


def openai_payload(model, messages, tools, required, json_schema, max_tokens):
    payload = {
        "model": model,
        "messages": messages,
        "max_completion_tokens": max_tokens,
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


def complete(messages, tools=None, required=False, json_schema=None, timeout=None, max_tokens=1200):
    global _last_success
    require_configuration()
    cfg = get_settings()
    local = cfg.llm_provider == "ollama"
    budget = request_timeout()
    if timeout is not None:
        budget = min(budget, timeout)
    started = time.monotonic()
    try:
        if local:
            url = OLLAMA_URL
            headers = {}
            payload = ollama.request_payload(
                cfg.llm_model, messages, tools, required, json_schema, max_tokens
            )
        else:
            url = OPENAI_URL
            headers = {"Authorization": f"Bearer {cfg.llm_api_key.get_secret_value()}"}
            payload = openai_payload(
                cfg.llm_model, messages, tools, required, json_schema, max_tokens
            )
        with httpx.Client(timeout=budget, follow_redirects=False, trust_env=not local) as client:
            response = client.post(url, headers=headers, json=payload)
            response.raise_for_status()
            body = response.json()
        message = ollama.response_message(body) if local else body["choices"][0]["message"]
        if not isinstance(message, dict):
            raise ValueError("Invalid provider message")
        _last_success = True
        return message
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError) as exc:
        _last_success = False
        status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
        logger.warning(
            "%s AI request failed after %.1fs (%s, HTTP status=%s)",
            cfg.llm_provider,
            time.monotonic() - started,
            type(exc).__name__,
            status,
        )
        if isinstance(exc, httpx.TimeoutException):
            raise timed_out() from None
        if local and isinstance(exc, httpx.ConnectError):
            en = "Could not reach Ollama. Open the Ollama app on the backend machine."
            ar = "تعذّر الاتصال بـ Ollama. افتح تطبيق Ollama على الجهاز اللي عليه السيرفر."
        elif local and status == 404:
            en = "Ollama could not find the chat route or model. Check the installed model name."
            ar = "Ollama ما لقى مسار المحادثة أو الموديل. تأكّد من اسم الموديل المثبّت."
        elif not local and status == 401:
            en = "OpenAI rejected the API key. Check LLM_API_KEY in the backend settings."
            ar = "OpenAI رفض مفتاح الـAPI. تأكّد من LLM_API_KEY بإعدادات الـbackend."
        elif not local and status == 429:
            en = "OpenAI reached a usage limit. Check the API billing and rate limits."
            ar = "OpenAI وصل لحدّ الاستخدام. راجع رصيد الـAPI وحدود الطلبات."
        elif isinstance(exc, httpx.HTTPError):
            en = "The AI provider could not complete the request. Check the backend log."
            ar = "مزوّد الذكاء الاصطناعي ما قدر يكمل الطلب. راجع سجل السيرفر."
        else:
            en = "The AI provider returned an invalid response. Check the backend log."
            ar = "وصل رد غير صالح من مزوّد الذكاء الاصطناعي. راجع سجل السيرفر."
        raise DomainError(503, "llm_unavailable", en, ar) from None
