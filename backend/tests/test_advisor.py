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
