from datetime import datetime
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import Recommendation
from app.services.inventory import now
from tests.helpers import database


def test_anomalies_are_detected_from_history_and_not_duplicated(history_client):
    response = history_client.get("/api/v1/anomalies", params={"limit": 500})
    assert response.status_code == 200, response.text
    body = response.json()
    assert any(
        a["type"] == "consumption_spike" and a["ingredient"]["id"] == 3 for a in body["items"]
    )
    assert any(a["type"] == "waste_spike" and a["ingredient"]["id"] == 24 for a in body["items"])
    assert any(a["type"] == "expiry_risk" and a["ingredient"]["id"] == 32 for a in body["items"])
    selected = body["items"][0]
    assert selected["evidence"]
    assert (
        history_client.patch(
            f"/api/v1/anomalies/{selected['id']}", json={"status": "resolved"}
        ).status_code
        == 200
    )
    run = history_client.post("/api/v1/anomalies/run")
    assert run.status_code == 200, run.text
    assert run.json()["created"] == 0
    assert (
        history_client.get("/api/v1/anomalies", params={"limit": 500}).json()["total"]
        == body["total"]
    )
    assert history_client.get(f"/api/v1/anomalies/{selected['id']}").json()["status"] == "resolved"


def test_anomaly_query_filters_and_bad_status(history_client):
    response = history_client.get(
        "/api/v1/anomalies", params={"status": "open", "severity": "high"}
    )
    assert response.status_code == 200
    assert all(a["status"] == "open" and a["severity"] == "high" for a in response.json()["items"])
    assert history_client.get("/api/v1/anomalies/999999").status_code == 404
    assert history_client.patch("/api/v1/anomalies/1", json={"status": "oops"}).status_code == 422


def test_recommendation_lifecycle_is_ordered_and_idempotent(history_client):
    response = history_client.get("/api/v1/recommendations", params={"status": "pending"})
    assert response.status_code == 200, response.text
    item = response.json()["items"][0]
    url = f"/api/v1/recommendations/{item['id']}"
    assert history_client.patch(url, json={"status": "applied"}).status_code == 409
    accepted = history_client.patch(url, json={"status": "accepted"})
    assert accepted.status_code == 200
    assert accepted.json()["decided_at"]
    applied = history_client.patch(url, json={"status": "applied"})
    assert applied.status_code == 200
    assert datetime.fromisoformat(
        history_client.patch(url, json={"status": "applied"}).json()["applied_at"]
    ) == datetime.fromisoformat(applied.json()["applied_at"])
    assert history_client.patch(url, json={"status": "rejected"}).status_code == 409
    assert history_client.post(url + "/measure").status_code == 409


def test_measurement_recomputes_the_seed_result(history_client):
    with database() as db:
        row = db.scalar(
            select(Recommendation).where(
                Recommendation.status == "applied", Recommendation.ingredient_id == 2
            )
        )
        identity = row.id
    response = history_client.post(f"/api/v1/recommendations/{identity}/measure")
    assert response.status_code == 200, response.text
    assert response.json()["result"]["actual_monthly_saving"] == 309.6
    assert "causal" in response.json()["result"]["note"]["en"]


def test_forecast_and_ingredient_demand_are_consistent(history_client):
    response = history_client.get("/api/v1/forecast/demand", params={"days": 7})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["model"] == "same_weekday_4week_baseline"
    assert len(body["rows"]) == 92 * 7
    assert all(0 <= r["lower"] <= r["predicted_qty"] <= r["upper"] for r in body["rows"])
    assert all(r["date"] > now().date().isoformat() for r in body["rows"])
    result = history_client.get("/api/v1/forecast/ingredients", params={"days": 7})
    assert result.status_code == 200
    assert len(result.json()["rows"]) == 49
    assert all(
        r["shortfall_qty"] == pytest.approx(max(0, r["required_qty"] - r["on_hand_qty"]))
        for r in result.json()["rows"]
    )
    accuracy = history_client.get("/api/v1/forecast/accuracy")
    assert accuracy.status_code == 200, accuracy.text
    assert accuracy.json()["mape"] == accuracy.json()["baseline_mape"]
    assert len(accuracy.json()["points"]) == 14
    assert history_client.get("/api/v1/forecast/demand", params={"days": 0}).status_code == 422
    assert (
        history_client.get("/api/v1/forecast/demand", params={"start": "2020-01-01"}).status_code
        == 422
    )


def test_purchasing_rounds_packs_and_does_not_mutate_inventory(history_client):
    before = history_client.get("/api/v1/inventory", params={"limit": 500}).json()
    response = history_client.get("/api/v1/recommendations/purchasing", params={"days": 3})
    assert response.status_code == 200, response.text
    rows = response.json()["rows"]
    assert len(rows) == 49
    with database() as db:
        from app.models import Ingredient

        pack_sizes = {i.id: i.pack_size for i in db.scalars(select(Ingredient))}
    for row in rows:
        amount = Decimal(str(row["recommended_qty"]))
        assert amount >= 0
        assert amount % pack_sizes[row["ingredient"]["id"]] == 0
        assert 0 <= row["expiring_before_use"] <= row["on_hand_qty"]
    assert response.json()["total_cost"] == pytest.approx(sum(r["est_cost"] for r in rows))
    assert history_client.get("/api/v1/inventory", params={"limit": 500}).json() == before


def test_simulator_uses_fractions_and_respects_stockout_risk(history_client):
    payload = {
        "menu_item_id": 2,
        "prep_change_pct": 0,
        "portion_change_pct": 0,
        "safety_stock_change_pct": 0,
        "horizon_days": 30,
    }
    baseline = history_client.post("/api/v1/simulate", json=payload)
    assert baseline.status_code == 200, baseline.text
    assert baseline.json()["baseline"] == baseline.json()["scenario"]
    assert baseline.json()["monthly_saving"] == 0
    lower = history_client.post(
        "/api/v1/simulate", json={**payload, "prep_change_pct": -0.15}
    ).json()
    severe = history_client.post(
        "/api/v1/simulate", json={**payload, "prep_change_pct": -0.5}
    ).json()
    assert severe["scenario"]["stockout_risk"] >= lower["scenario"]["stockout_risk"]
    assert severe["risk_level"] == "high"
    assert severe["scenario"]["revenue"] <= severe["baseline"]["revenue"]
    assert severe["assumptions"]
    assert (
        history_client.post(
            "/api/v1/simulate", json={**payload, "prep_change_pct": -15}
        ).status_code
        == 422
    )
    assert (
        history_client.post("/api/v1/simulate", json={**payload, "menu_item_id": 99999}).status_code
        == 404
    )
