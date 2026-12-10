from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

import pytest

from app.ml.forecast import Demand
from app.models import Batch, Sale
from app.services.inventory import now
from tests.helpers import database


def test_cold_start_does_not_invent_forecasts_or_anomalies(client):
    assert client.get("/api/v1/forecast/demand").status_code == 409
    response = client.post("/api/v1/anomalies/run")
    assert response.status_code == 200
    assert response.json() == {"created": 0, "updated": 0}
    assert client.get("/api/v1/anomalies").json()["total"] == 0


@pytest.mark.parametrize("expires,days,expected", [(10, 1, 18), (1, 2, 22)])
def test_purchasing_formula_handles_expiry_and_safety_stock(
    client, monkeypatch, expires, days, expected
):
    today = now().date()
    with database() as db:
        db.add(Sale(menu_item_id=2, qty=1, unit_price=30, sold_at=now() - timedelta(days=1)))
        if days == 1:
            db.add(
                Batch(
                    ingredient_id=3,
                    qty_received=10,
                    qty_remaining=10,
                    unit_cost=38,
                    received_at=now(),
                    expires_at=today + timedelta(days=expires),
                )
            )
        else:
            for qty, expiry in ((5, 1), (5, 10)):
                db.add(
                    Batch(
                        ingredient_id=3,
                        qty_received=qty,
                        qty_remaining=qty,
                        unit_cost=38,
                        received_at=now(),
                        expires_at=today + timedelta(days=expiry),
                    )
                )

    def needs(self, start, horizon):
        result = defaultdict(lambda: defaultdict(Decimal))
        result[start][3] = Decimal(25 if days == 1 else 1)
        if days == 2:
            result[start + timedelta(days=1)][3] = Decimal(24)
        return result

    monkeypatch.setattr(Demand, "needs", needs)
    response = client.get("/api/v1/recommendations/purchasing", params={"days": days})
    assert response.status_code == 200, response.text
    row = next(r for r in response.json()["rows"] if r["ingredient"]["id"] == 3)
    assert row["forecast_need"] == 25
    assert row["on_hand_qty"] == 10
    assert row["safety_stock"] == 3
    assert row["recommended_qty"] == expected
    assert row["expiring_before_use"] == (0 if days == 1 else 4)


def test_unsupported_branch_cannot_be_silently_mislabeled(client):
    assert client.get("/api/v1/inventory", params={"branch_id": 1}).status_code == 200
    response = client.get(
        "/api/v1/inventory", params={"branch_id": 2}, headers={"Origin": "http://localhost:5173"}
    )
    assert response.status_code == 422
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.json()["error"]["code"] == "validation_error"
