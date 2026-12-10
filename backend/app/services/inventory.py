from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.errors import DomainError
from app.models import Batch, Ingredient, WasteAllocation
from app.services.catalog import money, require

TZ = ZoneInfo("Asia/Hebron")


def now():
    return datetime.now(TZ)


def local_datetime(value):
    value = value or now()
    if value.tzinfo is None or value.utcoffset() is None:
        raise DomainError(
            422,
            "validation_error",
            "Timestamp must include timezone",
            "يجب أن يتضمن الوقت المنطقة الزمنية",
        )
    return value.astimezone(TZ)


def event_time(value):
    value = local_datetime(value)
    if value > now() + timedelta(seconds=5):
        raise DomainError(
            422,
            "validation_error",
            "Future transactions are not supported",
            "لا يمكن تسجيل عمليات بتاريخ مستقبلي",
        )
    return value


def aware(value):
    # SQLite omits tzinfo; PostgreSQL retains it. SQLite is used in portable unit tests only.
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def batch_out(batch, today=None):
    today = today or now().date()
    days = (batch.expires_at - today).days
    return {
        "id": batch.id,
        "qty_received": batch.qty_received,
        "qty_remaining": batch.qty_remaining,
        "unit_cost": batch.unit_cost,
        "received_at": aware(batch.received_at),
        "expires_at": batch.expires_at,
        "days_to_expiry": days,
        "status": "expired" if days < 0 else "expiring" if days <= 3 else "ok",
    }


def lock_ingredient(db, ingredient_id):
    # Lock parent first: purchases, sales and waste all share this lock order.
    ingredient = db.scalar(
        select(Ingredient).where(Ingredient.id == ingredient_id).with_for_update()
    )
    if ingredient is None:
        return require(db, Ingredient, ingredient_id)
    return ingredient


def consume(db, ingredient_id, qty, at, include_expired=False):
    qty = qty.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    query = select(Batch).where(
        Batch.ingredient_id == ingredient_id, Batch.qty_remaining > 0, Batch.received_at <= at
    )
    if not include_expired:
        query = query.where(Batch.expires_at >= at.date())
    batches = list(db.scalars(query.order_by(Batch.expires_at, Batch.id).with_for_update()))
    if sum((b.qty_remaining for b in batches), Decimal(0)) < qty:
        raise DomainError(409, "conflict", "Insufficient inventory", "المخزون غير كافٍ")
    left = qty
    allocations = []
    for batch in batches:
        take = min(left, batch.qty_remaining)
        if take:
            batch.qty_remaining -= take
            allocations.append((batch.id, take))
            left -= take
        if left == 0:
            break
    return allocations


def restore_waste(db, entry):
    lock_ingredient(db, entry.ingredient_id)
    for allocation in db.scalars(
        select(WasteAllocation).where(WasteAllocation.waste_entry_id == entry.id)
    ):
        batch = require(db, Batch, allocation.batch_id)
        batch.qty_remaining += allocation.qty
        db.delete(allocation)
    db.flush()
    db.delete(entry)


def purchase(db, data):
    ingredient = lock_ingredient(db, data.ingredient_id)
    at = event_time(data.received_at)
    expiry = data.expires_at or at.date() + timedelta(days=ingredient.shelf_life_days)
    if expiry < at.date():
        raise DomainError(
            422,
            "validation_error",
            "Expiry precedes receipt date",
            "تاريخ الصلاحية أسبق من تاريخ الاستلام",
        )
    batch = Batch(
        ingredient_id=ingredient.id,
        qty_received=data.qty,
        qty_remaining=data.qty,
        unit_cost=data.unit_cost,
        received_at=at,
        expires_at=expiry,
        supplier_name=data.supplier_name,
    )
    db.add(batch)
    db.flush()
    return batch


def inventory_item(db, ingredient):
    from app.services.catalog import ref

    today = now().date()
    batches = list(
        db.scalars(
            select(Batch)
            .where(Batch.ingredient_id == ingredient.id)
            .order_by(Batch.expires_at, Batch.id)
        )
    )
    usable = [b for b in batches if b.expires_at >= today and b.qty_remaining > 0]
    qty = sum((b.qty_remaining for b in usable), Decimal(0))
    return {
        "ingredient": {
            **ref(ingredient),
            "category": ingredient.category,
            "unit_cost": ingredient.unit_cost,
            "min_stock": ingredient.min_stock,
        },
        "on_hand_qty": qty,
        "on_hand_value": money(sum((b.qty_remaining * b.unit_cost for b in usable), Decimal(0))),
        "status": "out" if qty <= 0 else "low" if qty < ingredient.min_stock else "ok",
        "nearest_expiry": min((b.expires_at for b in usable), default=None),
        "batches": [batch_out(b, today) for b in batches],
    }
