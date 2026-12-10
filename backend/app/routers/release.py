"""Operational views backed by the same ledger and anomaly records as the dashboard."""

from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy import select

from app import schemas as s
from app.errors import DomainError
from app.models import Anomaly, Recommendation, Restaurant
from app.routers.core import DB
from app.services import analytics
from app.services.catalog import name, require
from app.services.intelligence import localized
from app.services.inventory import now
from app.services.ledger import Ledger
from app.services.periods import period_bounds

router = APIRouter(prefix="/api/v1")


class Branch(s.Input):
    id: int
    name: s.LocalizedText
    city: s.LocalizedText
    is_demo: bool


class BranchRow(s.Input):
    branch: Branch
    sales_total: float
    meals_sold: float
    waste_cost: float
    waste_pct: float
    food_cost_pct: float
    waste_per_meal: float
    rank: int


class BranchComparison(s.Input):
    period: s.Period
    ranked_by: Literal["waste_pct"]
    rows: list[BranchRow]


class Alert(s.Input):
    id: str
    type: Literal["anomaly"]
    severity: s.Severity
    title: s.LocalizedText
    body: s.LocalizedText
    link: str
    created_at: str
    read: bool


class AlertList(s.Input):
    items: list[Alert]
    total: int
    unread: int


class AlertPatch(s.Input):
    read: bool


class Report(s.Input):
    period_type: Literal["day", "week", "month"]
    period: s.Period
    previous_period: s.Period
    kpis: s.Kpis
    top_losses: list[dict]
    waste_by_reason: list[dict]
    anomalies: list[dict]
    recommendations: list[dict]
    generated_at: str


def main_branch(db: DB):
    restaurant = require(db, Restaurant, 1)
    return {
        "id": restaurant.id,
        "name": name(restaurant),
        "city": {"ar": "الفرع الرئيسي", "en": "Main location"},
        "is_demo": False,
    }


@router.get("/branches", response_model=list[Branch])
def branches(db: DB):
    return [main_branch(db)]


@router.get("/analytics/branches", response_model=BranchComparison)
def compare_branches(
    db: DB, from_: date | None = Query(None, alias="from"), to: date | None = None
):
    start, end = period_bounds(from_, to)
    overview = analytics.overview(db, start, end)
    fields = (
        "sales_total",
        "meals_sold",
        "waste_cost",
        "waste_pct",
        "food_cost_pct",
        "waste_per_meal",
    )
    row = {key: overview["kpis"][key]["value"] for key in fields}
    return {
        "period": overview["period"],
        "ranked_by": "waste_pct",
        "rows": [{**row, "branch": main_branch(db), "rank": 1}],
    }


def alert(row):
    return {
        "id": f"anomaly-{row.id}",
        "type": "anomaly",
        "severity": row.severity,
        "title": localized(row, "title"),
        "body": localized(row, "explanation"),
        "link": "/insights",
        "created_at": row.detected_at.isoformat(),
        "read": row.alert_read,
    }


@router.get("/alerts", response_model=AlertList)
def alerts(db: DB, status: Literal["all", "unread"] = "all"):
    rows = db.scalars(
        select(Anomaly)
        .where(Anomaly.status == "open")
        .order_by(Anomaly.detected_at.desc(), Anomaly.id.desc())
    ).all()
    return {
        "items": [alert(row) for row in rows if status == "all" or not row.alert_read],
        "total": len(rows) if status == "all" else sum(not row.alert_read for row in rows),
        "unread": sum(not row.alert_read for row in rows),
    }


@router.patch("/alerts/{identity}", response_model=Alert)
def mark_alert(identity: str, patch: AlertPatch, db: DB):
    prefix, _, key = identity.partition("-")
    if prefix != "anomaly" or not key.isascii() or not key.isdecimal() or len(key) > 10:
        raise DomainError(404, "not_found", "Alert not found", "التنبيه غير موجود")
    row = require(db, Anomaly, int(key))
    row.alert_read = patch.read
    return alert(row)


@router.get("/reports/summary", response_model=Report)
def report(db: DB, period: Literal["day", "week", "month"] = "week", date: date | None = None):
    last = date or now().date() - timedelta(days=1)
    first = last - timedelta(days={"day": 0, "week": 6, "month": 29}[period])
    start, end = period_bounds(first, last)
    overview = analytics.overview(db, start, end)
    anomalies = db.scalars(
        select(Anomaly)
        .where(Anomaly.period_from <= last, Anomaly.period_to >= first)
        .order_by(Anomaly.detected_at.desc(), Anomaly.id.desc())
    )
    recommendations = db.scalars(
        select(Recommendation)
        .where(Recommendation.created_at >= start, Recommendation.created_at < end)
        .order_by(Recommendation.created_at.desc(), Recommendation.id.desc())
    )
    return {
        "period_type": period,
        "period": overview["period"],
        "previous_period": overview["previous_period"],
        "kpis": overview["kpis"],
        "top_losses": overview["top_waste_ingredients"],
        "waste_by_reason": analytics.breakdown(Ledger(db, end), start, end, "reason")["rows"],
        "anomalies": [
            {
                "id": row.id,
                "title": localized(row, "title"),
                "severity": row.severity,
                "status": row.status,
            }
            for row in anomalies
        ],
        "recommendations": [
            {
                "id": row.id,
                "title": localized(row, "title"),
                "status": row.status,
                "expected_monthly_saving": float(row.expected_monthly_saving),
                "actual_monthly_saving": float(row.actual_monthly_saving)
                if row.actual_monthly_saving is not None
                else None,
            }
            for row in recommendations
        ],
        "generated_at": now().isoformat(),
    }
