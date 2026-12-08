from decimal import Decimal

from app.errors import DomainError
from app.ml.forecast import Demand
from app.services.catalog import money
from app.services.inventory import TZ, aware
from app.services.ledger import ZERO, date_range


def simulate(db, inputs):
    demand = Demand(db)
    ledger = demand.ledger
    if inputs.menu_item_id is not None and inputs.menu_item_id not in ledger.menu:
        raise DomainError(404, "not_found", "Menu item not found", "الصنف غير موجود")
    from datetime import timedelta

    days = list(
        date_range(max(ledger.data_start, demand.origin - timedelta(days=28)), demand.origin)
    )
    if not days:
        raise DomainError(409, "conflict", "Sales history required", "يلزم سجل مبيعات")
    selected = [
        m
        for m in ledger.menu.values()
        if m.id == inputs.menu_item_id or (inputs.menu_item_id is None and m.is_prepped)
    ]
    if not selected:
        raise DomainError(409, "conflict", "No menu items to simulate", "لا توجد أصناف للمحاكاة")
    ingredient_ids = {i for m in selected for i, _ in ledger.recipes[m.id]}
    # Expiry cost attribution is an approximation over selected recipe ingredients.
    expiry_cost = sum(
        (
            w.cost
            for w in ledger.waste
            if w.reason == "expiration"
            and w.ingredient_id in ingredient_ids
            and aware(w.logged_at).astimezone(TZ).date() >= days[0]
        ),
        ZERO,
    )

    def evaluate(prep_change, portion_change, safety_change):
        revenue = food = waste = lost = ZERO
        stockouts = samples = 0
        for m in selected:
            cost = sum(
                (qty * ledger.ingredients[i].unit_cost for i, qty in ledger.recipes[m.id]), ZERO
            )
            for day in days:
                d = ledger.daily_units[(m.id, day)]
                prep = (
                    Decimal(m.usual_prep_qty)
                    if m.is_prepped and m.usual_prep_qty is not None
                    else d
                )
                p = max(ZERO, prep * (1 + Decimal(str(prep_change))))
                served = min(d, p)
                revenue += served * m.price
                food += served * cost * (1 + Decimal(str(portion_change)))
                waste += max(ZERO, p - d) * cost * (1 + Decimal(str(portion_change)))
                lost += max(ZERO, d - p)
                samples += 1
                stockouts += d > p
        waste += expiry_cost * (1 + Decimal("0.5") * Decimal(str(safety_change)))
        scale = Decimal(inputs.horizon_days) / len(days)
        return {
            "revenue": money(revenue * scale),
            "food_cost": money(food * scale),
            "waste_cost": money(waste * scale),
            "profit": money((revenue - food - waste) * scale),
            "stockout_risk": stockouts / samples if samples else 0,
            "lost_sales_units": float(lost * scale),
        }

    baseline = evaluate(0, 0, 0)
    scenario = evaluate(
        inputs.prep_change_pct, inputs.portion_change_pct, inputs.safety_stock_change_pct
    )
    delta = {
        k: (
            money(Decimal(str(scenario[k])) - Decimal(str(baseline[k])))
            if k in ("revenue", "food_cost", "waste_cost", "profit")
            else scenario[k] - baseline[k]
        )
        for k in baseline
    }
    level = (
        "high"
        if scenario["stockout_risk"] > 0.25 or inputs.portion_change_pct < -0.15
        else (
            "medium"
            if scenario["stockout_risk"] > 0.10 or inputs.portion_change_pct < -0.08
            else "low"
        )
    )
    return {
        "horizon_days": inputs.horizon_days,
        "baseline": baseline,
        "scenario": scenario,
        "delta": delta,
        "monthly_saving": money(Decimal(str(delta["profit"])) * 30 / inputs.horizon_days),
        "risk_level": level,
        "notes": [
            {
                "ar": "نتيجة تقديرية؛ خفض التحضير قد يسبب نفاد الأصناف وخسارة مبيعات.",
                "en": "Estimate only; reducing preparation may cause stock-outs and lost sales.",
            }
        ],
        "assumptions": [
            {
                "ar": "كل يوم تاريخي عينة طلب متساوية الاحتمال؛ الأسعار والوصفات ثابتة.",
                "en": (
                    "Historical days are equally likely samples; prices and recipes remain fixed."
                ),
            },
            {
                "ar": (
                    "تأثير مخزون الأمان على هدر الصلاحية خطي بمعامل 0.5؛ الربح قبل "
                    "المصاريف الثابتة."
                ),
                "en": (
                    "Expiry waste changes linearly with safety stock at factor 0.5; "
                    "profit excludes fixed costs."
                ),
            },
        ],
    }
