from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.models import Batch, Ingredient, MenuItem, RecipeItem, Sale
from app.services.catalog import money, name, ref
from app.services.inventory import TZ, aware, batch_out, now


def expiring_batches(db, days):
    today = now().date()
    start = today - timedelta(days=28)
    sales = list(
        db.scalars(
            select(Sale).where(
                Sale.sold_at >= datetime.combine(start, time.min, TZ),
                Sale.sold_at < datetime.combine(today, time.min, TZ),
            )
        )
    )
    daily = defaultdict(Decimal)
    history_start = min((aware(s.sold_at).astimezone(TZ).date() for s in sales), default=today)
    for sale in sales:
        daily[(sale.menu_item_id, aware(sale.sold_at).astimezone(TZ).date().weekday())] += sale.qty
    samples = defaultdict(int)
    day = history_start
    while day < today:
        samples[day.weekday()] += 1
        day += timedelta(days=1)
    recipes = defaultdict(list)
    items = {m.id: m for m in db.scalars(select(MenuItem).where(MenuItem.is_active.is_(True)))}
    for line in db.scalars(select(RecipeItem).order_by(RecipeItem.menu_item_id)):
        if line.menu_item_id in items:
            recipes[line.ingredient_id].append(line)
    result = []
    for ingredient in db.scalars(select(Ingredient).order_by(Ingredient.id)):
        batches = list(
            db.scalars(
                select(Batch)
                .where(
                    Batch.ingredient_id == ingredient.id,
                    Batch.qty_remaining > 0,
                    Batch.expires_at >= today,
                )
                .order_by(Batch.expires_at, Batch.id)
            )
        )
        # Project once per ingredient; assign projected usage FEFO so batches do not
        # all claim the same future demand.
        remaining = {b.id: b.qty_remaining for b in batches}
        need = Decimal(0)
        day = today
        cumulative_need = {}
        for _ in range(days + 1):
            demand = sum(
                (
                    daily[(r.menu_item_id, day.weekday())] / max(samples[day.weekday()], 1) * r.qty
                    for r in recipes[ingredient.id]
                ),
                Decimal(0),
            )
            need += demand
            cumulative_need[day] = need
            for batch in batches:
                if batch.expires_at < day:
                    continue
                use = min(demand, remaining[batch.id])
                remaining[batch.id] -= use
                demand -= use
            day += timedelta(days=1)
        use_in = [
            {"id": items[r.menu_item_id].id, "name": name(items[r.menu_item_id])}
            for r in sorted(
                recipes[ingredient.id],
                key=lambda r: sum((daily[(r.menu_item_id, wd)] for wd in range(7)), Decimal(0)),
                reverse=True,
            )
        ]
        for batch in batches:
            if batch.expires_at > today + timedelta(days=days):
                continue
            suggestion = (
                {
                    "ar": (
                        "راجع الكمية القريبة من الانتهاء؛ "
                        "تقدير الاحتياج مبني على مبيعات أيام الأسبوع السابقة."
                    ),
                    "en": "Review stock nearing expiry; demand uses a same-weekday sales baseline.",
                }
                if sales
                else {
                    "ar": "راجع الكمية القريبة من الانتهاء؛ لا توجد مبيعات كافية لتقدير الاحتياج.",
                    "en": (
                        "Review stock nearing expiry; "
                        "sales history is insufficient to estimate demand."
                    ),
                }
            )
            result.append(
                {
                    "batch": batch_out(batch, today),
                    "ingredient": ref(ingredient),
                    "value": money(batch.qty_remaining * batch.unit_cost),
                    "forecast_need_until_expiry": float(cumulative_need[batch.expires_at]),
                    "at_risk_qty": float(remaining[batch.id]),
                    "use_in": use_in,
                    "suggestion": suggestion,
                }
            )
    return sorted(result, key=lambda r: (r["batch"]["expires_at"], r["batch"]["id"]))
