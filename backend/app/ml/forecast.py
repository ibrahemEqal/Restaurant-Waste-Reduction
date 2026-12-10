"""Transparent same-weekday baseline; no training or future observations in requests."""

from collections import defaultdict
from datetime import timedelta
from decimal import ROUND_CEILING, Decimal
from math import ceil
from statistics import pstdev

from sqlalchemy import select

from app.errors import DomainError
from app.models import Batch
from app.services.catalog import money, name, ref
from app.services.inventory import now
from app.services.ledger import ZERO, Ledger, date_range, midnight

MODEL = "same_weekday_4week_baseline"


class Demand:
    def __init__(self, db):
        self.db = db
        self.origin = now().date()
        self.ledger = Ledger(db, midnight(self.origin))
        if self.ledger.data_start is None or not self.ledger.sales:
            raise DomainError(
                409,
                "conflict",
                "Sales history is required for forecasting",
                "يلزم سجل مبيعات لتقدير الطلب",
            )

    def prediction(self, menu_id, target, origin=None):
        origin = origin or self.origin
        # Freeze the information boundary even for targets several weeks ahead.
        last = origin - timedelta(days=1)
        last -= timedelta(days=(last.weekday() - target.weekday()) % 7)
        samples = [
            last - timedelta(days=7 * n)
            for n in range(4)
            if last - timedelta(days=7 * n) >= self.ledger.data_start
        ]
        if not samples:
            samples = list(
                date_range(max(self.ledger.data_start, origin - timedelta(days=28)), origin)
            )
        values = [float(self.ledger.daily_units[(menu_id, day)]) for day in samples]
        mean = sum(values) / len(values) if values else 0
        residuals = []
        for sample in samples:
            earlier = [
                sample - timedelta(days=7 * n)
                for n in range(1, 5)
                if sample - timedelta(days=7 * n) >= self.ledger.data_start
            ]
            if earlier:
                prior = sum(float(self.ledger.daily_units[(menu_id, d)]) for d in earlier) / len(
                    earlier
                )
                residuals.append(float(self.ledger.daily_units[(menu_id, sample)]) - prior)
        spread = 1.28 * pstdev(residuals) if len(residuals) > 1 else 0
        return mean, max(0, mean - spread), mean + spread

    def demand(self, start, days):
        if start < self.origin or (start - self.origin).days > 365:
            raise DomainError(
                422,
                "validation_error",
                "Forecast start must be within the next year",
                "بداية التوقع يجب أن تكون خلال السنة القادمة",
            )
        rows = []
        for day in date_range(start, start + timedelta(days=days)):
            for item in self.ledger.menu.values():
                if not item.is_active:
                    continue
                predicted, lower, upper = self.prediction(item.id, day)
                rows.append(
                    {
                        "date": day,
                        "menu_item": {"id": item.id, "name": name(item)},
                        "predicted_qty": predicted,
                        "lower": lower,
                        "upper": upper,
                        "usual_prep_qty": item.usual_prep_qty,
                        "prep_suggestion": ceil(predicted) if item.is_prepped else None,
                    }
                )
        return {"model": MODEL, "generated_at": now(), "rows": rows}

    def needs(self, start, days):
        needs = defaultdict(lambda: defaultdict(Decimal))
        for row in self.demand(start, days)["rows"]:
            for ingredient_id, qty in self.ledger.recipes[row["menu_item"]["id"]]:
                needs[row["date"]][ingredient_id] += Decimal(str(row["predicted_qty"])) * qty
        return needs

    def accuracy(self, days):
        points, errors = [], []
        for day in date_range(
            max(self.ledger.data_start + timedelta(days=7), self.origin - timedelta(days=days)),
            self.origin,
        ):
            predicted = sum(self.prediction(i, day, origin=day)[0] for i in self.ledger.menu)
            actual = sum(float(self.ledger.daily_units[(i, day)]) for i in self.ledger.menu)
            points.append({"date": day, "predicted": predicted, "actual": actual})
            if actual:
                errors.append(abs(predicted - actual) / actual)
        if not errors:
            raise DomainError(
                409,
                "conflict",
                "Not enough history to evaluate forecasts",
                "البيانات غير كافية لتقييم دقة التوقع",
            )
        mape = sum(errors) / len(errors)
        return {"model": MODEL, "mape": mape, "baseline_mape": mape, "points": points}

    def ingredient_needs(self, start, days):
        needs = self.needs(start, days)
        stock = defaultdict(Decimal)
        for batch in self.db.scalars(select(Batch).where(Batch.expires_at >= self.origin)):
            stock[batch.ingredient_id] += batch.qty_remaining
        rows = []
        for i, ingredient in self.ledger.ingredients.items():
            required = sum((daily[i] for daily in needs.values()), ZERO)
            rows.append(
                {
                    "ingredient": ref(ingredient),
                    "required_qty": float(required),
                    "on_hand_qty": float(stock[i]),
                    "shortfall_qty": float(max(ZERO, required - stock[i])),
                }
            )
        return {"rows": rows}

    def purchasing(self, days):
        start = self.origin + timedelta(days=1)
        end = start + timedelta(days=days)
        needs = self.needs(start, days)
        batches = defaultdict(list)
        for batch in self.db.scalars(
            select(Batch)
            .where(Batch.expires_at >= start, Batch.qty_remaining > 0)
            .order_by(Batch.expires_at, Batch.id)
        ):
            batches[batch.ingredient_id].append(batch)
        rows = []
        for ingredient_id, ingredient in self.ledger.ingredients.items():
            eligible = batches[ingredient_id]
            remaining = {b.id: b.qty_remaining for b in eligible}
            usable = sum(remaining.values(), ZERO)
            expired, first_short = ZERO, None
            required = sum((daily[ingredient_id] for daily in needs.values()), ZERO)
            for day in date_range(start, end):
                demand = needs[day][ingredient_id]
                for batch in eligible:
                    if batch.expires_at < day:
                        expired += remaining[batch.id]
                        remaining[batch.id] = ZERO
                for batch in eligible:
                    use = min(demand, remaining[batch.id])
                    remaining[batch.id] -= use
                    demand -= use
                if first_short is None and (
                    demand > 0 or sum(remaining.values(), ZERO) < ingredient.safety_stock
                ):
                    first_short = day
            expired += sum((remaining[b.id] for b in eligible if b.expires_at < end), ZERO)
            raw = max(ZERO, required + ingredient.safety_stock - (usable - expired))
            quantity = (raw / ingredient.pack_size).to_integral_value(
                rounding=ROUND_CEILING
            ) * ingredient.pack_size
            rows.append(
                {
                    "ingredient": ref(ingredient),
                    "forecast_need": float(required),
                    "on_hand_qty": float(usable),
                    "expiring_before_use": float(expired),
                    "safety_stock": float(ingredient.safety_stock),
                    "recommended_qty": float(quantity),
                    "est_cost": money(quantity * ingredient.unit_cost),
                    "order_by_date": (
                        first_short - timedelta(days=ingredient.lead_time_days)
                        if quantity and first_short
                        else start - timedelta(days=ingredient.lead_time_days)
                        if quantity
                        else None
                    ),
                    "reason": {
                        "ar": "تقدير من الطلب والمخزون الصالح ومخزون الأمان؛ راجع قبل الشراء.",
                        "en": (
                            "Estimated from demand, usable stock and safety stock; review "
                            "before ordering."
                        ),
                    },
                }
            )
        return {
            "horizon_days": days,
            "rows": rows,
            "total_cost": money(sum((Decimal(str(r["est_cost"])) for r in rows), ZERO)),
        }
