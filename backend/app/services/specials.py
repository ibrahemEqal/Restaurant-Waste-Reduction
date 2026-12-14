"""Stock recommendations and measurable daily promotions."""

from collections import defaultdict
from datetime import UTC, timedelta
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal
from math import ceil

from sqlalchemy import func, or_, select

from app.errors import DomainError
from app.models import Ingredient, MenuItem, RecipeItem, Sale, Special
from app.services.catalog import money, name, ref, require
from app.services.expiry import expiring_batches
from app.services.inventory import TZ, lock_ingredient, now
from app.services.ledger import FOOD, midnight

ZERO = Decimal(0)


def use_it_up(db, days):
    timestamp = now()
    today = timestamp.date()
    since = midnight(today - timedelta(days=28))
    before = midnight(today)
    sold = dict(
        db.execute(
            select(Sale.menu_item_id, func.sum(Sale.qty))
            .where(Sale.sold_at >= since, Sale.sold_at < before)
            .group_by(Sale.menu_item_id)
        ).all()
    )
    menu = {m.id: m for m in db.scalars(select(MenuItem).where(MenuItem.is_active.is_(True)))}
    ingredients = {i.id: i for i in db.scalars(select(Ingredient))}
    recipes = defaultdict(list)
    costs = defaultdict(Decimal)
    for item in db.scalars(select(RecipeItem)):
        if item.menu_item_id in menu:
            recipes[item.ingredient_id].append(item)
            costs[item.menu_item_id] += item.qty * ingredients[item.ingredient_id].unit_cost
    active = {
        x.menu_item_id: x.id
        for x in db.scalars(
            select(Special).where(Special.service_date == today, Special.ended_at.is_(None))
        )
    }
    results = []
    for row in expiring_batches(db, days):
        ingredient, batch = row["ingredient"], row["batch"]
        risk = Decimal(str(row["at_risk_qty"])).quantize(Decimal("0.001"), rounding=ROUND_DOWN)
        if risk <= 0:
            continue
        options = []
        for recipe in recipes[ingredient["id"]]:
            dish = menu[recipe.menu_item_id]
            if dish.category not in FOOD or recipe.qty <= 0:
                continue
            cost = costs[dish.id]
            options.append(
                {
                    "menu_item": {"id": dish.id, "name": name(dish)},
                    "category": dish.category,
                    "price": dish.price,
                    "qty_per_portion": recipe.qty,
                    "extra_portions": ceil(risk / recipe.qty),
                    "usual_per_day": round(float(sold.get(dish.id, 0)) / 28, 1),
                    "at_risk_value_per_plate": money(min(risk, recipe.qty) * batch["unit_cost"]),
                    "margin_per_plate": money(dish.price - cost),
                    "food_cost_pct": float(cost / dish.price) if dish.price else 0,
                    "special_id": active.get(dish.id),
                }
            )
        options.sort(
            key=lambda d: (-d["at_risk_value_per_plate"], -d["usual_per_day"], d["menu_item"]["id"])
        )
        results.append(
            {
                "ingredient": ingredient,
                "batch_id": batch["id"],
                "expires_at": batch["expires_at"],
                "days_to_expiry": batch["days_to_expiry"],
                "batch_qty": batch["qty_remaining"],
                "at_risk_qty": risk,
                "at_risk_value": money(risk * batch["unit_cost"]),
                "dishes": options[:4],
            }
        )
    results.sort(key=lambda row: (-row["at_risk_value"], row["batch_id"]))
    return {
        "days": days,
        "generated_at": timestamp,
        "items": results,
        "at_risk_value": money(sum(Decimal(str(i["at_risk_value"])) for i in results)),
    }


def create(db, data):
    dish = require(db, MenuItem, data.menu_item_id)
    if not dish.is_active:
        raise DomainError(422, "validation_error", "Choose an active dish", "اختَر صنفًا فعّالًا")
    timestamp = now()
    ingredient = lock_ingredient(db, data.ingredient_id) if data.ingredient_id else None
    risk, value = ZERO, ZERO
    if ingredient:
        if not db.get(RecipeItem, (dish.id, ingredient.id)):
            raise DomainError(
                422,
                "validation_error",
                "The dish does not use this ingredient",
                "الصنف ما بيستعمل هالمادة",
            )
        rows = [
            x
            for x in expiring_batches(db, 7)
            if x["ingredient"]["id"] == ingredient.id and x["at_risk_qty"] > 0
        ]
        for row in rows:
            qty = Decimal(str(row["at_risk_qty"])).quantize(Decimal("0.001"), rounding=ROUND_DOWN)
            risk += qty
            value += qty * row["batch"]["unit_cost"]
        if risk <= 0:
            raise DomainError(
                409,
                "conflict",
                "No remaining at-risk stock for this ingredient",
                "ما ضل مخزون معرّض للتلف لهالمادة",
            )
    duplicate = Special.menu_item_id == dish.id
    if ingredient:
        duplicate = or_(duplicate, Special.ingredient_id == ingredient.id)
    if db.scalar(select(Special.id).where(Special.service_date == timestamp.date(), duplicate)):
        raise DomainError(
            409,
            "conflict",
            "This dish or ingredient already has a special today",
            "لهالصنف أو المادة عرض مسجّل اليوم",
        )
    row = Special(
        service_date=timestamp.date(),
        menu_item_id=dish.id,
        ingredient_id=ingredient.id if ingredient else None,
        price=dish.price,
        special_price=money(dish.price * (1 - data.discount_pct)),
        discount_pct=data.discount_pct,
        target_portions=data.target_portions,
        at_risk_qty=risk,
        at_risk_value=money(value),
        created_at=timestamp,
    )
    db.add(row)
    db.flush()
    return row


def lock_special(db, identity):
    row = db.scalar(select(Special).where(Special.id == identity).with_for_update())
    return row if row else require(db, Special, identity)


def check_sale(row, dish_id, at, unit_price):
    if (
        row.menu_item_id != dish_id
        or row.ended_at
        or at < row.created_at
        or at.astimezone(TZ).date() != row.service_date
    ):
        raise DomainError(
            409, "conflict", "The special does not apply to this sale", "العرض مش ساري على هالبيعة"
        )
    if unit_price is not None and unit_price != row.special_price:
        raise DomainError(422, "validation_error", "Use the special price", "استعمل سعر العرض")


def output(db, row):
    result = None
    if row.ended_at:
        sold, used = db.execute(
            select(
                func.coalesce(func.sum(Sale.qty), 0),
                func.coalesce(func.sum(Sale.special_qty_used), 0),
            ).where(Sale.special_id == row.id)
        ).one()
        value = (
            min(used, row.at_risk_qty) * row.at_risk_value / row.at_risk_qty
            if row.at_risk_qty
            else ZERO
        )
        result = {"portions_sold": sold, "qty_used": used, "value_saved": money(value)}
    return {
        "id": row.id,
        "date": row.service_date,
        "menu_item": {
            "id": row.menu_item_id,
            "name": name(require(db, MenuItem, row.menu_item_id)),
        },
        "ingredient": ref(require(db, Ingredient, row.ingredient_id))
        if row.ingredient_id
        else None,
        "price": row.price,
        "discount_pct": row.discount_pct,
        "special_price": row.special_price,
        "target_portions": row.target_portions,
        "status": "ended" if row.ended_at else "active",
        "created_at": row.created_at.astimezone(UTC),
        "result": result,
    }


def sale_usage(qty, recipe):
    return (qty * recipe).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
