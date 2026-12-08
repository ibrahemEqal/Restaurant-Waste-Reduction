from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, model_validator

Qty = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=3)]
NonnegativeQty = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=3)]
Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
Unit = Literal["kg", "l", "pcs"]
IngredientCategory = Literal[
    "protein", "dairy", "produce", "dry", "sauce", "beverage", "prepared", "hookah"
]
MenuCategory = Literal[
    "pizza",
    "pasta",
    "manakish",
    "focaccia",
    "salad",
    "calzone",
    "appetizer",
    "hot_drink",
    "cold_drink",
    "iced_coffee",
    "mojito",
    "milkshake",
    "smoothie",
    "hookah",
    "dessert",
    "main",
    "breakfast",
    "sandwich",
]
WasteReason = Literal[
    "overproduction", "expiration", "spoilage", "prep_error", "customer_return", "portioning_error"
]
WasteStage = Literal["storage", "prep", "cooking", "service"]
WasteSource = Literal["manual", "nlp", "voice", "iot", "seed", "import"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class LocalizedText(Input):
    ar: str = Field(min_length=1, max_length=300)
    en: str = Field(min_length=1, max_length=300)


class IngredientCreate(Input):
    name: LocalizedText
    unit: Unit
    category: IngredientCategory
    unit_cost: Money
    shelf_life_days: int = Field(ge=0, le=3650)
    min_stock: NonnegativeQty
    safety_stock: NonnegativeQty
    lead_time_days: int = Field(ge=0, le=365)
    pack_size: Qty


class IngredientPatch(Input):
    name: LocalizedText | None = None
    unit: Unit | None = None
    category: IngredientCategory | None = None
    unit_cost: Money | None = None
    shelf_life_days: int | None = Field(default=None, ge=0, le=3650)
    min_stock: NonnegativeQty | None = None
    safety_stock: NonnegativeQty | None = None
    lead_time_days: int | None = Field(default=None, ge=0, le=365)
    pack_size: Qty | None = None

    @model_validator(mode="after")
    def no_explicit_null(self):
        if any(getattr(self, k) is None for k in self.model_fields_set):
            raise ValueError("Fields cannot be null")
        return self


class IngredientRef(BaseModel):
    id: int
    name: LocalizedText
    unit: Unit


class IngredientOut(IngredientRef):
    category: IngredientCategory
    unit_cost: float
    shelf_life_days: int
    min_stock: float
    safety_stock: float
    lead_time_days: int
    pack_size: float


T = TypeVar("T")


class Page[T](BaseModel):
    items: list[T]
    total: int


class BatchOut(BaseModel):
    id: int
    qty_received: float
    qty_remaining: float
    unit_cost: float
    received_at: datetime
    expires_at: date
    days_to_expiry: int
    status: Literal["ok", "expiring", "expired"]


class InventoryIngredient(IngredientRef):
    category: IngredientCategory
    unit_cost: float
    min_stock: float


class InventoryOut(BaseModel):
    ingredient: InventoryIngredient
    on_hand_qty: float
    on_hand_value: float
    status: Literal["ok", "low", "out"]
    nearest_expiry: date | None
    batches: list[BatchOut]


class PurchaseCreate(Input):
    ingredient_id: int = Field(gt=0)
    qty: Qty
    unit_cost: Money
    received_at: datetime | None = None
    expires_at: date | None = None
    supplier_name: str | None = Field(default=None, max_length=300)


class CountCreate(Input):
    ingredient_id: int = Field(gt=0)
    counted_qty: NonnegativeQty
    counted_at: datetime | None = None


class CountOut(BaseModel):
    id: int
    ingredient_id: int
    counted_qty: float
    counted_at: datetime


class RecipeLineCreate(Input):
    ingredient_id: int = Field(gt=0)
    qty: Qty


class RecipeReplace(Input):
    lines: list[RecipeLineCreate] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def unique_ingredients(self):
        ids = [line.ingredient_id for line in self.lines]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate recipe ingredient")
        return self


class MenuCreate(Input):
    name: LocalizedText
    category: MenuCategory
    price: Annotated[Money, Field(gt=0)]
    is_prepped: bool
    usual_prep_qty: int | None = Field(default=None, ge=0)
    recipe: list[RecipeLineCreate] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def unique_recipe(self):
        RecipeReplace(lines=self.recipe)
        return self


class MenuPatch(Input):
    name: LocalizedText | None = None
    category: MenuCategory | None = None
    price: Annotated[Money, Field(gt=0)] | None = None
    is_active: bool | None = None
    is_prepped: bool | None = None
    usual_prep_qty: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def no_null_required(self):
        if any(getattr(self, k) is None for k in self.model_fields_set - {"usual_prep_qty"}):
            raise ValueError("Fields cannot be null")
        return self


class MenuRef(BaseModel):
    id: int
    name: LocalizedText


class RecipeLineOut(BaseModel):
    ingredient: IngredientRef
    qty: float
    cost: float


class MenuOut(MenuRef):
    category: MenuCategory
    price: float
    is_active: bool
    is_prepped: bool
    usual_prep_qty: int | None
    recipe: list[RecipeLineOut]
    food_cost: float
    food_cost_pct: float


class MenuCategoryOut(BaseModel):
    key: MenuCategory
    name: LocalizedText
    item_count: int


class CategoriesOut(BaseModel):
    items: list[MenuCategoryOut]


class WasteCreate(Input):
    ingredient_id: int = Field(gt=0)
    qty: Qty
    reason: WasteReason
    stage: WasteStage
    source: WasteSource = "manual"
    note: str | None = Field(default=None, max_length=2000)
    logged_at: datetime | None = None


class WasteOut(BaseModel):
    id: int
    ingredient: IngredientRef
    qty: float
    unit_cost: float
    cost: float
    reason: WasteReason
    stage: WasteStage
    source: WasteSource
    note: str | None
    logged_at: datetime


class WastePage(Page[WasteOut]):
    total_cost: float


class SaleLine(Input):
    menu_item_id: int = Field(gt=0)
    qty: Qty
    unit_price: Money | None = None


class SalesCreate(Input):
    sold_at: datetime | None = None
    lines: list[SaleLine] = Field(min_length=1, max_length=500)


class CreatedSales(BaseModel):
    created: int


class HealthOut(BaseModel):
    status: Literal["ok"]
    version: str
    db: Literal["ok"]
    llm: Literal["ok", "unavailable"]


class Period(BaseModel):
    from_: date = Field(alias="from")
    to: date


class SettingsOut(BaseModel):
    restaurant: MenuRef
    currency: str
    timezone: str
    today: date
    data_range: Period
    data_sources: dict[str, bool]


class ExpiringOut(BaseModel):
    batch: BatchOut
    ingredient: IngredientRef
    value: float
    forecast_need_until_expiry: float
    at_risk_qty: float
    use_in: list[MenuRef]
    suggestion: LocalizedText
