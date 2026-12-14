from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
from statistics import mean, pstdev

from sqlalchemy import select, text

from app.config import get_settings
from app.errors import DomainError
from app.models import Anomaly, Ingredient, MenuItem, Recommendation
from app.services.catalog import money, name, ref, require
from app.services.expiry import expiring_batches
from app.services.inventory import TZ, aware, now
from app.services.ledger import WEEKDAYS, ZERO, Ledger, date_range, midnight


def localized(row, field):
    return {lang: getattr(row, f"{field}_{lang}") for lang in ("ar", "en")}


def recommendation_out(db, row):
    result = None
    if row.measured_at is not None:
        result = {
            "measured_at": row.measured_at,
            "actual_monthly_saving": row.actual_monthly_saving,
            "note": localized(row, "result_note"),
        }
    return {
        "id": row.id,
        "type": row.type,
        "title": localized(row, "title"),
        "body": localized(row, "body"),
        "expected_monthly_saving": row.expected_monthly_saving,
        "confidence": row.confidence,
        "ingredient": ref(require(db, Ingredient, row.ingredient_id))
        if row.ingredient_id
        else None,
        "menu_item": (
            {"id": row.menu_item_id, "name": name(require(db, MenuItem, row.menu_item_id))}
            if row.menu_item_id
            else None
        ),
        "anomaly_id": row.anomaly_id,
        "status": row.status,
        "created_at": row.created_at,
        "decided_at": row.decided_at,
        "applied_at": row.applied_at,
        "result": result,
    }


def anomaly_out(db, row):
    rec = db.scalar(select(Recommendation.id).where(Recommendation.anomaly_id == row.id))
    return {
        "id": row.id,
        "type": row.type,
        "severity": row.severity,
        "ingredient": ref(require(db, Ingredient, row.ingredient_id))
        if row.ingredient_id
        else None,
        "menu_item": (
            {"id": row.menu_item_id, "name": name(require(db, MenuItem, row.menu_item_id))}
            if row.menu_item_id
            else None
        ),
        "period": {"from": row.period_from, "to": row.period_to},
        "metric": {
            "name": row.metric_name,
            "observed": row.observed,
            "expected": row.expected,
            "deviation_pct": row.deviation_pct,
            "unit": row.unit,
        },
        "title": localized(row, "title"),
        "explanation": localized(row, "explanation"),
        "evidence": row.evidence,
        "suggested_action": localized(row, "suggested_action"),
        "recommendation_id": rec,
        "status": row.status,
        "detected_at": row.detected_at,
    }


def list_anomalies(db, status=None, severity=None):
    query = select(Anomaly)
    if status:
        query = query.where(Anomaly.status == status)
    if severity:
        query = query.where(Anomaly.severity == severity)
    ranks = {"high": 0, "medium": 1, "low": 2}
    return sorted(
        db.scalars(query),
        key=lambda a: (ranks[a.severity], -aware(a.detected_at).timestamp(), a.id),
    )


def detect(db, data_source="app"):
    if db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(20261207)"))
    today = now().date()
    start, end = midnight(today - timedelta(days=42)), midnight(today)
    ledger = Ledger(db, end)
    candidates = []

    def add(
        kind,
        ing,
        observed,
        expected,
        unit,
        title_ar,
        title_en,
        action_ar,
        action_en,
        evidence,
        key,
        period_start=None,
        period_end=None,
    ):
        candidates.append(
            {
                "type": kind,
                "severity": "high" if kind != "expiry_risk" else "medium",
                "ingredient_id": ing.id,
                "menu_item_id": None,
                "period_from": period_start or start.date(),
                "period_to": period_end or today - timedelta(days=1),
                "metric_name": key,
                "observed": observed,
                "expected": expected,
                "deviation_pct": observed - expected
                if unit == "%"
                else ((observed - expected) / expected if expected else 0),
                "unit": unit,
                "title_ar": title_ar[:300],
                "title_en": title_en[:300],
                "explanation_ar": (
                    "نمط في البيانات؛ السبب المحتمل يحتاج مراجعة الوصفة والحصص والجرد."
                ),
                "explanation_en": (
                    "Observed pattern; likely causes require checking recipes, portions and counts."
                ),
                "suggested_action_ar": action_ar,
                "suggested_action_en": action_en,
                "evidence": evidence,
                "fingerprint": f"{kind}:{ing.id}:{key}:{period_start or start.date()}",
                "detected_at": now(),
            }
        )

    for i, ingredient in ledger.ingredients.items():
        grouped = defaultdict(list)
        for day in date_range(start.date(), today):
            row = ledger.consumption_row(i, midnight(day), midnight(day + timedelta(days=1)))
            if row["data_quality"] == "measured" and row["variance_pct"] is not None:
                grouped[(day.weekday() + 1) % 7].append(row["variance_pct"])
        groups = {wd: mean(values) for wd, values in grouped.items() if len(values) >= 3}
        if len(groups) >= 5:
            center, sigma = mean(groups.values()), pstdev(groups.values())
            for wd, observed in groups.items():
                if observed > 0.15 and observed > center + 2 * sigma:
                    evidence = [
                        {
                            "label": {"ar": "نسبة الفرق المرصودة", "en": "Observed variance"},
                            "value": observed,
                            "unit": "%",
                        },
                        {
                            "label": {"ar": "عدد الأيام المقاسة", "en": "Measured days"},
                            "value": len(grouped[wd]),
                            "unit": None,
                        },
                    ]
                    add(
                        "consumption_spike",
                        ingredient,
                        observed,
                        center,
                        "%",
                        f"ارتفاع استهلاك {ingredient.name_ar} يوم {WEEKDAYS[wd]['ar']}",
                        f"High {ingredient.name_en} consumption on {WEEKDAYS[wd]['en']}",
                        "راجع الحصص والوصفة ودقة الجرد في اليوم المحدد.",
                        "Review portions, recipes and count accuracy on the affected weekday.",
                        evidence,
                        f"weekday_{wd}",
                    )
        # Evaluate each of the two recent weeks against its own four preceding weeks.
        for offset in (0, 7):
            week_end = today - timedelta(days=offset)
            week_start = week_end - timedelta(days=7)

            def cost(lo, hi):
                return sum(
                    (
                        w.cost
                        for w in ledger.waste_in(midnight(lo), midnight(hi))
                        if w.ingredient_id == i
                    ),
                    ZERO,
                )

            previous = [
                float(
                    cost(
                        week_start - timedelta(days=7 * n), week_start - timedelta(days=7 * (n - 1))
                    )
                )
                for n in range(1, 5)
            ]
            if ledger.data_start is None or ledger.data_start > week_start - timedelta(days=28):
                continue
            observed = float(cost(week_start, week_end))
            average, sigma = mean(previous), pstdev(previous)
            if observed > average and observed > average + 2 * sigma:
                add(
                    "waste_spike",
                    ingredient,
                    observed,
                    average,
                    "ILS",
                    f"ارتفاع هدر {ingredient.name_ar}",
                    f"Waste spike: {ingredient.name_en}",
                    "راجع التخزين والتحضير وأسباب الهدر المسجلة.",
                    "Review storage, preparation and recorded waste reasons.",
                    [
                        {
                            "label": {"ar": "متوسط 4 أسابيع سابقة", "en": "Previous 4-week mean"},
                            "value": average,
                            "unit": "ILS",
                        }
                    ],
                    "weekly_waste",
                    week_start,
                    week_end - timedelta(days=1),
                )
                break
    for entry in expiring_batches(db, 3):
        if entry["at_risk_qty"] <= 0:
            continue
        ingredient = ledger.ingredients[entry["ingredient"]["id"]]
        add(
            "expiry_risk",
            ingredient,
            entry["batch"]["qty_remaining"],
            entry["batch"]["qty_remaining"] - Decimal(str(entry["at_risk_qty"])),
            ingredient.unit,
            f"مخزون {ingredient.name_ar} معرض لانتهاء الصلاحية",
            f"Expiry risk: {ingredient.name_en}",
            "راجع الدفعة واستعمل الأصناف المرتبطة قبل انتهاء الصلاحية.",
            "Review the batch and feature related dishes before expiry.",
            [
                {
                    "label": {"ar": "الكمية المعرضة للهدر", "en": "Quantity at risk"},
                    "value": entry["at_risk_qty"],
                    "unit": ingredient.unit,
                }
            ],
            f"batch_{entry['batch']['id']}",
            today,
            entry["batch"]["expires_at"],
        )
    created = updated = 0
    for values in candidates:
        existing = db.scalar(select(Anomaly).where(Anomaly.fingerprint == values["fingerprint"]))
        if existing is None:
            existing = Anomaly(**values)
            db.add(existing)
            created += 1
        else:
            for field, value in values.items():
                setattr(existing, field, value)
            updated += 1
        db.flush()
        kind = (
            "use_expiring"
            if existing.type == "expiry_risk"
            else ("adjust_portion" if existing.type == "consumption_spike" else "reduce_prep")
        )
        linked = db.scalar(select(Recommendation).where(Recommendation.anomaly_id == existing.id))
        if linked is None:
            linked = db.scalar(
                select(Recommendation).where(
                    Recommendation.ingredient_id == existing.ingredient_id,
                    Recommendation.type == kind,
                    Recommendation.anomaly_id.is_(None),
                    Recommendation.status == "pending",
                )
            )
        if linked is None:
            ingredient = ledger.ingredients[existing.ingredient_id]
            cost = sum(
                (w.cost for w in ledger.waste_in(start, end) if w.ingredient_id == ingredient.id),
                ZERO,
            )
            linked = Recommendation(
                type=kind,
                title_ar=existing.title_ar,
                title_en=existing.title_en,
                body_ar="وفر تقديري بافتراض تجنب 30% من الهدر المسجل؛ تحقق بعد التطبيق.",
                body_en=(
                    "Estimated savings assume 30% of recorded waste is avoidable; "
                    "measure after applying."
                ),
                expected_monthly_saving=money(cost / 42 * 30 * Decimal(".3")),
                confidence=0.6,
                data_source=data_source,
                ingredient_id=ingredient.id,
                status="pending",
                created_at=now(),
            )
            db.add(linked)
        linked.anomaly_id = existing.id
    db.flush()
    return {"created": created, "updated": updated}


def decide(db, row, status):
    allowed = {
        "pending": {"accepted", "rejected"},
        "accepted": {"applied", "rejected"},
        "rejected": {"accepted"},
        "applied": set(),
    }
    if row.status == status:
        return row
    if status not in allowed[row.status]:
        raise DomainError(
            409, "conflict", "Invalid recommendation transition", "تغيير حالة التوصية غير مسموح"
        )
    row.status = status
    if status == "applied":
        row.applied_at = now()
    else:
        row.decided_at = now()
    db.flush()
    return row


def measure(db, row):
    if row.status != "applied" or row.applied_at is None:
        raise DomainError(
            409,
            "conflict",
            "Apply the recommendation before measuring",
            "يجب تطبيق التوصية قبل قياسها",
        )
    today = now().date()
    applied = aware(row.applied_at).astimezone(TZ).date()
    after_days = min(14, (today - applied).days)
    if after_days < 14 and not get_settings().demo_mode or after_days <= 0:
        raise DomainError(
            409,
            "conflict",
            "Not enough complete days after application",
            "لم تتوفر أيام كاملة كافية بعد التطبيق",
        )
    ledger = Ledger(db, midnight(today))
    if ledger.data_start is None or ledger.data_start > applied - timedelta(days=14):
        raise DomainError(
            409, "conflict", "Missing before-period history", "بيانات الفترة السابقة ناقصة"
        )

    latest = max(
        [aware(at).astimezone(TZ).date() for at, *_ in ledger.sales]
        + [aware(w.logged_at).astimezone(TZ).date() for w in ledger.waste]
        + [aware(at).astimezone(TZ).date() for rows in ledger.counts.values() for at, _ in rows],
        default=ledger.data_start,
    )
    if latest < applied + timedelta(days=after_days - 1):
        raise DomainError(
            409, "conflict", "Missing after-period history", "بيانات الفترة اللاحقة ناقصة"
        )

    def cost(lo, hi):
        return sum(
            (
                w.cost
                for w in ledger.waste_in(midnight(lo), midnight(hi))
                if row.ingredient_id is None or w.ingredient_id == row.ingredient_id
            ),
            ZERO,
        )

    before = cost(applied - timedelta(days=14), applied) / 14
    after = cost(applied, applied + timedelta(days=after_days)) / after_days
    row.actual_monthly_saving = money((before - after) * 30)
    row.measured_at = now()
    row.result_note_ar = "مقارنة قبل وبعد، وليست إثباتاً سببياً؛ قد تتغير المبيعات والطلب."
    row.result_note_en = "Before/after comparison, not causal proof; sales and demand may differ."
    db.flush()
    return row
