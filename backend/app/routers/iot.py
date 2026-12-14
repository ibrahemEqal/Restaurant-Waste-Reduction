"""Ingest readings and assign them to waste within the same transaction."""

from datetime import datetime
from decimal import Decimal
from hmac import compare_digest
from random import randint
from typing import Annotated, Literal

from fastapi import APIRouter, Header
from sqlalchemy import func, select

from app import schemas as s
from app.config import get_settings
from app.errors import DomainError
from app.models import Ingredient, ScaleReading
from app.routers.core import DB, Limit, Offset, create_waste
from app.services.catalog import require
from app.services.inventory import event_time

router = APIRouter(prefix="/api/v1/iot")
Status = Literal["pending", "assigned", "discarded"]
DeviceToken = Annotated[str | None, Header(alias="X-Device-Token")]


class ReadingIn(s.Input):
    device_id: Annotated[str, s.Field(min_length=1, max_length=100)]
    weight_kg: s.Qty
    measured_at: datetime | None = None


class ReadingOut(s.Input):
    id: int
    device_id: str
    weight_kg: float
    measured_at: datetime
    status: Status


class Simulate(s.Input):
    weight_kg: s.Qty | None = None


class Assignment(s.Input):
    ingredient_id: Annotated[int, s.Field(gt=0)]
    reason: s.WasteReason
    stage: s.WasteStage
    note: Annotated[str | None, s.Field(max_length=2000)] = None
    qty_override: s.Qty | None = None


def check_token(token: str | None):
    expected = get_settings().iot_device_token.get_secret_value()
    if not expected or not token or not compare_digest(token.encode(), expected.encode()):
        raise DomainError(403, "forbidden", "Invalid scale token", "رمز الميزان غير صالح")


def record(db: DB, data: ReadingIn):
    row = ScaleReading(
        device_id=data.device_id, weight_kg=data.weight_kg, measured_at=event_time(data.measured_at)
    )
    db.add(row)
    db.flush()
    return row


@router.post("/readings", response_model=ReadingOut, status_code=201)
def ingest(data: ReadingIn, db: DB, token: DeviceToken = None):
    check_token(token)
    return record(db, data)


@router.get("/readings", response_model=s.Page[ReadingOut])
def readings(db: DB, status: Status = "pending", limit: Limit = 50, offset: Offset = 0):
    cond = ScaleReading.status == status
    rows = db.scalars(
        select(ScaleReading)
        .where(cond)
        .order_by(ScaleReading.measured_at.desc(), ScaleReading.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return {
        "items": rows,
        "total": db.scalar(select(func.count()).select_from(ScaleReading).where(cond)),
    }


@router.post("/simulate", response_model=ReadingOut, status_code=201)
def simulate(data: Simulate, db: DB, token: DeviceToken = None):
    if not get_settings().demo_mode:
        check_token(token)
    return record(
        db,
        ReadingIn(
            device_id="simulator", weight_kg=data.weight_kg or Decimal(randint(300, 2500)) / 1000
        ),
    )


def pending(db: DB, identity: int):
    row = db.scalar(select(ScaleReading).where(ScaleReading.id == identity).with_for_update())
    if row is None:
        return require(db, ScaleReading, identity)
    if row.status != "pending":
        raise DomainError(
            409, "conflict", "Reading was already handled", "تم التعامل مع القراءة مسبقًا"
        )
    return row


@router.post("/readings/{identity}/assign", response_model=s.WasteOut, status_code=201)
def assign(identity: int, data: Assignment, db: DB):
    row = pending(db, identity)
    ingredient = require(db, Ingredient, data.ingredient_id)
    if ingredient.unit == "pcs" and data.qty_override is None:
        raise DomainError(422, "validation_error", "Enter the number of pieces", "أدخل عدد القطع")
    waste = create_waste(
        s.WasteCreate(
            ingredient_id=ingredient.id,
            qty=data.qty_override or row.weight_kg,
            reason=data.reason,
            stage=data.stage,
            source="iot",
            note=data.note,
            logged_at=row.measured_at,
        ),
        db,
    )
    row.status = "assigned"
    return waste


@router.post("/readings/{identity}/discard", response_model=ReadingOut)
def discard(identity: int, db: DB):
    row = pending(db, identity)
    row.status = "discarded"
    return row
