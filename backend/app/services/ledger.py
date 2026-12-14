"""Read-only ledger shared by consumption, charts and financial KPIs.

Measured stock counts anchor the ledger. Missing boundary counts are projected
from the most recent earlier count plus purchases minus recipes and recorded waste.
"""

from bisect import bisect_left, bisect_right
from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.models import Batch, Ingredient, MenuItem, RecipeItem, Sale, StockCount, WasteEntry
from app.services.catalog import money, ref
from app.services.inventory import TZ, aware

ZERO = Decimal(0)
FOOD = {
    "pizza",
    "pasta",
    "manakish",
    "focaccia",
    "salad",
    "calzone",
    "appetizer",
    "dessert",
    "main",
    "breakfast",
    "sandwich",
}
WEEKDAYS = [
    {"ar": "الأحد", "en": "Sunday"},
    {"ar": "الاثنين", "en": "Monday"},
    {"ar": "الثلاثاء", "en": "Tuesday"},
    {"ar": "الأربعاء", "en": "Wednesday"},
    {"ar": "الخميس", "en": "Thursday"},
    {"ar": "الجمعة", "en": "Friday"},
    {"ar": "السبت", "en": "Saturday"},
]


def midnight(day):
    return datetime.combine(day, time.min, TZ)


def date_range(start, end):
    day = start
    while day < end:
        yield day
        day += timedelta(days=1)


def period(start, end):
    return {"from": start.date(), "to": end.date() - timedelta(days=1)}


def ratio(numerator, denominator):
    return float(numerator / denominator) if denominator else 0.0


class Series:
    def __init__(self, events):
        self.times = []
        self.prefix = [ZERO]
        for at, value in sorted(events, key=lambda e: e[0]):
            self.times.append(at)
            self.prefix.append(self.prefix[-1] + value)

    def before(self, boundary):
        return self.prefix[bisect_left(self.times, boundary)]

    def after_until(self, at, boundary):
        return self.before(boundary) - self.prefix[bisect_right(self.times, at)]

    def between(self, start, end):
        return self.before(end) - self.before(start)


class Ledger:
    def __init__(self, db, end):
        self.ingredients = {i.id: i for i in db.scalars(select(Ingredient).order_by(Ingredient.id))}
        self.menu = {m.id: m for m in db.scalars(select(MenuItem).order_by(MenuItem.id))}
        self.recipes = defaultdict(list)
        for line in db.scalars(select(RecipeItem)):
            self.recipes[line.menu_item_id].append((line.ingredient_id, line.qty))
        self.sales = list(
            db.execute(
                select(Sale.sold_at, Sale.menu_item_id, Sale.qty, Sale.unit_price)
                .where(Sale.sold_at < end)
                .order_by(Sale.sold_at, Sale.id)
            )
        )
        self.waste = list(
            db.scalars(
                select(WasteEntry)
                .where(WasteEntry.logged_at < end)
                .order_by(WasteEntry.logged_at, WasteEntry.id)
            )
        )
        self.batches = list(db.scalars(select(Batch).where(Batch.received_at < end)))
        self.counts = defaultdict(list)
        for count in db.scalars(
            select(StockCount)
            .where(StockCount.counted_at < end)
            .order_by(StockCount.counted_at, StockCount.id)
        ):
            self.counts[count.ingredient_id].append((aware(count.counted_at), count.counted_qty))
        self.count_times = {key: [at for at, _ in rows] for key, rows in self.counts.items()}
        expected, waste, purchases, net = (defaultdict(list) for _ in range(4))
        self.daily_units = defaultdict(Decimal)
        for at, menu_id, qty, _ in self.sales:
            at = aware(at)
            self.daily_units[(menu_id, at.astimezone(TZ).date())] += qty
            for ingredient_id, per_unit in self.recipes[menu_id]:
                used = qty * per_unit
                expected[ingredient_id].append((at, used))
                net[ingredient_id].append((at, -used))
        for entry in self.waste:
            at = aware(entry.logged_at)
            waste[entry.ingredient_id].append((at, entry.qty))
            net[entry.ingredient_id].append((at, -entry.qty))
        for batch in self.batches:
            at = aware(batch.received_at)
            purchases[batch.ingredient_id].append((at, batch.qty_received))
            net[batch.ingredient_id].append((at, batch.qty_received))
        self.expected = {i: Series(expected[i]) for i in self.ingredients}
        self.recorded_waste = {i: Series(waste[i]) for i in self.ingredients}
        self.purchases = {i: Series(purchases[i]) for i in self.ingredients}
        self.net = {i: Series(net[i]) for i in self.ingredients}
        times = (
            [aware(row[0]) for row in self.sales]
            + [aware(w.logged_at) for w in self.waste]
            + [aware(b.received_at) for b in self.batches]
        )
        self.data_start = min(times).astimezone(TZ).date() if times else None

    def stock_at(self, ingredient_id, boundary):
        rows = self.counts[ingredient_id]
        idx = bisect_left(self.count_times.get(ingredient_id, []), boundary) - 1
        if idx < 0:
            return self.net[ingredient_id].before(boundary), False
        at, qty = rows[idx]
        value = qty + self.net[ingredient_id].after_until(at, boundary)
        measured = at.astimezone(TZ).date() == boundary.date() - timedelta(days=1)
        return value, measured

    def consumption_row(self, ingredient_id, start, end):
        ingredient = self.ingredients[ingredient_id]
        expected = self.expected[ingredient_id].between(start, end)
        waste = self.recorded_waste[ingredient_id].between(start, end)
        opening, opening_measured = self.stock_at(ingredient_id, start)
        closing, closing_measured = self.stock_at(ingredient_id, end)
        actual = opening + self.purchases[ingredient_id].between(start, end) - closing
        variance = actual - expected
        unexplained = variance - waste
        pct = float(variance / expected) if expected else None
        status = "ok" if pct is None or abs(pct) < 0.05 else "watch" if abs(pct) < 0.15 else "alert"
        return {
            "ingredient": ref(ingredient),
            "expected_qty": float(expected),
            "actual_qty": float(actual),
            "recorded_waste_qty": float(waste),
            "variance_qty": float(variance),
            "variance_pct": pct,
            "unexplained_qty": float(unexplained),
            "variance_cost": money(variance * ingredient.unit_cost),
            "unexplained_cost": money(unexplained * ingredient.unit_cost),
            "status": status,
            "data_quality": "measured" if opening_measured and closing_measured else "estimated",
        }

    def consumption(self, start, end):
        rows = sorted(
            (self.consumption_row(i, start, end) for i in self.ingredients),
            key=lambda r: r["variance_cost"],
            reverse=True,
        )
        return {
            "period": period(start, end),
            "rows": rows,
            "totals": {
                key: money(sum((Decimal(str(r[key])) for r in rows), ZERO))
                for key in ("variance_cost", "unexplained_cost")
            },
        }

    def consumption_detail(self, ingredient_id, start, end):
        daily = []
        grouped = defaultdict(list)
        for day in date_range(start.date(), end.date()):
            row = self.consumption_row(
                ingredient_id, midnight(day), midnight(day + timedelta(days=1))
            )
            wd = (day.weekday() + 1) % 7
            daily.append(
                {
                    "date": day,
                    "weekday": wd,
                    "expected_qty": row["expected_qty"],
                    "actual_qty": row["actual_qty"],
                    "waste_qty": row["recorded_waste_qty"],
                    "variance_pct": row["variance_pct"],
                }
            )
            if row["variance_pct"] is not None:
                grouped[wd].append(row["variance_pct"])
        return {
            "period": period(start, end),
            "ingredient": ref(self.ingredients[ingredient_id]),
            "summary": self.consumption_row(ingredient_id, start, end),
            "daily": daily,
            "by_weekday": [
                {
                    "weekday": wd,
                    "label": WEEKDAYS[wd],
                    "avg_variance_pct": sum(values) / len(values),
                }
                for wd, values in sorted(grouped.items())
            ],
        }

    def sales_in(self, start, end):
        return [row for row in self.sales if start <= aware(row[0]) < end]

    def waste_in(self, start, end):
        return [row for row in self.waste if start <= aware(row.logged_at) < end]
