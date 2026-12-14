from datetime import timedelta

from app.services.inventory import now


def buy(client, ingredient_id=3, qty=10, days=3, cost=38):
    response = client.post(
        "/api/v1/inventory/purchases",
        json={
            "ingredient_id": ingredient_id,
            "qty": qty,
            "unit_cost": cost,
            "expires_at": (now().date() + timedelta(days=days)).isoformat(),
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def stock(client, ingredient_id=3):
    return next(
        i
        for i in client.get("/api/v1/inventory").json()["items"]
        if i["ingredient"]["id"] == ingredient_id
    )


def waste(client, qty=1, ingredient_id=3):
    return client.post(
        "/api/v1/waste",
        json={"ingredient_id": ingredient_id, "qty": qty, "reason": "prep_error", "stage": "prep"},
    )


def test_seed_health_categories_and_numbers(client):
    assert client.get("/api/v1/health").json()["llm"] == "unavailable"
    assert client.get("/api/v1/ingredients").json()["total"] == 49
    menu = client.get("/api/v1/menu-items", params={"limit": 500}).json()
    assert menu["total"] == 92
    assert len(client.get("/api/v1/menu-categories").json()["items"]) == 18
    assert isinstance(menu["items"][0]["price"], float)
    settings = client.get("/api/v1/settings").json()
    assert settings["timezone"] == "Asia/Hebron"
    assert settings["data_sources"] == {"seed": False, "app": False, "import": False}


def test_fefo_waste_delete_restores_exact_batches(client):
    later = buy(client, qty=4, days=7)
    first = buy(client, qty=2, days=1)
    response = waste(client, qty=3)
    assert response.status_code == 201, response.text
    entry = response.json()
    assert entry["cost"] == 114
    batches = {b["id"]: b["qty_remaining"] for b in stock(client)["batches"]}
    assert batches[first["id"]] == 0
    assert batches[later["id"]] == 3
    client.patch("/api/v1/ingredients/3", json={"unit_cost": 40})
    today = now().date().isoformat()
    listing = client.get("/api/v1/waste", params={"from": today, "to": today}).json()
    assert listing["total_cost"] == 114  # Cost snapshot survives price changes.
    assert client.delete(f"/api/v1/waste/{entry['id']}").status_code == 204
    assert stock(client)["on_hand_qty"] == 6
    assert client.delete(f"/api/v1/waste/{entry['id']}").status_code == 404
    assert stock(client)["on_hand_qty"] == 6


def test_insufficient_waste_rolls_back(client):
    buy(client, qty=1)
    response = waste(client, qty=2)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"
    assert stock(client)["on_hand_qty"] == 1


def test_sale_is_atomic_across_recipe_ingredients(client):
    item = client.get("/api/v1/menu-items/2").json()
    first_id = item["recipe"][0]["ingredient"]["id"]
    buy(client, ingredient_id=first_id, qty=10)
    response = client.post("/api/v1/sales", json={"lines": [{"menu_item_id": 2, "qty": 1}]})
    assert response.status_code == 409
    assert stock(client, first_id)["on_hand_qty"] == 10
    for line in item["recipe"][1:]:
        buy(client, ingredient_id=line["ingredient"]["id"], qty=10)
    response = client.post("/api/v1/sales", json={"lines": [{"menu_item_id": 2, "qty": 2}]})
    assert response.status_code == 201, response.text
    assert stock(client, first_id)["on_hand_qty"] == 10 - 2 * item["recipe"][0]["qty"]


def test_recipe_edit_and_invalid_replacement_are_atomic(client):
    original = client.get("/api/v1/menu-items/2").json()
    response = client.put(
        "/api/v1/menu-items/2/recipe",
        json={"lines": [{"ingredient_id": 3, "qty": 0.25}, {"ingredient_id": 9999, "qty": 1}]},
    )
    assert response.status_code == 404
    assert client.get("/api/v1/menu-items/2").json() == original
    response = client.put(
        "/api/v1/menu-items/2/recipe", json={"lines": [{"ingredient_id": 3, "qty": 0.25}]}
    )
    assert response.status_code == 200
    assert response.json()["food_cost"] == 9.5
    assert client.patch("/api/v1/ingredients/3", json={"unit": "l"}).status_code == 409


def test_create_after_explicit_seed_ids_and_pagination(client):
    ingredient = client.get("/api/v1/ingredients").json()["items"][0]
    ingredient.pop("id")
    response = client.post("/api/v1/ingredients", json=ingredient)
    assert response.status_code == 201, response.text
    assert response.json()["id"] > 49
    menu = client.post(
        "/api/v1/menu-items",
        json={
            "name": {"ar": "طبق", "en": "Dish"},
            "category": "main",
            "price": 20,
            "is_prepped": False,
            "recipe": [{"ingredient_id": response.json()["id"], "qty": 1}],
        },
    )
    assert menu.status_code == 201, menu.text
    assert menu.json()["id"] > 92
    assert len(client.get("/api/v1/ingredients", params={"limit": 1}).json()["items"]) == 1


def test_validation_dates_quantities_and_error_shapes(client):
    assert buy(client)["qty_remaining"] == 10
    for qty in (0, -1, 0.0001):
        response = waste(client, qty=qty)
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "validation_error"
    assert client.get("/api/v1/ingredients", params={"limit": 0}).status_code == 422
    assert (
        client.get("/api/v1/waste", params={"from": "2026-12-08", "to": "2026-12-01"}).status_code
        == 422
    )
    assert client.patch("/api/v1/ingredients/3", json={"unit_cost": None}).status_code == 422
    response = client.post(
        "/api/v1/inventory/purchases",
        json={"ingredient_id": 3, "qty": 1, "unit_cost": 38, "received_at": "2026-01-01T10:00:00"},
    )
    assert response.status_code == 422
    assert client.get("/api/v1/no-such-route").json()["error"]["code"] == "not_found"


def test_stock_count_is_measurement_not_second_stock_deduction(client):
    buy(client)
    response = client.post("/api/v1/inventory/counts", json={"ingredient_id": 3, "counted_qty": 8})
    assert response.status_code == 201
    assert stock(client)["on_hand_qty"] == 10
    assert (
        client.post(
            "/api/v1/inventory/counts", json={"ingredient_id": 3, "counted_qty": -1}
        ).status_code
        == 422
    )


def test_expiring_stock_and_filters(client):
    buy(client, qty=2, days=1)
    buy(client, qty=5, days=7)
    result = client.get("/api/v1/inventory/expiring", params={"days": 3})
    assert result.status_code == 200, result.text
    item = result.json()["items"][0]
    assert item["at_risk_qty"] == 2
    assert item["value"] == 76
    assert item["forecast_need_until_expiry"] == 0
    assert item["use_in"]
    assert "insufficient" in item["suggestion"]["en"]
    filtered = client.get("/api/v1/inventory", params={"status": "ok"}).json()
    assert all(i["status"] == "ok" for i in filtered["items"])
    assert client.get("/api/v1/inventory/expiring", params={"days": -1}).status_code == 422


def test_seed_is_repeatable_and_preserves_edits(client):
    from app.db import get_db
    from app.main import app
    from app.services.catalog import seed_catalog

    buy(client, qty=3)
    client.patch("/api/v1/ingredients/3", json={"unit_cost": 42})
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    seed_catalog(db)
    try:
        next(dependency)
    except StopIteration:
        pass
    assert client.get("/api/v1/ingredients").json()["total"] == 49
    assert stock(client)["on_hand_qty"] == 3
    assert stock(client)["ingredient"]["unit_cost"] == 42


def test_future_expiry_and_unknown_ids(client):
    response = client.post(
        "/api/v1/inventory/purchases",
        json={
            "ingredient_id": 3,
            "qty": 1,
            "unit_cost": 38,
            "expires_at": (now().date() - timedelta(days=1)).isoformat(),
        },
    )
    assert response.status_code == 422
    response = client.post(
        "/api/v1/inventory/purchases",
        json={
            "ingredient_id": 9999,
            "qty": 1,
            "unit_cost": 38,
        },
    )
    assert response.status_code == 404
    response = client.post(
        "/api/v1/sales",
        json={
            "sold_at": (now() + timedelta(days=1)).isoformat(),
            "lines": [{"menu_item_id": 2, "qty": 1}],
        },
    )
    assert response.status_code == 422
    assert client.get("/api/v1/menu-items/9999").status_code == 404


def test_cors_and_openapi(client):
    response = client.options(
        "/api/v1/inventory/purchases",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,accept-language",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert client.get("/openapi.json").status_code == 200
    assert client.get("/docs").status_code == 200


def test_postgres_concurrent_waste_cannot_oversell(client):
    import os
    from concurrent.futures import ThreadPoolExecutor

    import pytest

    if not os.getenv("TEST_DATABASE_URL", "").startswith("postgresql"):
        pytest.skip("Row locking requires PostgreSQL")
    buy(client, qty=1)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: waste(client, qty=0.75), range(2)))
    assert sorted(r.status_code for r in responses) == [201, 409]
    assert stock(client)["on_hand_qty"] == 0.25
