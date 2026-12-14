from sqlalchemy import select

from app.models import RecipeItem
from app.services.inventory import now
from tests.helpers import database
from tests.test_core import buy


def test_risk_to_special_to_recorded_sales(client):
    with database() as db:
        line = db.scalars(select(RecipeItem).where(RecipeItem.ingredient_id == 3)).first()
        assert line is not None
        dish_id, per_plate = line.menu_item_id, line.qty
        ingredient_ids = list(
            db.scalars(select(RecipeItem.ingredient_id).where(RecipeItem.menu_item_id == dish_id))
        )
    for ingredient_id in ingredient_ids:
        buy(client, ingredient_id=ingredient_id, qty=40, days=0)

    result = client.get("/api/v1/recommendations/use-it-up?days=3")
    assert result.status_code == 200, result.text
    assert any(
        item["ingredient"]["id"] == 3 and item["at_risk_qty"] == 40
        for item in result.json()["items"]
    )
    post = {"menu_item_id": dish_id, "ingredient_id": 3, "discount_pct": 0.25, "target_portions": 5}
    created = client.post("/api/v1/specials", json=post)
    assert created.status_code == 201, created.text
    offer = created.json()
    assert offer["special_price"] == round(offer["price"] * 0.75, 2)
    assert offer in client.get("/api/v1/specials?status=active").json()
    assert client.post("/api/v1/specials", json=post).status_code == 409

    normal = {"menu_item_id": dish_id, "qty": 3}
    linked = {"menu_item_id": dish_id, "qty": 2, "special_id": offer["id"]}
    assert client.post("/api/v1/sales", json={"lines": [normal, linked]}).status_code == 201
    summary = client.get(
        "/api/v1/sales/summary", params={"from": str(now().date()), "to": str(now().date())}
    ).json()
    assert summary["totals"]["revenue"] == round(3 * offer["price"] + 2 * offer["special_price"], 2)
    ended = client.patch(f"/api/v1/specials/{offer['id']}", json={"status": "ended"})
    assert ended.status_code == 200, ended.text
    assert ended.json()["result"] == {
        "portions_sold": 2,
        "qty_used": float(2 * per_plate),
        "value_saved": round(float(2 * per_plate * 38), 2),
    }
    assert client.post("/api/v1/sales", json={"lines": [linked]}).status_code == 409
    assert client.get("/api/v1/specials?status=active").json() == []
    assert client.get("/api/v1/specials?status=ended").json() == [ended.json()]


def test_dish_ideas_reject_unavailable_stock_and_price_valid_recipe(client, monkeypatch):
    import json

    from app.ai import llm

    buy(client, ingredient_id=1, qty=7, cost=2, days=0)
    buy(client, ingredient_id=3, qty=3, cost=38, days=0)
    assert (
        client.post(
            "/api/v1/recommendations/use-it-up/ideas", json={"ingredient_ids": [999]}
        ).status_code
        == 422
    )

    base = {
        "name": {"ar": "بيتزا الجبنة", "en": "Cheese pizza"},
        "description": {"ar": "عجينة وجبنة", "en": "Dough and cheese"},
        "category": "pizza",
    }
    recipe = [{"ingredient_id": 1, "qty": 1}, {"ingredient_id": 3, "qty": 0.15}]
    draft = {
        "ideas": [
            {**base, "recipe": [{"ingredient_id": 999, "qty": 1}, recipe[1]]},
            {**base, "recipe": recipe},
        ]
    }
    monkeypatch.setattr(llm, "complete", lambda *_args, **_kwargs: {"content": json.dumps(draft)})
    result = client.post("/api/v1/recommendations/use-it-up/ideas", json={"ingredient_ids": [3]})
    assert result.status_code == 200, result.text
    (idea,) = result.json()["ideas"]
    assert idea["cost_per_plate"] == 7.70
    assert idea["suggested_price"] == 26
    assert [line["at_risk"] for line in idea["recipe"]] == [False, True]

    created = client.post(
        "/api/v1/menu-items",
        json={
            "name": idea["name"],
            "category": "pizza",
            "price": 26,
            "is_prepped": False,
            "is_active": False,
            "recipe": recipe,
        },
    )
    assert created.status_code == 201 and created.json()["is_active"] is False
