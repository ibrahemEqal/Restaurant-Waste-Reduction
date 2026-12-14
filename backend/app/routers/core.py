from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app import schemas as s
from app.config import get_settings
from app.db import get_db
from app.errors import DomainError
from app.models import (
    Batch,
    Ingredient,
    MenuItem,
    RecipeItem,
    Restaurant,
    Sale,
    StockCount,
    WasteAllocation,
    WasteEntry,
)
from app.services import specials
from app.services.catalog import (
    DATA_DIR,
    change_unit,
    ingredient_out,
    menu_out,
    money,
    name,
    named_fields,
    ref,
    replace_recipe,
    require,
    validate_recipe,
)
from app.services.inventory import (
    TZ,
    aware,
    batch_out,
    consume,
    event_time,
    inventory_item,
    lock_ingredient,
    now,
    purchase,
    restore_waste,
)

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(get_db, scope="function")]
Limit = Annotated[int, Query(ge=1, le=500)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/health", response_model=s.HealthOut)
def health(db: DB):
    db.execute(text("SELECT 1"))
    from app.ai.llm import observed_available

    return {
        "status": "ok",
        "version": "0.1.0",
        "db": "ok",
        "llm": "ok" if observed_available() else "unavailable",
    }


@router.get("/settings", response_model=s.SettingsOut)
def settings(db: DB):
    restaurant = require(db, Restaurant, 1)
    times = []
    sources = set()
    for model, column in (
        (Sale, Sale.sold_at),
        (WasteEntry, WasteEntry.logged_at),
        (Batch, Batch.received_at),
        (StockCount, StockCount.counted_at),
    ):
        earliest, latest = db.execute(select(func.min(column), func.max(column))).one()
        times.extend(aware(v).astimezone(TZ).date() for v in (earliest, latest) if v)
        sources.update(db.scalars(select(model.data_source).distinct()))
    today = now().date()
    return {
        "restaurant": {"id": restaurant.id, "name": name(restaurant)},
        "currency": restaurant.currency,
        "timezone": restaurant.timezone,
        "today": today,
        "data_range": {"from": min(times, default=today), "to": max(times, default=today)},
        "data_sources": {k: k in sources for k in ("seed", "import", "app")},
        "demo_mode": get_settings().demo_mode,
    }


@router.get("/ingredients", response_model=s.Page[s.IngredientOut])
def ingredients(db: DB, limit: Limit = 50, offset: Offset = 0):
    rows = db.scalars(select(Ingredient).order_by(Ingredient.id).offset(offset).limit(limit))
    return {
        "items": [ingredient_out(i) for i in rows],
        "total": db.scalar(select(func.count()).select_from(Ingredient)),
    }


@router.post("/ingredients", response_model=s.IngredientOut, status_code=201)
def create_ingredient(data: s.IngredientCreate, db: DB):
    row = Ingredient(**named_fields(data))
    db.add(row)
    db.flush()
    return ingredient_out(row)


@router.patch("/ingredients/{identity}", response_model=s.IngredientOut)
def update_ingredient(identity: int, data: s.IngredientPatch, db: DB):
    row = lock_ingredient(db, identity)
    if data.unit is not None:
        change_unit(db, row, data.unit)
    for key, value in named_fields(data).items():
        setattr(row, key, value)
    db.flush()
    return ingredient_out(row)


@router.get("/inventory", response_model=s.Page[s.InventoryOut])
def inventory(
    db: DB, status: Literal["ok", "low", "out"] | None = None, limit: Limit = 50, offset: Offset = 0
):
    items = [inventory_item(db, i) for i in db.scalars(select(Ingredient).order_by(Ingredient.id))]
    if status:
        items = [i for i in items if i["status"] == status]
    return {"items": items[offset : offset + limit], "total": len(items)}


@router.post("/inventory/purchases", response_model=s.BatchOut, status_code=201)
def create_purchase(data: s.PurchaseCreate, db: DB):
    return batch_out(purchase(db, data))


@router.post("/inventory/counts", response_model=s.CountOut, status_code=201)
def create_count(data: s.CountCreate, db: DB):
    lock_ingredient(db, data.ingredient_id)
    row = StockCount(
        ingredient_id=data.ingredient_id,
        counted_qty=data.counted_qty,
        counted_at=event_time(data.counted_at),
    )
    db.add(row)
    db.flush()
    return {
        "id": row.id,
        "ingredient_id": row.ingredient_id,
        "counted_qty": row.counted_qty,
        "counted_at": row.counted_at,
    }


@router.get("/menu-categories", response_model=s.CategoriesOut)
def categories(db: DB):
    import json

    counts = dict(
        db.execute(select(MenuItem.category, func.count()).group_by(MenuItem.category)).all()
    )
    menu = json.loads((DATA_DIR / "menu.json").read_text())
    return {
        "items": [
            {"key": c["key"], "name": c["name"], "item_count": counts.get(c["key"], 0)}
            for c in menu["categories"]
        ]
    }


@router.get("/menu-items", response_model=s.Page[s.MenuOut])
def menu_items(
    db: DB,
    category: s.MenuCategory | None = None,
    is_active: bool | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
):
    query = select(MenuItem)
    if category is not None:
        query = query.where(MenuItem.category == category)
    if is_active is not None:
        query = query.where(MenuItem.is_active == is_active)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(MenuItem.id).offset(offset).limit(limit))
    return {"items": [menu_out(db, item) for item in rows], "total": total}


@router.get("/menu-items/{identity}", response_model=s.MenuOut)
def menu_detail(identity: int, db: DB):
    return menu_out(db, require(db, MenuItem, identity))


@router.post("/menu-items", response_model=s.MenuOut, status_code=201)
def create_menu(data: s.MenuCreate, db: DB):
    validate_recipe(db, data.recipe)
    fields = named_fields(data)
    fields.pop("recipe")
    row = MenuItem(**fields)
    db.add(row)
    db.flush()
    replace_recipe(db, row, data.recipe)
    return menu_out(db, row)


@router.patch("/menu-items/{identity}", response_model=s.MenuOut)
def update_menu(identity: int, data: s.MenuPatch, db: DB):
    row = db.scalar(select(MenuItem).where(MenuItem.id == identity).with_for_update())
    if row is None:
        row = require(db, MenuItem, identity)
    for key, value in named_fields(data).items():
        setattr(row, key, value)
    db.flush()
    return menu_out(db, row)


@router.put("/menu-items/{identity}/recipe", response_model=s.MenuOut)
def recipe(identity: int, data: s.RecipeReplace, db: DB):
    row = db.scalar(select(MenuItem).where(MenuItem.id == identity).with_for_update())
    if row is None:
        row = require(db, MenuItem, identity)
    replace_recipe(db, row, data.lines)
    return menu_out(db, row)


def waste_out(db, row):
    return {
        "id": row.id,
        "ingredient": ref(require(db, Ingredient, row.ingredient_id)),
        **{
            key: getattr(row, key)
            for key in (
                "qty",
                "unit_cost",
                "cost",
                "reason",
                "stage",
                "source",
                "note",
                "logged_at",
            )
        },
    }


@router.post("/waste", response_model=s.WasteOut, status_code=201)
def create_waste(data: s.WasteCreate, db: DB):
    ingredient = lock_ingredient(db, data.ingredient_id)
    at = event_time(data.logged_at)
    allocations = consume(
        db, ingredient.id, data.qty, at, include_expired=data.reason in ("expiration", "spoilage")
    )
    row = WasteEntry(
        **data.model_dump(exclude={"logged_at"}),
        logged_at=at,
        unit_cost=ingredient.unit_cost,
        cost=money(data.qty * ingredient.unit_cost),
    )
    db.add(row)
    db.flush()
    db.add_all(
        [WasteAllocation(waste_entry_id=row.id, batch_id=bid, qty=qty) for bid, qty in allocations]
    )
    db.flush()
    return waste_out(db, row)


@router.get("/waste", response_model=s.WastePage)
def waste(
    db: DB,
    from_: Annotated[date | None, Query(alias="from")] = None,
    to: date | None = None,
    reason: s.WasteReason | None = None,
    stage: s.WasteStage | None = None,
    ingredient_id: int | None = None,
    source: s.WasteSource | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
):
    from app.services.periods import period_bounds

    start, end = period_bounds(from_, to)
    query = select(WasteEntry).where(WasteEntry.logged_at >= start, WasteEntry.logged_at < end)
    for column, value in (
        (WasteEntry.reason, reason),
        (WasteEntry.stage, stage),
        (WasteEntry.ingredient_id, ingredient_id),
        (WasteEntry.source, source),
    ):
        if value is not None:
            query = query.where(column == value)
    sub = query.subquery()
    total, cost = db.execute(select(func.count(), func.coalesce(func.sum(sub.c.cost), 0))).one()
    rows = db.scalars(
        query.order_by(WasteEntry.logged_at.desc(), WasteEntry.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return {
        "items": [waste_out(db, row) for row in rows],
        "total": total,
        "total_cost": money(cost),
    }


@router.delete("/waste/{identity}", status_code=204)
def delete_waste(identity: int, db: DB):
    ingredient_id = db.scalar(select(WasteEntry.ingredient_id).where(WasteEntry.id == identity))
    if ingredient_id is None:
        raise DomainError(404, "not_found", "Item not found", "العنصر غير موجود")
    lock_ingredient(db, ingredient_id)
    entry = db.scalar(select(WasteEntry).where(WasteEntry.id == identity))
    if entry is None:
        raise DomainError(404, "not_found", "Item not found", "العنصر غير موجود")
    restore_waste(db, entry)
    return Response(status_code=204)


@router.post("/sales", response_model=s.CreatedSales, status_code=201)
def create_sales(data: s.SalesCreate, db: DB):
    at = event_time(data.sold_at)
    promotions = {
        identity: specials.lock_special(db, identity)
        for identity in sorted(
            {line.special_id for line in data.lines if line.special_id is not None}
        )
    }
    usage = {}
    rows = []
    # Aggregate all recipe lines before touching inventory; the entire order is atomic.
    for line in data.lines:
        item = require(db, MenuItem, line.menu_item_id)
        if not item.is_active:
            raise DomainError(409, "conflict", "Menu item is inactive", "الصنف غير فعال")
        promotion = promotions.get(line.special_id)
        promoted_qty = None
        if promotion:
            specials.check_sale(promotion, item.id, at, line.unit_price)
            promoted_qty = Decimal(0)
        for recipe in db.scalars(select(RecipeItem).where(RecipeItem.menu_item_id == item.id)):
            if promotion and recipe.ingredient_id == promotion.ingredient_id:
                promoted_qty = specials.sale_usage(line.qty, recipe.qty)
            usage[recipe.ingredient_id] = usage.get(recipe.ingredient_id, Decimal(0)) + (
                recipe.qty * line.qty
            )
        rows.append(
            Sale(
                menu_item_id=item.id,
                qty=line.qty,
                unit_price=promotion.special_price
                if promotion
                else (item.price if line.unit_price is None else line.unit_price),
                sold_at=at,
                special_id=line.special_id,
                special_qty_used=promoted_qty,
            )
        )
    for ingredient_id in sorted(usage):
        lock_ingredient(db, ingredient_id)
        consume(db, ingredient_id, usage[ingredient_id], at)
    db.add_all(rows)
    db.flush()
    return {"created": len(rows)}


@router.get("/inventory/expiring", response_model=s.Page[s.ExpiringOut])
def expiring(
    db: DB, days: Annotated[int, Query(ge=0, le=90)] = 3, limit: Limit = 50, offset: Offset = 0
):
    from app.services.expiry import expiring_batches

    items = expiring_batches(db, days)
    return {"items": items[offset : offset + limit], "total": len(items)}
