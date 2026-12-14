from pydantic import SecretStr

from app.config import get_settings
from tests.test_core import buy


def test_branch_report_and_alerts_follow_the_seed_ledger(history_client):
    client = history_client
    branches = client.get("/api/v1/branches").json()
    assert [branch["id"] for branch in branches] == [1]
    report = client.get("/api/v1/reports/summary?period=week")
    assert report.status_code == 200, report.text
    report = report.json()
    baseline = client.get("/api/v1/analytics/overview", params=report["period"]).json()
    comparison = client.get("/api/v1/analytics/branches", params=report["period"]).json()
    assert report["kpis"] == baseline["kpis"]
    assert comparison["rows"][0]["waste_cost"] == baseline["kpis"]["waste_cost"]["value"]
    alerts = client.get("/api/v1/alerts").json()
    assert alerts["items"]
    first = alerts["items"][0]["id"]
    updated = client.patch(f"/api/v1/alerts/{first}", json={"read": True})
    assert updated.status_code == 200 and updated.json()["read"] is True
    assert first not in [
        a["id"] for a in client.get("/api/v1/alerts?status=unread").json()["items"]
    ]


def test_scale_assigns_once_and_uses_existing_waste_ledger(client, monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "iot_device_token", SecretStr("test-scale"))
    reading_data = {"device_id": "test-scale", "weight_kg": 0.5}
    assert client.post("/api/v1/iot/readings", json=reading_data).status_code == 403
    buy(client)
    reading = client.post(
        "/api/v1/iot/readings", headers={"X-Device-Token": "test-scale"}, json=reading_data
    )
    assert reading.status_code == 201, reading.text
    path = f"/api/v1/iot/readings/{reading.json()['id']}"
    assignment = {"ingredient_id": 3, "reason": "prep_error", "stage": "prep"}
    response = client.post(path + "/assign", json=assignment)
    assert response.status_code == 201, response.text
    assert response.json()["cost"] == 19
    assert response.json()["source"] == "iot"
    assert client.post(path + "/assign", json=assignment).status_code == 409
    assert client.get("/api/v1/iot/readings").json()["total"] == 0
