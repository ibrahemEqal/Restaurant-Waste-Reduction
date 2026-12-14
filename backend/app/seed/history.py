"""Deterministic synthetic operations with a physically balanced FEFO batch ledger."""

import json
import random
from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal

from sqlalchemy import delete, select, text

from app.errors import DomainError
from app.models import (
    Anomaly,
    Batch,
    Conversation,
    Ingredient,
    MenuItem,
    Message,
    RecipeItem,
    Recommendation,
    Restaurant,
    Sale,
    ScaleReading,
    Special,
    StockCount,
    WasteAllocation,
    WasteEntry,
)
from app.services.catalog import DATA_DIR, seed_catalog
from app.services.inventory import TZ, now
from app.services.ledger import ZERO


def q(value):
    return Decimal(str(value)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def cash(value):
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def stamp(day, hour, minute=0):
    return datetime.combine(day, time(hour, minute), TZ)


PROFILES = {
    "morning": [(8, 0.2), (10, 0.6), (12, 0.2)],
    "lunch_dinner": [(13, 0.1), (19, 0.3), (21, 0.4), (23, 0.2)],
    "evening": [(18, 0.2), (20, 0.4), (22, 0.4)],
    "afternoon_evening": [(14, 0.2), (17, 0.25), (20, 0.35), (22, 0.2)],
    "all_day": [(9, 0.3), (13, 0.25), (17, 0.2), (21, 0.25)],
}


def plan_history(today, ingredients, menu):
    rng = random.Random(20261207)
    keys = {i["key"]: i["id"] for i in ingredients}
    ing = {i["id"]: i for i in ingredients}
    cats = {c["key"]: c for c in menu["categories"]}
    weights = defaultdict(float)
    for item in menu["items"]:
        weights[item["category"]] += item["popularity"]
    pizza_prep = round(
        1.25
        * sum(
            cats[item["category"]]["weekday_demand"]
            * item["popularity"]
            / weights[item["category"]]
            * line["qty"]
            for item in menu["items"]
            for line in item["recipe"]
            if line["ingredient_id"] == keys["pizza_dough"]
        )
    )
    days = []
    for n in range(90):
        day = today - timedelta(days=90 - n)
        factor = (
            1.35
            if day.weekday() == 4
            else 1.30
            if day.weekday() == 5
            else (1.10 if day.weekday() == 3 else 1)
        )
        sales, expected, waste, extra = [], defaultdict(Decimal), [], defaultdict(Decimal)
        for item in menu["items"]:
            cat = cats[item["category"]]
            average = cat["weekday_demand"] * item["popularity"] / weights[item["category"]]
            units = max(0, round(average * factor * (1 + 0.03 * n / 89) * rng.gauss(1, 0.10)))
            profile = PROFILES.get(cat["daypart"], PROFILES["lunch_dinner"])
            hours, chances = zip(*profile, strict=True)
            counts = defaultdict(int)
            for hour in rng.choices(hours, weights=chances, k=units):
                counts[hour] += 1
            for hour, qty in sorted(counts.items()):
                sales.append(
                    {
                        "sold_at": stamp(day, hour),
                        "menu_item_id": item["id"],
                        "qty": Decimal(qty),
                        "unit_price": Decimal(str(item["price"])),
                        "data_source": "seed",
                    }
                )
            for line in item["recipe"]:
                expected[line["ingredient_id"]] += q(line["qty"]) * units

        def log(key, quantity, reason, stage, hour):
            ingredient_id = keys[key]
            quantity = q(max(ZERO, Decimal(str(quantity))))
            if quantity:
                cost = Decimal(str(ing[ingredient_id]["unit_cost"]))
                waste.append(
                    {
                        "ingredient_id": ingredient_id,
                        "qty": quantity,
                        "unit_cost": cost,
                        "cost": cash(quantity * cost),
                        "reason": reason,
                        "stage": stage,
                        "source": "seed",
                        "logged_at": stamp(day, hour),
                        "note": "Synthetic demonstration data",
                        "data_source": "seed",
                    }
                )

        pizza_use = expected[keys["pizza_dough"]]
        log("pizza_dough", max(ZERO, Decimal(pizza_prep) - pizza_use), "overproduction", "prep", 23)
        log(
            "bread_dough",
            2 if day < today - timedelta(days=21) else 0.28,
            "overproduction",
            "prep",
            13,
        )
        if day.weekday() == 3:
            excess = q(expected[keys["mozzarella"]] * Decimal("0.25"))
            logged = q(excess * Decimal("0.35"))
            log("mozzarella", logged, "portioning_error", "service", 21)
            extra[keys["mozzarella"]] += excess - logged
        log("mozzarella", rng.uniform(0.55, 0.85), "prep_error", "prep", 19)
        log(
            "arugula", 0.45 if day >= today - timedelta(days=14) else 0.15, "spoilage", "storage", 9
        )
        log("milk", rng.uniform(0.2, 0.6), "expiration", "storage", 9)
        for key in ("vegetables", "lettuce", "mushrooms", "tomato_sauce", "labneh"):
            log(key, rng.uniform(0.15, 0.4), "spoilage", "storage", 10)
        for ingredient_id, used in expected.items():
            # Small positive counting drift; S1 has a separate, documented planted excess.
            extra[ingredient_id] += q(used * Decimal(str(rng.uniform(0, 0.015))))
        days.append(
            {"day": day, "sales": sales, "expected": expected, "waste": waste, "extra": extra}
        )

    def total(records, ingredient_id=None):
        return sum(
            (
                w["cost"]
                for d in records
                for w in d["waste"]
                if ingredient_id is None or w["ingredient_id"] == ingredient_id
            ),
            ZERO,
        )

    # S5: calibrate the story before purchases/counts are generated, keeping conservation intact.
    recent, previous = days[-7:], days[-14:-7]
    mozzarella = keys["mozzarella"]
    gap = max(ZERO, Decimal(430) - total(recent, mozzarella))
    for d in recent:
        quantity = q(gap / 7 / Decimal(str(ing[mozzarella]["unit_cost"])))
        if quantity:
            d["waste"].append(
                {
                    "ingredient_id": mozzarella,
                    "qty": quantity,
                    "unit_cost": Decimal(str(ing[mozzarella]["unit_cost"])),
                    "cost": cash(quantity * Decimal(str(ing[mozzarella]["unit_cost"]))),
                    "reason": "overproduction",
                    "stage": "prep",
                    "source": "seed",
                    "logged_at": stamp(d["day"], 20),
                    "note": "Synthetic demonstration data",
                    "data_source": "seed",
                }
            )
    # Spread the prior-week calibration across produce/sauces, preserving S1 and S4.
    prior_gap = total(recent) / Decimal("1.18") - total(previous)
    if prior_gap > 0:
        spread = [keys[k] for k in ("vegetables", "lettuce", "mushrooms", "tomato_sauce", "labneh")]
        for index, d in enumerate(previous):
            ingredient_id = spread[index % len(spread)]
            cost = Decimal(str(ing[ingredient_id]["unit_cost"]))
            quantity = q(prior_gap / 7 / cost)
            if quantity:
                d["waste"].append(
                    {
                        "ingredient_id": ingredient_id,
                        "qty": quantity,
                        "unit_cost": cost,
                        "cost": cash(quantity * cost),
                        "reason": "spoilage",
                        "stage": "storage",
                        "source": "seed",
                        "logged_at": stamp(d["day"], 10),
                        "note": "Synthetic demonstration data",
                        "data_source": "seed",
                    }
                )
    return days, keys


def seed_history(db, today=None):
    """Seed only an empty operational database; never replace real or entered records."""
    if db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(20261207)"))
    seed_catalog(db)
    for model in (Batch, Sale, StockCount, WasteEntry, Recommendation):
        if db.scalar(select(model.id).where(model.data_source != "seed").limit(1)) is not None:
            raise DomainError(
                409,
                "conflict",
                "Operational data exists; use catalog-only seeding",
                "توجد بيانات فعلية؛ استخدم استيراد الكتالوج فقط",
            )
    if db.scalar(select(Sale.id).limit(1)) is not None:
        return
    today = today or now().date()
    ingredients = json.loads((DATA_DIR / "ingredients.json").read_text())
    menu = json.loads((DATA_DIR / "menu.json").read_text())
    # Preserve catalog edits: the shared files provide keys/demand metadata,
    # while quantities, prices and costs come from the current database catalog.
    catalog = {i.id: i for i in db.scalars(select(Ingredient))}
    for raw in ingredients:
        raw["unit_cost"] = float(catalog[raw["id"]].unit_cost)
    recipe_rows = defaultdict(list)
    for line in db.scalars(select(RecipeItem)):
        recipe_rows[line.menu_item_id].append(
            {"ingredient_id": line.ingredient_id, "qty": float(line.qty)}
        )
    menu["items"] = [
        {
            "id": m.id,
            "category": m.category,
            "popularity": float(m.popularity),
            "price": float(m.price),
            "recipe": recipe_rows[m.id],
        }
        for m in db.scalars(select(MenuItem).where(MenuItem.is_active.is_(True)))
    ]
    plans, keys = plan_history(today, ingredients, menu)
    ingredient_map = {i.id: i for i in db.scalars(select(Ingredient))}
    queues = defaultdict(list)
    counts, sales = [], []
    first = today - timedelta(days=90)
    for ingredient in ingredient_map.values():
        counts.append(
            {
                "ingredient_id": ingredient.id,
                "counted_qty": ZERO,
                "counted_at": stamp(first - timedelta(days=1), 23, 59),
                "data_source": "seed",
            }
        )

    def consume(ingredient_id, quantity):
        allocations = []
        left = q(quantity)
        for batch in sorted(queues[ingredient_id], key=lambda b: (b.expires_at, b.id)):
            taken = min(left, batch.qty_remaining)
            if taken > 0:
                batch.qty_remaining -= taken
                allocations.append((batch.id, taken))
                left -= taken
            if not left:
                break
        if left:
            raise RuntimeError(f"Synthetic ledger shortfall for ingredient {ingredient_id}")
        return allocations

    def record_waste(raw):
        allocations = consume(raw["ingredient_id"], raw["qty"])
        row = WasteEntry(**raw)
        db.add(row)
        db.flush()
        db.add_all(
            [
                WasteAllocation(waste_entry_id=row.id, batch_id=bid, qty=qty)
                for bid, qty in allocations
            ]
        )

    for plan in plans:
        day = plan["day"]
        # Expired residuals are explicitly written off, never silently dropped from counts.
        for ingredient_id, batches in queues.items():
            expired = sum((b.qty_remaining for b in batches if b.expires_at < day), ZERO)
            if expired:
                ingredient = ingredient_map[ingredient_id]
                record_waste(
                    {
                        "ingredient_id": ingredient_id,
                        "qty": expired,
                        "unit_cost": ingredient.unit_cost,
                        "cost": cash(expired * ingredient.unit_cost),
                        "reason": "expiration",
                        "stage": "storage",
                        "source": "seed",
                        "logged_at": stamp(day, 8),
                        "note": "Synthetic expiration write-off",
                        "data_source": "seed",
                    }
                )
        recorded = defaultdict(Decimal)
        for raw in plan["waste"]:
            recorded[raw["ingredient_id"]] += raw["qty"]
        for ingredient_id, ingredient in ingredient_map.items():
            used = (
                plan["expected"][ingredient_id]
                + recorded[ingredient_id]
                + plan["extra"][ingredient_id]
            )
            remaining = sum((b.qty_remaining for b in queues[ingredient_id]), ZERO)
            target = used * Decimal("1.3") + ingredient.safety_stock
            if remaining < target:
                units = ((target - remaining) / ingredient.pack_size).to_integral_value(
                    rounding=ROUND_CEILING
                )
                quantity = q(units * ingredient.pack_size)
                batch = Batch(
                    ingredient_id=ingredient_id,
                    qty_received=quantity,
                    qty_remaining=quantity,
                    unit_cost=ingredient.unit_cost,
                    received_at=stamp(day, 7),
                    expires_at=day + timedelta(days=ingredient.shelf_life_days),
                    supplier_name="Demo supplier",
                    data_source="seed",
                )
                db.add(batch)
                db.flush()
                queues[ingredient_id].append(batch)
        # Apply historical events in timestamp order so waste allocations are
        # assigned to the same FEFO batches that were available at logging time.
        events = [(raw["sold_at"], "sale", raw) for raw in plan["sales"]]
        events += [(raw["logged_at"], "waste", raw) for raw in plan["waste"]]
        for _, kind, raw in sorted(events, key=lambda event: (event[0], event[1])):
            if kind == "waste":
                record_waste(raw)
            else:
                for line in recipe_rows[raw["menu_item_id"]]:
                    consume(line["ingredient_id"], q(line["qty"]) * raw["qty"])
        for ingredient_id, quantity in plan["extra"].items():
            consume(ingredient_id, quantity)
        sales.extend(plan["sales"])
        counts.extend(
            {
                "ingredient_id": i,
                "counted_qty": sum((b.qty_remaining for b in queues[i]), ZERO),
                "counted_at": stamp(day, 23, 59),
                "data_source": "seed",
            }
            for i in ingredient_map
        )
    # S3: today's delivery creates a real, traceable 3 kg batch expiring in two days.
    ravioli = ingredient_map[keys["ravioli"]]
    db.add(
        Batch(
            ingredient_id=ravioli.id,
            qty_received=3,
            qty_remaining=3,
            unit_cost=ravioli.unit_cost,
            received_at=stamp(today, 0),
            expires_at=today + timedelta(days=2),
            supplier_name="Demo supplier",
            data_source="seed",
        )
    )
    db.execute(Sale.__table__.insert(), sales)
    db.execute(StockCount.__table__.insert(), counts)
    bread = keys["bread_dough"]
    before = sum(
        w["cost"] for d in plans[-35:-21] for w in d["waste"] if w["ingredient_id"] == bread
    )
    after = sum(w["cost"] for d in plans[-21:-7] for w in d["waste"] if w["ingredient_id"] == bread)
    saving = cash((before - after) / 14 * 30)
    db.add(
        Recommendation(
            type="reduce_prep",
            title_ar="خفض تحضير عجين المناقيش",
            title_en="Reduce manakish dough preparation",
            body_ar="تجربة خفض التحضير بنسبة 15%",
            body_en="Trial a 15% reduction in preparation",
            expected_monthly_saving=350,
            confidence=0.8,
            ingredient_id=bread,
            menu_item_id=None,
            anomaly_id=None,
            status="applied",
            created_at=stamp(today - timedelta(days=22), 9),
            decided_at=stamp(today - timedelta(days=21), 8),
            applied_at=stamp(today - timedelta(days=21), 8),
            measured_at=stamp(today - timedelta(days=7), 8),
            actual_monthly_saving=saving,
            result_note_ar="تقدير شهري من مقارنة 14 يوماً قبل التطبيق وبعده على بيانات تجريبية.",
            result_note_en=(
                "Monthly estimate from 14 days before/after on synthetic data; not causal proof."
            ),
            data_source="seed",
        )
    )
    for key, kind, ar, en in (
        (
            "mozzarella",
            "adjust_portion",
            "راجع حصص الموزاريلا مساء الخميس",
            "Review Thursday mozzarella portions",
        ),
        (
            "pizza_dough",
            "reduce_prep",
            "راجع كمية عجين البيتزا المحضرة",
            "Review pizza dough preparation",
        ),
    ):
        ingredient = ingredient_map[keys[key]]
        losses = sum(
            (
                w["cost"]
                for d in plans[-28:]
                for w in d["waste"]
                if w["ingredient_id"] == ingredient.id
            ),
            ZERO,
        )
        db.add(
            Recommendation(
                type=kind,
                title_ar=ar,
                title_en=en,
                body_ar="توصية مبنية على بيانات التجربة، والتوفير تقديري.",
                body_en="Based on synthetic history; savings are estimates.",
                expected_monthly_saving=cash(losses / 28 * 30 * Decimal("0.3")),
                confidence=0.7,
                ingredient_id=ingredient.id,
                menu_item_id=None,
                anomaly_id=None,
                status="pending",
                created_at=stamp(today - timedelta(days=1), 12),
                data_source="seed",
            )
        )
    db.flush()
    from app.services.intelligence import detect

    detect(db, data_source="seed")


def reset_demo(db):
    from app.config import get_settings

    if not get_settings().demo_mode:
        raise DomainError(404, "not_found", "Not found", "غير موجود")
    if db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(20261207)"))
    list(db.scalars(select(Ingredient).order_by(Ingredient.id).with_for_update()))
    for model in (
        Message,
        Conversation,
        ScaleReading,
        WasteAllocation,
        Recommendation,
        Anomaly,
        WasteEntry,
        Sale,
        Special,
        StockCount,
        Batch,
        RecipeItem,
        MenuItem,
        Ingredient,
        Restaurant,
    ):
        db.execute(delete(model))
    db.flush()
    db.expire_all()
    seed_history(db)
    return {"status": "ok", "seeded_at": now()}
