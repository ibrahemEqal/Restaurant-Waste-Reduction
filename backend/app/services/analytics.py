from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import func, select

from app.models import Anomaly, Recommendation
from app.services.catalog import money, name, ref
from app.services.inventory import TZ, aware
from app.services.ledger import FOOD, WEEKDAYS, ZERO, Ledger, date_range, midnight, period, ratio

LABELS = {
    "overproduction": {"ar": "تحضير زائد", "en": "Overproduction"},
    "expiration": {"ar": "انتهاء الصلاحية", "en": "Expiration"},
    "spoilage": {"ar": "تلف", "en": "Spoilage"},
    "prep_error": {"ar": "خطأ تحضير", "en": "Preparation error"},
    "customer_return": {"ar": "مرتجعات الزبائن", "en": "Customer return"},
    "portioning_error": {"ar": "اختلاف الحصص", "en": "Portioning error"},
    "storage": {"ar": "التخزين", "en": "Storage"},
    "prep": {"ar": "التحضير", "en": "Preparation"},
    "cooking": {"ar": "الطبخ", "en": "Cooking"},
    "service": {"ar": "التقديم", "en": "Service"},
    "morning": {"ar": "الصباح", "en": "Morning"},
    "lunch": {"ar": "الظهر", "en": "Lunch"},
    "evening": {"ar": "المساء", "en": "Evening"},
    "unassigned": {"ar": "غير منسوب لصنف", "en": "Unassigned"},
}


def sales_summary(ledger, start, end, group_by):
    groups = {}
    qty_total, revenue_total = ZERO, ZERO
    for at, menu_id, qty, price in ledger.sales_in(start, end):
        local = aware(at).astimezone(TZ)
        if group_by == "menu_item":
            key, label = str(menu_id), name(ledger.menu[menu_id])
        else:
            key = local.date().isoformat() if group_by == "day" else f"{local.hour:02d}"
            label = {"ar": key, "en": key}
        row = groups.setdefault(key, {"key": key, "label": label, "qty": ZERO, "revenue": ZERO})
        row["qty"] += qty
        row["revenue"] += qty * price
        qty_total += qty
        revenue_total += qty * price
    rows = [
        {**row, "qty": float(row["qty"]), "revenue": money(row["revenue"])}
        for _, row in sorted(groups.items())
    ]
    return {
        "period": period(start, end),
        "group_by": group_by,
        "rows": rows,
        "totals": {"qty": float(qty_total), "revenue": money(revenue_total)},
    }


def breakdown(ledger, start, end, by, *, ingredient_id=None):
    groups = {}
    menu_weights = defaultdict(dict)
    if by == "menu_item":
        units = defaultdict(Decimal)
        for _, menu_id, qty, _ in ledger.sales_in(start, end):
            units[menu_id] += qty
        for menu_id, lines in ledger.recipes.items():
            for ingredient_id, per_unit in lines:
                weight = units[menu_id] * per_unit
                if weight:
                    menu_weights[ingredient_id][str(menu_id)] = weight
    total = ZERO
    for entry in ledger.waste_in(start, end):
        if ingredient_id is not None and entry.ingredient_id != ingredient_id:
            continue
        local = aware(entry.logged_at).astimezone(TZ)
        if by == "ingredient":
            key, label = str(entry.ingredient_id), name(ledger.ingredients[entry.ingredient_id])
        elif by in ("reason", "stage"):
            key = getattr(entry, by)
            label = LABELS[key]
        elif by == "weekday":
            key = str((local.weekday() + 1) % 7)
            label = WEEKDAYS[int(key)]
        elif by == "hour":
            key = f"{local.hour:02d}"
            label = {"ar": key, "en": key}
        elif by == "shift":
            key = "morning" if local.hour < 12 else "lunch" if local.hour < 18 else "evening"
            label = LABELS[key]
        else:
            key, label = "unassigned", LABELS["unassigned"]
        weights = menu_weights[entry.ingredient_id] if by == "menu_item" else {}
        allocations = [(key, label, entry.cost)]
        if weights:
            weight_sum = sum(weights.values(), ZERO)
            allocations = [
                (key, name(ledger.menu[int(key)]), entry.cost * weight / weight_sum)
                for key, weight in weights.items()
            ]
        for key, label, cost in allocations:
            row = groups.setdefault(
                key,
                {
                    "key": key,
                    "label": label,
                    "qty": ZERO if by == "ingredient" else None,
                    "cost": ZERO,
                    "count": 0,
                },
            )
            row["cost"] += cost
            row["count"] += 1
            if by == "ingredient":
                row["qty"] += entry.qty
        total += entry.cost
    ordered = sorted(groups.values(), key=lambda r: (-r["cost"], r["key"]))
    rows = [
        {
            **row,
            "cost": money(row["cost"]),
            "share": ratio(row["cost"], total),
            "qty": float(row["qty"]) if row["qty"] is not None else None,
        }
        for row in ordered
    ]
    # Independent rounding of attributed costs must not create or lose a cent.
    if rows:
        residual = Decimal(str(money(total))) - sum((Decimal(str(r["cost"])) for r in rows), ZERO)
        rows[0]["cost"] = money(Decimal(str(rows[0]["cost"])) + residual)
    return {"period": period(start, end), "by": by, "rows": rows, "total_cost": money(total)}


def waste_trend(ledger, start, end, interval):
    costs, revenues = defaultdict(Decimal), defaultdict(Decimal)

    def bucket(day):
        return max(day - timedelta(days=day.weekday()), start.date()) if interval == "week" else day

    for entry in ledger.waste_in(start, end):
        costs[bucket(aware(entry.logged_at).astimezone(TZ).date())] += entry.cost
    for at, _, qty, price in ledger.sales_in(start, end):
        revenues[bucket(aware(at).astimezone(TZ).date())] += qty * price
    days = sorted({bucket(day) for day in date_range(start.date(), end.date())})
    return {
        "period": period(start, end),
        "interval": interval,
        "points": [
            {
                "date": day,
                "waste_cost": money(costs[day]),
                "sales_total": money(revenues[day]),
                "waste_pct_of_sales": ratio(costs[day], revenues[day]),
            }
            for day in days
        ],
    }


def baseline_accuracy(ledger, end, days=14):
    """Walk-forward evaluation: each prediction only sees sales before its target day."""
    errors = []
    if ledger.data_start is None:
        return 0.0
    for day in date_range(end.date() - timedelta(days=days), end.date()):
        history = [
            day - timedelta(days=7 * n)
            for n in range(1, 5)
            if day - timedelta(days=7 * n) >= ledger.data_start
        ]
        actual = sum((ledger.daily_units[(m, day)] for m in ledger.menu), ZERO)
        if not history or not actual:
            continue
        predicted = sum((ledger.daily_units[(m, d)] for m in ledger.menu for d in history), ZERO)
        predicted /= len(history)
        errors.append(abs(predicted - actual) / actual)
    return max(0.0, min(1.0, 1 - float(sum(errors, ZERO) / len(errors)))) if errors else 0.0


def metrics(ledger, recommendations, start, end):
    sales = ledger.sales_in(start, end)
    revenue = sum((qty * price for _, _, qty, price in sales), ZERO)
    meals = sum((qty for _, m, qty, _ in sales if ledger.menu[m].category in FOOD), ZERO)
    rows = [ledger.consumption_row(i, start, end) for i in ledger.ingredients]
    actual_cost = sum(
        (
            Decimal(str(r["actual_qty"])) * ledger.ingredients[r["ingredient"]["id"]].unit_cost
            for r in rows
        ),
        ZERO,
    )
    waste_cost = sum((w.cost for w in ledger.waste_in(start, end)), ZERO)
    expired = sum(
        (
            b.qty_remaining * b.unit_cost
            for b in ledger.batches
            if aware(b.received_at) < end and b.expires_at < end.date() - timedelta(days=1)
        ),
        ZERO,
    )
    daily_values = []
    for day in date_range(start.date(), end.date()):
        boundary = midnight(day + timedelta(days=1))
        daily_values.append(
            sum(
                (
                    max(ZERO, ledger.stock_at(i, boundary)[0]) * ing.unit_cost
                    for i, ing in ledger.ingredients.items()
                ),
                ZERO,
            )
        )
    average = sum(daily_values, ZERO) / len(daily_values) if daily_values else ZERO
    estimated = sum(
        (r.expected_monthly_saving for r in recommendations if r.status in ("pending", "accepted")),
        ZERO,
    )
    realized = sum(
        (
            r.actual_monthly_saving
            for r in recommendations
            if r.measured_at
            and start <= aware(r.measured_at) < end
            and r.actual_monthly_saving is not None
        ),
        ZERO,
    )
    return {
        "sales_total": money(revenue),
        "meals_sold": float(meals),
        "actual_food_cost": money(actual_cost),
        "food_cost_pct": ratio(actual_cost, revenue),
        "waste_cost": money(waste_cost),
        "waste_pct": ratio(waste_cost, actual_cost),
        "waste_per_meal": money(waste_cost / meals) if meals else 0,
        "expired_stock_value": money(expired),
        "inventory_turnover": ratio(actual_cost, average),
        "forecast_accuracy": baseline_accuracy(ledger, end),
        "estimated_savings": money(estimated),
        "realized_savings": money(realized),
    }


def overview(db, start, end):
    ledger = Ledger(db, end)
    recommendations = list(db.scalars(select(Recommendation)))
    duration = (end.date() - start.date()).days
    previous_start = midnight(start.date() - timedelta(days=duration))
    current = metrics(ledger, recommendations, start, end)
    has_previous = ledger.data_start is not None and ledger.data_start <= previous_start.date()
    previous = metrics(ledger, recommendations, previous_start, start) if has_previous else {}
    kpis = {}
    for key, value in current.items():
        old = previous.get(key) if key != "estimated_savings" else None
        kpis[key] = {
            "value": value,
            "previous": old,
            "delta_pct": (value - old) / old if old else None,
        }
    top = breakdown(ledger, start, end, "ingredient")["rows"][:5]
    return {
        "period": period(start, end),
        "previous_period": period(previous_start, start),
        "kpis": kpis,
        "top_waste_ingredients": [
            {
                "ingredient": ref(ledger.ingredients[int(r["key"])]),
                "cost": r["cost"],
                "qty": r["qty"],
                "share": r["share"],
            }
            for r in top
        ],
        "open_anomalies": db.scalar(
            select(func.count()).select_from(Anomaly).where(Anomaly.status == "open")
        ),
        "pending_recommendations": sum(r.status == "pending" for r in recommendations),
    }
