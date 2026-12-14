from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import delete

from app.models import Batch, Sale, StockCount, WasteEntry
from app.services.inventory import now
from app.services.ledger import midnight
from tests.helpers import database


def scenario(client, closing=True):
    day = now().date() - timedelta(days=5)
    menu_ids = []
    for per_unit in (0.25, 0.2):
        response = client.post(
            "/api/v1/menu-items",
            json={
                "name": {"ar": "وجبة اختبار", "en": "Test meal"},
                "category": "main",
                "price": 40,
                "is_prepped": False,
                "recipe": [{"ingredient_id": 3, "qty": per_unit}],
            },
        )
        assert response.status_code == 201, response.text
        menu_ids.append(response.json()["id"])
    with database() as db:
        db.add(
            StockCount(
                ingredient_id=3, counted_qty=100, counted_at=midnight(day) - timedelta(minutes=1)
            )
        )
        if closing:
            db.add(
                StockCount(
                    ingredient_id=3,
                    counted_qty=35,
                    counted_at=midnight(day + timedelta(days=1)) - timedelta(minutes=1),
                )
            )
        db.add_all(
            [
                Sale(
                    menu_item_id=i,
                    sold_at=midnight(day) + timedelta(hours=12),
                    qty=qty,
                    unit_price=40,
                )
                for i, qty in zip(menu_ids, (100, 150), strict=True)
            ]
        )
        db.add(
            WasteEntry(
                ingredient_id=3,
                qty=4,
                unit_cost=38,
                cost=152,
                reason="prep_error",
                stage="prep",
                source="manual",
                logged_at=midnight(day) + timedelta(hours=18),
            )
        )
    return {"from": day.isoformat(), "to": day.isoformat()}


def test_measured_gap_does_not_double_count_recorded_waste(client):
    period = scenario(client)
    response = client.get("/api/v1/analytics/consumption", params=period)
    assert response.status_code == 200, response.text
    row = next(r for r in response.json()["rows"] if r["ingredient"]["id"] == 3)
    assert row["expected_qty"] == 55
    assert row["actual_qty"] == 65
    assert row["recorded_waste_qty"] == 4
    assert row["variance_qty"] == 10
    assert row["unexplained_qty"] == 6
    assert row["unexplained_cost"] == 228
    assert row["variance_pct"] == pytest.approx(10 / 55)
    assert row["data_quality"] == "measured"
    assert row["status"] == "alert"


def test_missing_count_projects_stock_and_marks_estimate(client):
    period = scenario(client, closing=False)
    row = client.get("/api/v1/analytics/consumption/3", params=period).json()["summary"]
    assert row["actual_qty"] == 59
    assert row["unexplained_qty"] == 0
    assert row["data_quality"] == "estimated"


def test_purchases_enter_measured_consumption_once(client):
    period = scenario(client)
    with database() as db:
        db.add(
            Batch(
                ingredient_id=3,
                qty_received=10,
                qty_remaining=10,
                unit_cost=38,
                received_at=midnight(now().date() - timedelta(days=5)) + timedelta(hours=8),
                expires_at=now().date() + timedelta(days=2),
            )
        )
    row = client.get("/api/v1/analytics/consumption/3", params=period).json()["summary"]
    assert row["actual_qty"] == 75
    assert row["unexplained_qty"] == 16


def test_sales_groups_and_financial_kpis(client):
    period = scenario(client)
    for group in ("day", "menu_item", "hour"):
        response = client.get("/api/v1/sales/summary", params={**period, "group_by": group})
        assert response.status_code == 200, response.text
        assert response.json()["totals"] == {"qty": 250, "revenue": 10000}
    response = client.get("/api/v1/analytics/overview", params=period)
    assert response.status_code == 200, response.text
    kpis = response.json()["kpis"]
    assert kpis["sales_total"]["value"] == 10000
    assert kpis["actual_food_cost"]["value"] == 2470  # 65 kg × 38
    assert kpis["waste_cost"]["value"] == 152
    assert kpis["waste_pct"]["value"] == pytest.approx(152 / 2470)
    assert kpis["food_cost_pct"]["value"] == 0.247
    assert all(kpi["previous"] is None for kpi in kpis.values())
    assert all(kpi["delta_pct"] is None for kpi in kpis.values())


def test_breakdowns_preserve_cost_and_do_not_mix_units(client):
    period = scenario(client)
    for by in ("ingredient", "reason", "stage", "weekday", "hour", "menu_item", "shift"):
        response = client.get("/api/v1/analytics/waste-breakdown", params={**period, "by": by})
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["total_cost"] == 152
        assert sum(Decimal(str(r["cost"])) for r in body["rows"]) == Decimal(152)
        assert sum(r["share"] for r in body["rows"]) == pytest.approx(1)
        assert all(r["qty"] is None for r in body["rows"]) if by != "ingredient" else True


def test_detail_sums_and_trend_zero_filling(client):
    period = scenario(client)
    start = now().date() - timedelta(days=7)
    end = now().date() - timedelta(days=1)
    params = {"from": start.isoformat(), "to": end.isoformat()}
    detail = client.get("/api/v1/analytics/consumption/3", params=params).json()
    assert len(detail["daily"]) == 7
    assert sum(r["expected_qty"] for r in detail["daily"]) == detail["summary"]["expected_qty"]
    for interval in ("day", "week"):
        response = client.get(
            "/api/v1/analytics/waste-trend", params={**params, "interval": interval}
        )
        assert response.status_code == 200, response.text
        points = response.json()["points"]
        assert sum(p["waste_cost"] for p in points) == 152
        assert sum(p["sales_total"] for p in points) == 10000
        if interval == "day":
            assert len(points) == 7
            assert sum(p["waste_cost"] == 0 for p in points) == 6
    assert period["from"] in [d["date"] for d in detail["daily"]]


def test_local_midnight_and_no_sales_denominators(client):
    period = scenario(client)
    day = now().date() - timedelta(days=5)
    with database() as db:
        db.execute(delete(Sale))
        db.add(
            Sale(
                menu_item_id=1, qty=1, unit_price=10, sold_at=midnight(day) - timedelta(minutes=30)
            )
        )
        db.add(
            Sale(
                menu_item_id=1, qty=2, unit_price=10, sold_at=midnight(day) + timedelta(minutes=30)
            )
        )
    result = client.get("/api/v1/sales/summary", params=period).json()
    assert result["totals"]["revenue"] == 20
    params = {
        "from": (day - timedelta(days=20)).isoformat(),
        "to": (day - timedelta(days=20)).isoformat(),
    }
    result = client.get("/api/v1/analytics/overview", params=params)
    assert result.status_code == 200
    assert result.json()["kpis"]["waste_pct"]["value"] == 0
    row = client.get("/api/v1/analytics/consumption/3", params=params).json()["summary"]
    assert row["variance_pct"] is None
    assert client.get("/api/v1/analytics/consumption/9999", params=params).status_code == 404


def test_history_seed_refuses_to_replace_entered_data(client):
    from app.errors import DomainError
    from app.seed.history import seed_history

    scenario(client)
    with pytest.raises(DomainError) as exc:
        with database() as db:
            seed_history(db)
    assert exc.value.status == 409
    assert client.get("/api/v1/menu-items", params={"limit": 500}).json()["total"] == 94


def test_actual_projection_uses_last_earlier_count(client):
    day = now().date() - timedelta(days=5)
    period = scenario(client)
    with database() as db:
        # Remove the opening boundary count, retain an earlier anchor, and add a
        # purchase before the requested period. Opening stock projects to 100 kg.
        db.execute(delete(StockCount).where(StockCount.counted_at < midnight(day)))
        db.add(
            StockCount(
                ingredient_id=3, counted_qty=90, counted_at=midnight(day - timedelta(days=2))
            )
        )
        db.add(
            Batch(
                ingredient_id=3,
                qty_received=10,
                qty_remaining=10,
                unit_cost=38,
                received_at=midnight(day - timedelta(days=1)) + timedelta(hours=8),
                expires_at=now().date() + timedelta(days=1),
            )
        )
    response = client.get("/api/v1/analytics/consumption/3", params=period)
    assert response.status_code == 200, response.text
    row = response.json()["summary"]
    assert row["actual_qty"] == 65
    assert row["unexplained_qty"] == 6
    assert row["data_quality"] == "estimated"


def test_forecast_accuracy_is_walk_forward_without_future_leakage(client):
    today = now().date()
    with database() as db:
        for n in range(35, 0, -1):
            db.add(
                Sale(
                    menu_item_id=1,
                    qty=200 if n <= 7 else 100,
                    unit_price=35,
                    sold_at=midnight(today - timedelta(days=n)) + timedelta(hours=12),
                )
            )
    response = client.get(
        "/api/v1/analytics/overview",
        params={
            "from": (today - timedelta(days=7)).isoformat(),
            "to": (today - timedelta(days=1)).isoformat(),
        },
    )
    assert response.status_code == 200, response.text
    # 7 exact predictions, then 7 predictions of 100 against actual 200:
    # MAPE = (7*0 + 7*0.5)/14 = 0.25; accuracy = 0.75.
    assert response.json()["kpis"]["forecast_accuracy"]["value"] == 0.75
