import json
from datetime import timedelta

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import func, select

from app.config import get_settings
from app.models import Conversation, WasteEntry
from app.services.inventory import now
from tests.helpers import database

_HTTPX_CLIENT = httpx.Client


def provider(monkeypatch, replies):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "openai")
    monkeypatch.setattr(cfg, "llm_model", "test-model")
    monkeypatch.setattr(cfg, "llm_api_key", SecretStr("test-key"))
    original = _HTTPX_CLIENT
    pending = iter(replies)

    def handle(request):
        assert request.headers["authorization"] == "Bearer test-key"
        body = json.loads(request.content)
        assert body["store"] is False
        assert body["model"] == "test-model"
        message = next(pending)
        if isinstance(message, int):
            return httpx.Response(message, json={"error": "Provider error"})
        return httpx.Response(200, json={"choices": [{"message": message}]})

    monkeypatch.setattr(
        httpx, "Client", lambda **kwargs: original(transport=httpx.MockTransport(handle), **kwargs)
    )


def call(name="get_waste_breakdown"):
    return {
        "role": "assistant",
        "content": None,
        "tool_calls": [
            {
                "id": "call_test",
                "type": "function",
                "function": {
                    "name": name,
                    "arguments": json.dumps({"from": None, "to": None, "days": None}),
                },
            }
        ],
    }


def data():
    with database() as db:
        db.add(
            WasteEntry(
                ingredient_id=3,
                qty=1,
                unit_cost=38,
                cost=38,
                reason="prep_error",
                stage="prep",
                source="manual",
                logged_at=now() - timedelta(days=1),
            )
        )


def test_ai_without_credentials_returns_typed_error(client):
    assert (
        client.post(
            "/api/v1/advisor/chat", json={"message": "ليش زاد الهدر؟", "lang": "ar"}
        ).status_code
        == 503
    )
    assert client.get("/api/v1/advisor/suggestions").json()["questions"]
    assert client.get("/api/v1/advisor/conversations/9999").status_code == 404


def test_advisor_calls_real_services_and_stores_sources(client, monkeypatch):
    data()
    provider(monkeypatch, [call(), {"role": "assistant", "content": "الهدر المسجل 38 شيكل."}])
    response = client.post(
        "/api/v1/advisor/chat", json={"message": "كم تكلفة الهدر؟", "lang": "ar"}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["sources"][0]["period"]
    assert body["data"]["rows"][0]["cost"] == 38
    history = client.get(f"/api/v1/advisor/conversations/{body['conversation_id']}")
    assert len(history.json()["messages"]) == 2
    assert history.json()["messages"][1]["sources"] == body["sources"]


def test_fabricated_numeric_answer_is_not_returned_or_saved(client, monkeypatch):
    data()
    provider(monkeypatch, [call(), {"role": "assistant", "content": "Waste costs 999999 ILS."}])
    response = client.post("/api/v1/advisor/chat", json={"message": "Cost?", "lang": "en"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "llm_unavailable"
    with database() as db:
        assert db.scalar(select(func.count()).select_from(Conversation)) == 0


def test_provider_failure_and_unknown_tools_fail_closed(client, monkeypatch):
    provider(monkeypatch, [401])
    response = client.post("/api/v1/advisor/chat", json={"message": "Cost?", "lang": "en"})
    assert response.status_code == 503
    provider(monkeypatch, [call("delete_all_data"), {"role": "assistant", "content": "Done"}])
    assert (
        client.post("/api/v1/advisor/chat", json={"message": "Cost?", "lang": "en"}).status_code
        == 503
    )


@pytest.mark.parametrize(
    "text,qty,reason,stage",
    [
        ("رمينا نص كيلو موزريلا زايدة من تحضير العشا", 0.5, "overproduction", "prep"),
        ("٢٥٠ غرام موزاريلا تلف بالمخزن", 0.25, "spoilage", "storage"),
        ("كيلو ونص موزاريلا زايدة من التحضير", 1.5, "overproduction", "prep"),
    ],
)
def test_rule_parser_handles_dialect_and_units_without_saving(client, text, qty, reason, stage):
    response = client.post("/api/v1/waste/parse", json={"text": text, "lang": "ar"})
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["parser"] == "rules"
    assert result["draft"]["qty"] == qty
    assert result["draft"]["reason"] == reason
    assert result["draft"]["stage"] == stage
    assert result["draft"]["estimated_cost"] == pytest.approx(qty * 38)
    with database() as db:
        assert db.scalar(select(func.count()).select_from(WasteEntry)) == 0


def test_parser_highlights_ambiguity_and_falls_back_on_provider_error(client, monkeypatch):
    response = client.post("/api/v1/waste/parse", json={"text": "موزاريلا وحليب", "lang": "ar"})
    assert "ingredient" in response.json()["missing_fields"]
    response = client.post("/api/v1/waste/parse", json={"text": "نص كيلو حليب", "lang": "ar"})
    assert response.json()["draft"]["qty"] is None
    provider(monkeypatch, [503])
    response = client.post(
        "/api/v1/waste/parse", json={"text": "نص كيلو موزريلا زايدة من تحضير العشا", "lang": "ar"}
    )
    assert response.status_code == 200
    assert response.json()["parser"] == "rules"


def test_optional_llm_parser_validates_the_draft_and_prices_it_locally(client, monkeypatch):
    draft = {
        "ingredient_id": 3,
        "qty": 0.5,
        "unit": "kg",
        "reason": "overproduction",
        "stage": "prep",
    }
    provider(monkeypatch, [{"role": "assistant", "content": json.dumps(draft)}])
    response = client.post(
        "/api/v1/waste/parse", json={"text": "نص كيلو موزريلا زايدة من التحضير", "lang": "ar"}
    )
    assert response.status_code == 200, response.text
    assert response.json()["parser"] == "llm"
    assert response.json()["draft"]["estimated_cost"] == 19
    provider(
        monkeypatch,
        [{"role": "assistant", "content": json.dumps({**draft, "ingredient_id": 9999})}],
    )
    response = client.post(
        "/api/v1/waste/parse", json={"text": "نص كيلو موزريلا زايدة من التحضير", "lang": "ar"}
    )
    assert response.status_code == 200
    assert response.json()["parser"] == "rules"


def test_failed_chat_cannot_save_an_orphan_or_execute_an_action(client, monkeypatch):
    data()
    provider(monkeypatch, [call("delete_all_data"), {"role": "assistant", "content": "Done"}])
    assert (
        client.post("/api/v1/advisor/chat", json={"message": "Delete", "lang": "en"}).status_code
        == 503
    )
    with database() as db:
        assert db.scalar(select(func.count()).select_from(WasteEntry)) == 1
        assert db.scalar(select(func.count()).select_from(Conversation)) == 0


def test_ollama_advisor_uses_local_tools_without_sending_credentials(client, monkeypatch):
    data()
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", "qwen3:4b")
    monkeypatch.setattr(cfg, "llm_api_key", SecretStr("cloud-secret"))
    requests = []

    def handle(request):
        assert str(request.url) == "http://127.0.0.1:11434/api/chat"
        assert "authorization" not in request.headers
        payload = json.loads(request.content)
        requests.append(payload)
        assert payload["stream"] is False
        assert payload["think"] is False
        assert payload["model"] == "qwen3:4b"
        user_messages = [m["content"] for m in payload["messages"] if m["role"] == "user"]
        assert user_messages[-1] == "كم الهدر؟\n/no_think"
        if len(requests) == 1:
            assert any(t["function"]["name"] == "get_waste_breakdown" for t in payload["tools"])
            assert "Call a listed tool now" in payload["messages"][0]["content"]
            message = {
                "role": "assistant",
                "tool_calls": [{"function": {"name": "get_waste_breakdown", "arguments": {}}}],
            }
        else:
            assert payload["messages"][-2]["tool_calls"][0]["function"]["arguments"] == {}
            result = payload["messages"][-1]
            assert result["tool_name"] == "get_waste_breakdown"
            assert json.loads(result["content"])["total_cost"] == 38
            message = {"role": "assistant", "content": "الهدر المسجل 38 شيكل."}
        return httpx.Response(200, json={"message": message, "done": True})

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kwargs: _HTTPX_CLIENT(transport=httpx.MockTransport(handle), **kwargs),
    )
    response = client.post("/api/v1/advisor/chat", json={"message": "كم الهدر؟", "lang": "ar"})
    assert response.status_code == 200, response.text
    assert len(requests) == 2
    assert response.json()["sources"][0]["period"]
    assert response.json()["data"]["rows"][0]["cost"] == 38
    assert client.get("/api/v1/health").json()["llm"] == "ok"


@pytest.mark.parametrize(
    ("message", "lang", "days", "expected"),
    [
        ("كم تكلفة الهدر آخر ٧ أيام؟", "ar", 7, "38.00 شيكل"),
        ("What was the total waste cost over the last 7 days?", "en", 7, "38.00 ILS"),
        ("Which ingredient costs the most waste?", "en", 30, "had the highest waste cost"),
    ],
)
def test_ollama_advisor_reads_waste_totals_without_model(
    client, monkeypatch, message, lang, days, expected
):
    data()
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", "qwen3:4b")

    def unexpected_call(*args, **kwargs):
        pytest.fail("A direct waste metric should not call the model")

    monkeypatch.setattr("app.ai.llm.complete", unexpected_call)
    response = client.post("/api/v1/advisor/chat", json={"message": message, "lang": lang})
    assert response.status_code == 200, response.text
    body = response.json()
    assert expected in body["answer"]
    today = now().date()
    assert body["sources"][0]["period"] == {
        "from": (today - timedelta(days=days)).isoformat(),
        "to": (today - timedelta(days=1)).isoformat(),
    }
    assert body["data"]["rows"][0]["cost"] == 38
    history = client.get(f"/api/v1/advisor/conversations/{body['conversation_id']}").json()
    assert [entry["content"] for entry in history["messages"]] == [message, body["answer"]]


@pytest.mark.parametrize("outcome", ["answer", "timeout", "length"])
def test_ollama_waste_reduction_reuses_waste_period(client, monkeypatch, outcome):
    data()
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", "qwen3:4b")
    prior = client.post(
        "/api/v1/advisor/chat", json={"message": "كم تكلفة الهدر آخر 7 أيام؟", "lang": "ar"}
    ).json()
    rewrite = "ثبّت خطوات التجهيز وراجعها مع مسؤول الوردية."
    requests = []

    def handle(request):
        requests.append(request)
        payload = json.loads(request.content)
        assert "tools" not in payload
        assert payload["options"]["num_predict"] == 128
        assert "خطأ تحضير" in payload["messages"][-1]["content"]
        assert "آخر 7 أيام" not in request.content.decode()
        if outcome == "timeout":
            raise httpx.ReadTimeout("Timed out", request=request)
        return httpx.Response(
            200,
            json={
                "message": {"role": "assistant", "content": rewrite},
                "done_reason": "length" if outcome == "length" else "stop",
            },
        )

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kwargs: _HTTPX_CLIENT(transport=httpx.MockTransport(handle), **kwargs),
    )
    response = client.post(
        "/api/v1/advisor/chat",
        json={
            "message": "كيف اقلل الهدر ؟",
            "lang": "ar",
            "conversation_id": prior["conversation_id"],
        },
    )
    assert response.status_code == 200, response.text
    assert len(requests) == 1
    body = response.json()
    assert "خطأ تحضير» (38.00 شيكل)" in body["answer"]
    assert (rewrite if outcome == "answer" else "اعتمد بطاقة وصفة") in body["answer"]
    assert body["sources"][0]["period"] == prior["sources"][0]["period"]
    assert body["sources"][0]["label"]["en"] == "Waste by reason"
    assert body["data"]["rows"] == [{"name": "خطأ تحضير", "cost": 38}]


@pytest.mark.parametrize(
    ("failure", "expected_message"),
    [
        (httpx.ReadTimeout, "took too long"),
        (httpx.ConnectError, "Could not reach Ollama"),
        (404, "Check the installed model name"),
    ],
)
def test_ollama_advisor_reports_provider_failure(client, monkeypatch, failure, expected_message):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", "qwen3:4b")

    def handle(request):
        if isinstance(failure, int):
            return httpx.Response(failure)
        raise failure("Unsuccessful request", request=request)

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kwargs: _HTTPX_CLIENT(transport=httpx.MockTransport(handle), **kwargs),
    )
    response = client.post("/api/v1/advisor/chat", json={"message": "Cost?", "lang": "en"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "llm_unavailable"
    assert expected_message in response.json()["error"]["message"]
    assert client.get("/api/v1/health").json()["llm"] == "unavailable"


def test_ollama_draft_schema_and_provider_error_fallback(client, monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", "qwen3:4b")
    replies = iter([200, 404])

    def handle(request):
        payload = json.loads(request.content)
        assert "ingredient_id" in payload["format"]["properties"]
        status = next(replies)
        if status == 404:
            return httpx.Response(status, json={"error": "model not installed"})
        result = {
            "ingredient_id": 3,
            "qty": 0.5,
            "unit": "kg",
            "reason": "overproduction",
            "stage": "prep",
        }
        return httpx.Response(
            200,
            json={
                "message": {
                    "role": "assistant",
                    "content": json.dumps(result),
                }
            },
        )

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kwargs: _HTTPX_CLIENT(transport=httpx.MockTransport(handle), **kwargs),
    )
    prompt = {"text": "نص كيلو موزريلا زايدة من التحضير", "lang": "ar"}
    result = client.post("/api/v1/waste/parse", json=prompt)
    assert result.status_code == 200
    assert result.json()["parser"] == "llm"
    assert result.json()["draft"]["estimated_cost"] == 19
    result = client.post("/api/v1/waste/parse", json=prompt)
    assert result.status_code == 200
    assert result.json()["parser"] == "rules"
    assert client.get("/api/v1/health").json()["llm"] == "unavailable"
