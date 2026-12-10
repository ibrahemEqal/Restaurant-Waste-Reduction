from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import schemas as s
from app.db import get_db
from app.models import Ingredient
from app.services import analytics
from app.services.catalog import require
from app.services.ledger import Ledger
from app.services.periods import period_bounds

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(get_db, scope="function")]
From = Annotated[date | None, Query(alias="from")]


@router.get("/sales/summary", response_model=s.SalesSummaryOut)
def sales_summary(
    db: DB,
    from_: From = None,
    to: date | None = None,
    group_by: Literal["day", "menu_item", "hour"] = "day",
):
    start, end = period_bounds(from_, to)
    return analytics.sales_summary(Ledger(db, end), start, end, group_by)


@router.get("/analytics/consumption", response_model=s.ConsumptionOut)
def consumption(db: DB, from_: From = None, to: date | None = None):
    start, end = period_bounds(from_, to)
    return Ledger(db, end).consumption(start, end)


@router.get("/analytics/consumption/{ingredient_id}", response_model=s.ConsumptionDetailOut)
def consumption_detail(ingredient_id: int, db: DB, from_: From = None, to: date | None = None):
    require(db, Ingredient, ingredient_id)
    start, end = period_bounds(from_, to)
    return Ledger(db, end).consumption_detail(ingredient_id, start, end)


@router.get("/analytics/overview", response_model=s.OverviewOut)
def overview(db: DB, from_: From = None, to: date | None = None):
    start, end = period_bounds(from_, to)
    return analytics.overview(db, start, end)


@router.get("/analytics/waste-breakdown", response_model=s.BreakdownOut)
def breakdown(db: DB, from_: From = None, to: date | None = None, by: s.BreakdownBy = "ingredient"):
    start, end = period_bounds(from_, to)
    return analytics.breakdown(Ledger(db, end), start, end, by)


@router.get("/analytics/waste-trend", response_model=s.TrendOut)
def trend(
    db: DB, from_: From = None, to: date | None = None, interval: Literal["day", "week"] = "day"
):
    start, end = period_bounds(from_, to)
    return analytics.waste_trend(Ledger(db, end), start, end, interval)


@router.post("/demo/reset", response_model=s.ResetOut)
def demo_reset(db: DB):
    from app.seed.history import reset_demo

    return reset_demo(db)
