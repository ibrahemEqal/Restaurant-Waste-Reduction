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
        if callable(message):
            message = message(body)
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


def test_openai_uses_ledger_for_an_explicit_waste_total_period(client, monkeypatch):
    data()
    with database() as db:
        db.add(
            WasteEntry(
                ingredient_id=1,
                qty=10,
                unit_cost=2,
                cost=20,
                reason="overproduction",
                stage="prep",
                data_source="seed",
                logged_at=now() - timedelta(days=14),
            )
        )
    provider(monkeypatch, [])
    response = client.post(
        "/api/v1/advisor/chat",
        json={"message": "كم تكلفة الهدر المسجّل آخر ٧ أيام؟", "lang": "ar"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert "38.00 شيكل" in body["answer"]
    assert "بيانات تجريبية" not in body["answer"]
    today = now().date()
    assert body["sources"][0]["period"] == {
        "from": (today - timedelta(days=7)).isoformat(),
        "to": (today - timedelta(days=1)).isoformat(),
    }


def test_openai_tool_cannot_widen_requested_period(client, monkeypatch):
    data()
    today = now().date()
    wrong_lookup = call("get_overview")
    wrong_lookup["tool_calls"][0]["function"]["arguments"] = json.dumps(
        {
            "from": (today - timedelta(days=30)).isoformat(),
            "to": None,
            "days": None,
        }
    )

    def finish(payload):
        metrics = json.loads(payload["messages"][-1]["content"])
        assert metrics["period"]["from"] == (today - timedelta(days=7)).isoformat()
        return {"role": "assistant", "content": "تكلفة الهدر المسجّل 38 شيكل."}

    provider(monkeypatch, [wrong_lookup, finish])
    response = client.post(
        "/api/v1/advisor/chat",
        json={"message": "اعطيني تقرير خسائر الهدر آخر 7 أيام", "lang": "ar"},
    )
    assert response.status_code == 200, response.text
    assert (
        response.json()["sources"][0]["period"]["from"] == (today - timedelta(days=7)).isoformat()
    )


@pytest.mark.parametrize("grounded_reply", [True, False])
def test_openai_uses_only_the_named_ingredients_waste_reasons(client, monkeypatch, grounded_reply):
    data()
    with database() as db:
        db.add(
            WasteEntry(
                ingredient_id=1,
                qty=100,
                unit_cost=2,
                cost=200,
                reason="overproduction",
                stage="prep",
                data_source="seed",
                logged_at=now() - timedelta(days=1),
            )
        )
    recommendation = "راجع وزن الموزاريلا لكل بيتزا وسجّل أخطاء التحضير."

    def finish(payload):
        prompt = payload["messages"][0]["content"].split(
            "\nRead-only waste evidence for this question: "
        )[1]
        evidence = json.loads(prompt)
        assert evidence["ingredient"]["ar"] == "موزاريلا"
        assert evidence["total_cost"] == 38
        assert [row["key"] for row in evidence["rows"]] == ["prep_error"]
        assert evidence["data_sources"] == ["app"]
        assert evidence["period"]["from"] == (now().date() - timedelta(days=7)).isoformat()
        return {
            "role": "assistant",
            "content": recommendation if grounded_reply else "راح توفّر 98765 شيكل.",
        }

    provider(monkeypatch, [finish])
    url = "/api/v1/advisor/chat"
    prior = client.post(
        url, json={"message": "كم تكلفة الهدر المسجّل آخر 7 أيام؟", "lang": "ar"}
    ).json()
    response = client.post(
        url,
        json={
            "message": "كيف اقلل الهدر في الموزريلا؟",
            "lang": "ar",
            "conversation_id": prior["conversation_id"],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert (recommendation if grounded_reply else "اعتمد بطاقة وصفة") in body["answer"]
    assert "98765" not in body["answer"]
    assert "موزاريلا" in body["sources"][0]["label"]["ar"]
    assert body["data"]["rows"] == [{"name": "خطأ تحضير", "cost": 38}]


def test_openai_can_answer_a_measurement_followup_without_a_chart(client, monkeypatch):
    data()
    question = "شو أغيّر بالمطبخ حسب سجلي؟"
    first_answer = "أخطاء التحضير كلّفت 38 شيكل. راجع خطوات الوصفة مع مسؤول الوردية."
    followup = "طيب كيف أعرف إذا التغيير نفع؟"
    method = "قارن تكلفة الهدر لكل وجبة قبل التغيير وبعده في نفس أيام الأسبوع."

    def select_reason_tool(payload):
        assert payload["tool_choice"] == "auto"
        assert any(tool["function"]["name"] == "get_waste_by_reason" for tool in payload["tools"])
        return call("get_waste_by_reason")

    def give_method(payload):
        assert payload["tool_choice"] == "auto"
        assert payload["messages"][-3:] == [
            {"role": "user", "content": question},
            {"role": "assistant", "content": first_answer},
            {"role": "user", "content": followup},
        ]
        return {"role": "assistant", "content": method}

    provider(
        monkeypatch,
        [select_reason_tool, {"role": "assistant", "content": first_answer}, give_method],
    )
    url = "/api/v1/advisor/chat"
    initial = client.post(url, json={"message": question, "lang": "ar"})
    assert initial.status_code == 200, initial.text
    first = initial.json()
    assert first["data"]["rows"] == [{"name": "خطأ تحضير", "cost": 38}]
    assert first["sources"][0]["label"]["en"] == "Waste by reason"
    response = client.post(
        url, json={"message": followup, "lang": "ar", "conversation_id": first["conversation_id"]}
    )
    assert response.status_code == 200, response.text
    assert response.json()["answer"] == method
    assert response.json()["sources"] == []
    assert response.json()["data"] is None


@pytest.mark.parametrize("use_tool", [True, False])
def test_fabricated_numeric_answer_is_not_returned_or_saved(client, monkeypatch, use_tool):
    data()
    replies = [call()] if use_tool else []
    provider(monkeypatch, [*replies, {"role": "assistant", "content": "Waste costs 999999 ILS."}])
    response = client.post("/api/v1/advisor/chat", json={"message": "Cost?", "lang": "en"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "llm_unavailable"
    with database() as db:
        assert db.scalar(select(func.count()).select_from(Conversation)) == 0


def test_provider_failure_and_unknown_tools_fail_closed(client, monkeypatch):
    provider(monkeypatch, [401])
    response = client.post("/api/v1/advisor/chat", json={"message": "Cost?", "lang": "en"})
    assert response.status_code == 503
    assert "rejected the API key" in response.json()["error"]["message"]
    assert "test-key" not in response.text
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


@pytest.mark.parametrize("model", ["qwen2.5:1.5b", "qwen3:4b"])
def test_ollama_advisor_answers_open_questions_with_compact_data_and_history(
    client, monkeypatch, model
):
    data()
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", model)
    monkeypatch.setattr(cfg, "llm_api_key", SecretStr("cloud-secret"))
    requests = []
    question = "برأيك شو أراقب بالمطبخ هالأسبوع حتى ما تنكب المكونات؟"
    followup = "وكيف أتأكد إننا تحسّنا؟"
    first_answer = "راقب أخطاء التحضير. تكلفتها المسجلة 38 شيكل."

    def handle(request):
        assert str(request.url) == "http://127.0.0.1:11434/api/chat"
        assert "authorization" not in request.headers
        payload = json.loads(request.content)
        requests.append(payload)
        assert payload["stream"] is False
        assert payload["think"] is False
        assert payload["model"] == model
        assert "tools" not in payload
        assert payload["options"]["num_predict"] == 240
        context = json.loads(
            payload["messages"][0]["content"].split("\nLedger (amounts in ILS): ")[1]
        )
        assert context["recorded_total_ils"] == 38
        assert context["reasons"] == [{"name": "خطأ تحضير", "ils": 38}]
        user_messages = [m["content"] for m in payload["messages"] if m["role"] == "user"]
        marker = "\n/no_think" if model.startswith("qwen3:") else ""
        if len(requests) == 1:
            assert user_messages == [f"{question}{marker}"]
            answer = first_answer
        else:
            assert user_messages == [question, f"{followup}{marker}"]
            assert payload["messages"][-2] == {"role": "assistant", "content": first_answer}
            answer = "قارن تكلفة أخطاء التحضير في الفترتين وسجّل كمية الهدر مع عدد الوجبات."
        return httpx.Response(
            200, json={"message": {"role": "assistant", "content": answer}, "done": True}
        )

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kwargs: _HTTPX_CLIENT(transport=httpx.MockTransport(handle), **kwargs),
    )
    response = client.post("/api/v1/advisor/chat", json={"message": question, "lang": "ar"})
    assert response.status_code == 200, response.text
    assert len(requests) == 1
    assert response.json()["sources"][0]["period"]
    assert response.json()["data"]["rows"][0]["cost"] == 38
    followup_response = client.post(
        "/api/v1/advisor/chat",
        json={
            "message": followup,
            "lang": "ar",
            "conversation_id": response.json()["conversation_id"],
        },
    )
    assert followup_response.status_code == 200, followup_response.text
    assert len(requests) == 2
    assert client.get("/api/v1/health").json()["llm"] == "ok"


def test_ollama_open_question_uses_requested_period_and_rejects_invented_numbers(
    client, monkeypatch
):
    data()
    cfg = get_settings()
    monkeypatch.setattr(cfg, "llm_provider", "ollama")
    monkeypatch.setattr(cfg, "llm_model", "qwen3:4b")
    replies = iter(["سجّلنا 38 شيكل. راجع خطوات التحضير.", "سجّلنا 98765 شيكل."])

    def handle(request):
        system = json.loads(request.content)["messages"][0]["content"]
        context = json.loads(system.split("\nLedger (amounts in ILS): ")[1])
        assert context["period"]["from"] == (now().date() - timedelta(days=7)).isoformat()
        assert context["previous_waste_period"]["has_waste_entries"] is False
        return httpx.Response(
            200, json={"message": {"role": "assistant", "content": next(replies)}}
        )

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kwargs: _HTTPX_CLIENT(transport=httpx.MockTransport(handle), **kwargs),
    )
    question = {"message": "زاد علينا الهدر آخر ٧ أيام، وين أبدأ؟", "lang": "ar"}
    url = "/api/v1/advisor/chat"
    assert client.post(url, json=question).status_code == 200
    response = client.post(url, json=question)
    assert response.status_code == 503
    assert "98765" not in response.text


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
