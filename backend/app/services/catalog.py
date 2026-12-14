import json
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.errors import DomainError
from app.models import Batch, Ingredient, MenuItem, RecipeItem, StockCount, WasteEntry

DATA_DIR = Path(__file__).resolve().parents[3] / "data" / "seed"


def money(value) -> float:
    return float(Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def name(row):
    return {"ar": row.name_ar, "en": row.name_en}


def ref(row):
    return {"id": row.id, "name": name(row), "unit": row.unit}


def require(db: Session, model, identity):
    row = db.get(model, identity)
    if row is None:
        raise DomainError(404, "not_found", "Item not found", "العنصر غير موجود")
    return row


def ingredient_out(row):
    return {
        **ref(row),
        **{
            k: getattr(row, k)
            for k in (
                "category",
                "unit_cost",
                "shelf_life_days",
                "min_stock",
                "safety_stock",
                "lead_time_days",
                "pack_size",
            )
        },
    }


def named_fields(data):
    fields = data.model_dump(exclude_unset=True)
    localized = fields.pop("name", None)
    if localized:
        fields.update(name_ar=localized["ar"], name_en=localized["en"])
    return fields


def validate_recipe(db, lines):
    for line in lines:
        require(db, Ingredient, line.ingredient_id)


def replace_recipe(db, item, lines):
    validate_recipe(db, lines)
    db.execute(delete(RecipeItem).where(RecipeItem.menu_item_id == item.id))
    db.add_all(
        [
            RecipeItem(menu_item_id=item.id, ingredient_id=line.ingredient_id, qty=line.qty)
            for line in lines
        ]
    )
    db.flush()


def menu_out(db, item):
    recipe = []
    total = Decimal(0)
    rows = db.execute(
        select(RecipeItem, Ingredient)
        .join(Ingredient)
        .where(RecipeItem.menu_item_id == item.id)
        .order_by(Ingredient.id)
    )
    for line, ingredient in rows:
        cost = line.qty * ingredient.unit_cost
        total += cost
        recipe.append({"ingredient": ref(ingredient), "qty": line.qty, "cost": money(cost)})
    return {
        "id": item.id,
        "name": name(item),
        "category": item.category,
        "price": item.price,
        "is_active": item.is_active,
        "is_prepped": item.is_prepped,
        "usual_prep_qty": item.usual_prep_qty,
        "recipe": recipe,
        "food_cost": money(total),
        "food_cost_pct": float(total / item.price) if item.price else 0,
    }


def change_unit(db, item, unit):
    # Existing quantities must never silently change from kg to litres or pieces.
    if unit == item.unit:
        return
    for model in (Batch, RecipeItem, StockCount, WasteEntry):
        if db.scalar(select(model).where(model.ingredient_id == item.id).limit(1)) is not None:
            raise DomainError(
                409,
                "conflict",
                "Unit has existing quantities; create a new ingredient",
                "الوحدة مرتبطة بكميات مسجلة؛ أضف مكوناً جديداً",
            )


def seed_catalog(db):
    """Insert catalog once; reruns preserve edits, stock and real transactions."""
    ingredients = json.loads((DATA_DIR / "ingredients.json").read_text())
    menu = json.loads((DATA_DIR / "menu.json").read_text())
    from app.models import Restaurant

    if db.get(Restaurant, 1) is None:
        db.add(
            Restaurant(
                id=1,
                name_ar=menu["restaurant"]["name"]["ar"],
                name_en=menu["restaurant"]["name"]["en"],
            )
        )
    ingredient_fields = (
        "unit",
        "category",
        "unit_cost",
        "shelf_life_days",
        "min_stock",
        "safety_stock",
        "lead_time_days",
        "pack_size",
    )
    for raw in ingredients:
        if db.get(Ingredient, raw["id"]) is None:
            db.add(
                Ingredient(
                    id=raw["id"],
                    name_ar=raw["name"]["ar"],
                    name_en=raw["name"]["en"],
                    **{k: raw[k] for k in ingredient_fields},
                )
            )
    db.flush()
    category_demand = {c["key"]: Decimal(str(c["weekday_demand"])) for c in menu["categories"]}
    weights = {
        key: sum(Decimal(str(i["popularity"])) for i in menu["items"] if i["category"] == key)
        for key in category_demand
    }
    for raw in menu["items"]:
        if db.get(MenuItem, raw["id"]) is not None:
            continue
        db.add(
            MenuItem(
                id=raw["id"],
                name_ar=raw["name"]["ar"],
                name_en=raw["name"]["en"],
                category=raw["category"],
                price=raw["price"],
                is_prepped=raw["is_prepped"],
                popularity=raw["popularity"],
                usual_prep_qty=(
                    round(
                        Decimal("1.25")
                        * category_demand[raw["category"]]
                        * Decimal(str(raw["popularity"]))
                        / weights[raw["category"]]
                    )
                    if raw["is_prepped"]
                    else None
                ),
            )
        )
        db.flush()
        db.add_all(
            [
                RecipeItem(
                    menu_item_id=raw["id"], ingredient_id=line["ingredient_id"], qty=line["qty"]
                )
                for line in raw["recipe"]
            ]
        )
    db.flush()
    # Explicit seed IDs do not advance PostgreSQL identity sequences automatically.
    if db.bind.dialect.name == "postgresql":
        from sqlalchemy import text

        for table in ("restaurants", "ingredients", "menu_items"):
            db.execute(
                text(
                    f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                    f"GREATEST((SELECT MAX(id) FROM {table}), 1))"
                )
            )
    return menu
