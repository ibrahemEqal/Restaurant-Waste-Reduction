from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.config import get_settings
from app.models import Batch, Recommendation, Sale, StockCount, WasteEntry
from app.seed.history import plan_history, seed_history
from app.services.inventory import TZ, aware, now
from tests.conftest import client_context
from tests.helpers import database


@pytest.fixture(scope="module")
def history_client():
    with client_context(history=True) as test_client:
        yield test_client


def last(days):
    today = now().date()
    return {
        "from": (today - timedelta(days=days)).isoformat(),
        "to": (today - timedelta(days=1)).isoformat(),
    }


def test_s1_thursday_consumption_gap_has_evidence(history_client):
    response = history_client.get("/api/v1/analytics/consumption/3", params=last(42))
    assert response.status_code == 200, response.text
    body = response.json()
    thursday = next(r for r in body["by_weekday"] if r["weekday"] == 4)
    others = [r["avg_variance_pct"] for r in body["by_weekday"] if r["weekday"] != 4]
    assert thursday["avg_variance_pct"] > 0.2
    assert thursday["avg_variance_pct"] > sum(others) / len(others) + 0.15
    assert body["summary"]["unexplained_qty"] > 0
    assert body["summary"]["data_quality"] == "measured"


def test_s2_pizza_dough_has_repeated_overproduction(history_client):
    response = history_client.get(
        "/api/v1/waste",
        params={**last(30), "ingredient_id": 1, "reason": "overproduction", "limit": 500},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] >= 15
    assert body["total_cost"] > 100


def test_s3_ravioli_batch_can_be_rescued(history_client):
    response = history_client.get("/api/v1/inventory/expiring", params={"days": 3, "limit": 500})
    assert response.status_code == 200, response.text
    batch = next(
        b
        for b in response.json()["items"]
        if b["ingredient"]["id"] == 32
        and b["batch"]["qty_received"] == 3
        and b["batch"]["days_to_expiry"] == 2
    )
    assert batch["batch"]["qty_remaining"] == 3
    assert batch["forecast_need_until_expiry"] < 3
    assert batch["at_risk_qty"] > 0
    assert batch["value"] == 135
    assert batch["use_in"]


def test_s4_arugula_spoilage_tripled(history_client):
    recent = history_client.get(
        "/api/v1/waste", params={**last(14), "ingredient_id": 24, "reason": "spoilage"}
    ).json()
    today = now().date()
    earlier = history_client.get(
        "/api/v1/waste",
        params={
            "from": (today - timedelta(days=28)).isoformat(),
            "to": (today - timedelta(days=15)).isoformat(),
            "ingredient_id": 24,
            "reason": "spoilage",
        },
    ).json()
    assert recent["total_cost"] == pytest.approx(earlier["total_cost"] * 3)


def test_s5_worse_week_and_mozzarella_largest(history_client):
    response = history_client.get("/api/v1/analytics/overview", params=last(7))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["kpis"]["waste_cost"]["delta_pct"] == pytest.approx(0.18, abs=0.04)
    assert body["top_waste_ingredients"][0]["ingredient"]["id"] == 3
    assert 400 <= body["top_waste_ingredients"][0]["cost"] <= 450


def test_s6_saving_comes_from_before_after_records(history_client):
    with database() as db:
        recommendation = db.scalar(select(Recommendation).where(Recommendation.status == "applied"))
        applied = aware(recommendation.applied_at).astimezone(TZ).date()
        start = applied - timedelta(days=14)
        end = applied + timedelta(days=14)
        rows = list(db.scalars(select(WasteEntry).where(WasteEntry.ingredient_id == 2)))
        before = sum(
            (w.cost for w in rows if start <= aware(w.logged_at).astimezone(TZ).date() < applied),
            Decimal(0),
        )
        after = sum(
            (w.cost for w in rows if applied <= aware(w.logged_at).astimezone(TZ).date() < end),
            Decimal(0),
        )
        expected = (before - after) / 14 * 30
        assert recommendation.actual_monthly_saving == expected.quantize(Decimal("0.01"))
        assert 300 <= recommendation.actual_monthly_saving <= 320
    body = history_client.get("/api/v1/analytics/overview", params=last(30)).json()
    assert body["kpis"]["realized_savings"]["value"] == pytest.approx(float(expected))
    assert body["kpis"]["estimated_savings"]["value"] > 0
    assert body["kpis"]["estimated_savings"]["previous"] is None


def test_s7_weekend_and_daypart_seasonality(history_client):
    data = history_client.get("/api/v1/sales/summary", params=last(90)).json()
    weekend, weekday = [], []
    from datetime import date

    for row in data["rows"]:
        (weekend if date.fromisoformat(row["key"]).weekday() in (4, 5) else weekday).append(
            row["qty"]
        )
    assert sum(weekend) / len(weekend) > 1.15 * sum(weekday) / len(weekday)
    response = history_client.get("/api/v1/sales/summary", params={**last(90), "group_by": "hour"})
    assert len(response.json()["rows"]) >= 8


def test_s8_drink_costs_follow_recipes(history_client):
    response = history_client.get("/api/v1/menu-items", params={"category": "milkshake"})
    assert response.status_code == 200
    rows = response.json()["items"]
    assert sum(r["food_cost_pct"] for r in rows) / len(rows) > 0.35


def test_history_balances_batches_and_covers_90_days(history_client):
    with database() as db:
        count = db.scalar(select(func.count()).select_from(Sale))
        assert count > 10000
        assert db.scalar(select(func.count()).select_from(StockCount)) == 49 * 91
        batches = list(db.scalars(select(Batch)))
        for batch in batches:
            assert 0 <= batch.qty_remaining <= batch.qty_received
        seed_history(db)
        assert db.scalar(select(func.count()).select_from(Sale)) == count
    response = history_client.get("/api/v1/analytics/overview", params=last(90))
    assert response.status_code == 200
    assert response.json()["kpis"]["waste_cost"]["previous"] is None


def test_generator_is_deterministic():
    import json

    from app.services.catalog import DATA_DIR

    ingredients = json.loads((DATA_DIR / "ingredients.json").read_text())
    menu = json.loads((DATA_DIR / "menu.json").read_text())
    assert plan_history(now().date(), ingredients, menu) == plan_history(
        now().date(), ingredients, menu
    )


def test_demo_reset_is_guarded_and_reproducible(history_client, monkeypatch):
    assert history_client.post("/api/v1/demo/reset").status_code == 404
    before = history_client.get("/api/v1/analytics/overview", params=last(7)).json()
    monkeypatch.setattr(get_settings(), "demo_mode", True)
    reset = history_client.post("/api/v1/demo/reset")
    assert reset.status_code == 200, reset.text
    after = history_client.get("/api/v1/analytics/overview", params=last(7)).json()
    assert after == before
