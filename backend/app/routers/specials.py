from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import Field
from sqlalchemy import select

from app import schemas as s
from app.ai import use_it_up as dish_ideas
from app.errors import DomainError
from app.models import Special
from app.routers.core import DB
from app.services import specials
from app.services.inventory import now

router = APIRouter(prefix="/api/v1")


class Dish(s.Input):
    menu_item: s.MenuRef
    category: s.MenuCategory
    price: float
    qty_per_portion: float
    extra_portions: int
    usual_per_day: float
    at_risk_value_per_plate: float
    margin_per_plate: float
    food_cost_pct: float
    special_id: int | None


class AtRisk(s.Input):
    ingredient: s.IngredientRef
    batch_id: int
    expires_at: date
    days_to_expiry: int
    batch_qty: float
    at_risk_qty: float
    at_risk_value: float
    dishes: list[Dish]


class UseItUp(s.Input):
    days: int
    generated_at: datetime
    at_risk_value: float
    items: list[AtRisk]


class SpecialCreate(s.Input):
    menu_item_id: int = Field(gt=0)
    ingredient_id: int | None = Field(default=None, gt=0)
    discount_pct: Decimal = Field(ge=0, le=Decimal("0.5"), decimal_places=4)
    target_portions: int = Field(ge=1, le=500)


class SpecialPatch(s.Input):
    status: Literal["ended"]


class SpecialResult(s.Input):
    portions_sold: float
    qty_used: float
    value_saved: float


class SpecialOut(s.Input):
    id: int
    date: date
    menu_item: s.MenuRef
    ingredient: s.IngredientRef | None
    price: float
    discount_pct: float
    special_price: float
    target_portions: int
    status: Literal["active", "ended"]
    created_at: datetime
    result: SpecialResult | None


class IdeaLine(s.Input):
    ingredient: s.IngredientRef
    qty: float
    cost: float
    at_risk: bool


class DishIdea(s.Input):
    name: s.LocalizedText
    description: s.LocalizedText
    category: s.MenuCategory
    recipe: list[IdeaLine]
    cost_per_plate: float
    suggested_price: float
    food_cost_pct: float
    ai_generated: Literal[True]


class DishIdeas(s.Input):
    generated_at: datetime
    model: str
    based_on: list[s.IngredientRef]
    ideas: list[DishIdea]


@router.get("/recommendations/use-it-up", response_model=UseItUp)
def use_it_up(db: DB, days: Annotated[int, Query(ge=1, le=7)] = 3):
    return specials.use_it_up(db, days)


@router.get("/specials", response_model=list[SpecialOut])
def list_specials(db: DB, status: Literal["active", "ended"] | None = None):
    query = select(Special).order_by(Special.service_date.desc(), Special.id.desc())
    if status == "active":
        query = query.where(Special.ended_at.is_(None), Special.service_date == now().date())
    elif status == "ended":
        query = query.where(Special.ended_at.is_not(None))
    return [specials.output(db, row) for row in db.scalars(query)]


@router.post("/specials", response_model=SpecialOut, status_code=201)
def create(data: SpecialCreate, db: DB):
    return specials.output(db, specials.create(db, data))


@router.patch("/specials/{identity}", response_model=SpecialOut)
def end(identity: int, data: SpecialPatch, db: DB):
    row = specials.lock_special(db, identity)
    if row.ended_at:
        raise DomainError(409, "conflict", "Special has already ended", "العرض منتهي من قبل")
    row.ended_at = now()
    return specials.output(db, row)


@router.post("/recommendations/use-it-up/ideas", response_model=DishIdeas)
def ideas(data: dish_ideas.IdeaRequest, db: DB):
    return dish_ideas.generate(db, data.ingredient_ids)
