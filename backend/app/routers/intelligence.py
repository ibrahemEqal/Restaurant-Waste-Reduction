from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.db import get_db
from app.ml.forecast import Demand
from app.models import Anomaly, Recommendation
from app.services import intelligence as service
from app.services.catalog import require
from app.services.inventory import now
from app.simulate.whatif import simulate

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(get_db, scope="function")]
Days = Annotated[int, Query(ge=1, le=90)]
Limit = Annotated[int, Query(ge=1, le=500)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/anomalies", response_model=s.Page[s.AnomalyOut])
def anomalies(
    db: DB,
    status: s.AnomalyStatus | None = None,
    severity: s.Severity | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
):
    rows = service.list_anomalies(db, status, severity)
    return {
        "items": [service.anomaly_out(db, r) for r in rows[offset : offset + limit]],
        "total": len(rows),
    }


@router.post("/anomalies/run", response_model=s.RunResult)
def run(db: DB):
    return service.detect(db)


@router.get("/anomalies/{identity}", response_model=s.AnomalyOut)
def anomaly(identity: int, db: DB):
    return service.anomaly_out(db, require(db, Anomaly, identity))


@router.patch("/anomalies/{identity}", response_model=s.AnomalyOut)
def update_anomaly(identity: int, data: s.AnomalyPatch, db: DB):
    row = require(db, Anomaly, identity)
    row.status = data.status
    db.flush()
    return service.anomaly_out(db, row)


@router.get("/forecast/demand", response_model=s.ForecastOut)
def forecast(db: DB, start: date | None = None, days: Days = 7):
    return Demand(db).demand(start or now().date() + timedelta(days=1), days)


@router.get("/forecast/ingredients", response_model=s.IngredientForecastOut)
def ingredients(db: DB, start: date | None = None, days: Days = 7):
    return Demand(db).ingredient_needs(start or now().date() + timedelta(days=1), days)


@router.get("/forecast/accuracy", response_model=s.AccuracyOut)
def accuracy(db: DB, days: Days = 14):
    return Demand(db).accuracy(days)


@router.get("/recommendations/purchasing", response_model=s.PurchasingOut)
def purchasing(db: DB, days: Days = 3):
    return Demand(db).purchasing(days)


@router.get("/recommendations", response_model=s.Page[s.RecommendationOut])
def recommendations(
    db: DB, status: s.RecommendationStatus | None = None, limit: Limit = 50, offset: Offset = 0
):
    query = select(Recommendation).order_by(Recommendation.created_at.desc(), Recommendation.id)
    if status:
        query = query.where(Recommendation.status == status)
    rows = list(db.scalars(query))
    return {
        "items": [service.recommendation_out(db, r) for r in rows[offset : offset + limit]],
        "total": len(rows),
    }


@router.patch("/recommendations/{identity}", response_model=s.RecommendationOut)
def update_recommendation(identity: int, data: s.RecommendationPatch, db: DB):
    row = db.scalar(select(Recommendation).where(Recommendation.id == identity).with_for_update())
    if row is None:
        row = require(db, Recommendation, identity)
    return service.recommendation_out(db, service.decide(db, row, data.status))


@router.post("/recommendations/{identity}/measure", response_model=s.RecommendationOut)
def measure(identity: int, db: DB):
    row = db.scalar(select(Recommendation).where(Recommendation.id == identity).with_for_update())
    if row is None:
        row = require(db, Recommendation, identity)
    return service.recommendation_out(db, service.measure(db, row))


@router.post("/simulate", response_model=s.SimulateOut)
def what_if(data: s.SimulateInput, db: DB):
    return simulate(db, data)
