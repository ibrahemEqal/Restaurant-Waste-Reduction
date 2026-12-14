from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, UTCDateTime

QTY = Numeric(12, 3)
MONEY = Numeric(12, 2)


class Restaurant(Base):
    __tablename__ = "restaurants"
    id: Mapped[int] = mapped_column(primary_key=True)
    name_ar: Mapped[str] = mapped_column(Text)
    name_en: Mapped[str] = mapped_column(Text)
    currency: Mapped[str] = mapped_column(default="ILS")
    timezone: Mapped[str] = mapped_column(default="Asia/Hebron")


class Ingredient(Base):
    __tablename__ = "ingredients"
    __table_args__ = (
        CheckConstraint("unit IN ('kg','l','pcs')"),
        CheckConstraint("unit_cost >= 0 AND min_stock >= 0 AND safety_stock >= 0"),
        CheckConstraint("pack_size > 0 AND shelf_life_days >= 0 AND lead_time_days >= 0"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    name_ar: Mapped[str] = mapped_column(Text)
    name_en: Mapped[str] = mapped_column(Text)
    unit: Mapped[str] = mapped_column(String(8))
    category: Mapped[str] = mapped_column(String(32))
    unit_cost: Mapped[Decimal] = mapped_column(MONEY)
    shelf_life_days: Mapped[int]
    min_stock: Mapped[Decimal] = mapped_column(QTY)
    safety_stock: Mapped[Decimal] = mapped_column(QTY)
    lead_time_days: Mapped[int]
    pack_size: Mapped[Decimal] = mapped_column(QTY)


class MenuItem(Base):
    __tablename__ = "menu_items"
    __table_args__ = (CheckConstraint("price > 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    name_ar: Mapped[str] = mapped_column(Text)
    name_en: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(32))
    popularity: Mapped[Decimal] = mapped_column(QTY, default=1)
    price: Mapped[Decimal] = mapped_column(MONEY)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_prepped: Mapped[bool] = mapped_column(Boolean, default=False)
    usual_prep_qty: Mapped[int | None]


class RecipeItem(Base):
    __tablename__ = "recipe_items"
    __table_args__ = (CheckConstraint("qty > 0"),)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), primary_key=True)
    qty: Mapped[Decimal] = mapped_column(QTY)


class Batch(Base):
    __tablename__ = "inventory_batches"
    __table_args__ = (
        CheckConstraint("qty_received > 0 AND qty_remaining >= 0"),
        CheckConstraint("unit_cost >= 0"),
        CheckConstraint("data_source IN ('seed','import','app')"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), index=True)
    qty_received: Mapped[Decimal] = mapped_column(QTY)
    qty_remaining: Mapped[Decimal] = mapped_column(QTY)
    unit_cost: Mapped[Decimal] = mapped_column(MONEY)
    received_at: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    expires_at: Mapped[date] = mapped_column(Date, index=True)
    supplier_name: Mapped[str | None] = mapped_column(Text)
    data_source: Mapped[str] = mapped_column(default="app")


class StockCount(Base):
    __tablename__ = "stock_counts"
    __table_args__ = (CheckConstraint("counted_qty >= 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), index=True)
    counted_qty: Mapped[Decimal] = mapped_column(QTY)
    counted_at: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    data_source: Mapped[str] = mapped_column(default="app")


class Special(Base):
    __tablename__ = "specials"
    __table_args__ = (
        UniqueConstraint("date", "menu_item_id"),
        UniqueConstraint("date", "ingredient_id"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    service_date: Mapped[date] = mapped_column("date", Date)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"))
    ingredient_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id"))
    price: Mapped[Decimal] = mapped_column(MONEY)
    discount_pct: Mapped[Decimal] = mapped_column(Numeric(5, 4))
    special_price: Mapped[Decimal] = mapped_column(MONEY)
    target_portions: Mapped[int]
    at_risk_qty: Mapped[Decimal] = mapped_column(QTY)
    at_risk_value: Mapped[Decimal] = mapped_column(MONEY)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime())
    ended_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class Sale(Base):
    __tablename__ = "sales"
    __table_args__ = (CheckConstraint("qty > 0 AND unit_price >= 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    sold_at: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), index=True)
    qty: Mapped[Decimal] = mapped_column(QTY)
    unit_price: Mapped[Decimal] = mapped_column(MONEY)
    special_id: Mapped[int | None] = mapped_column(ForeignKey("specials.id"), index=True)
    special_qty_used: Mapped[Decimal | None] = mapped_column(QTY)
    data_source: Mapped[str] = mapped_column(default="app")


class WasteEntry(Base):
    __tablename__ = "waste_entries"
    __table_args__ = (CheckConstraint("qty > 0 AND unit_cost >= 0 AND cost >= 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), index=True)
    qty: Mapped[Decimal] = mapped_column(QTY)
    unit_cost: Mapped[Decimal] = mapped_column(MONEY)
    cost: Mapped[Decimal] = mapped_column(MONEY)
    reason: Mapped[str] = mapped_column(String(32))
    stage: Mapped[str] = mapped_column(String(32))
    source: Mapped[str] = mapped_column(String(16), default="manual")
    note: Mapped[str | None] = mapped_column(Text)
    logged_at: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    data_source: Mapped[str] = mapped_column(default="app")


class ScaleReading(Base):
    __tablename__ = "iot_readings"
    __table_args__ = (CheckConstraint("weight_kg > 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[str] = mapped_column(String(100))
    weight_kg: Mapped[Decimal] = mapped_column(QTY)
    measured_at: Mapped[datetime] = mapped_column(UTCDateTime())
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)


class WasteAllocation(Base):
    """Exact FEFO allocations allow deleting a waste entry without inventing stock."""

    __tablename__ = "waste_allocations"
    __table_args__ = (CheckConstraint("qty > 0"),)
    waste_entry_id: Mapped[int] = mapped_column(ForeignKey("waste_entries.id"), primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("inventory_batches.id"), primary_key=True)
    qty: Mapped[Decimal] = mapped_column(QTY)


class Recommendation(Base):
    __tablename__ = "recommendations"
    __table_args__ = (
        CheckConstraint("confidence >= 0 AND confidence <= 1"),
        CheckConstraint("expected_monthly_saving >= 0"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String(32))
    title_ar: Mapped[str] = mapped_column(Text)
    title_en: Mapped[str] = mapped_column(Text)
    body_ar: Mapped[str] = mapped_column(Text)
    body_en: Mapped[str] = mapped_column(Text)
    expected_monthly_saving: Mapped[Decimal] = mapped_column(MONEY)
    confidence: Mapped[Decimal] = mapped_column(Numeric(5, 4))
    ingredient_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id"))
    menu_item_id: Mapped[int | None] = mapped_column(ForeignKey("menu_items.id"))
    anomaly_id: Mapped[int | None]
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime())
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    applied_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    measured_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    actual_monthly_saving: Mapped[Decimal | None] = mapped_column(MONEY)
    result_note_ar: Mapped[str | None] = mapped_column(Text)
    result_note_en: Mapped[str | None] = mapped_column(Text)
    data_source: Mapped[str] = mapped_column(default="app")


class Anomaly(Base):
    __tablename__ = "anomalies"
    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String(32))
    severity: Mapped[str] = mapped_column(String(16))
    ingredient_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id"))
    menu_item_id: Mapped[int | None] = mapped_column(ForeignKey("menu_items.id"))
    period_from: Mapped[date] = mapped_column(Date)
    period_to: Mapped[date] = mapped_column(Date)
    metric_name: Mapped[str]
    observed: Mapped[Decimal] = mapped_column(Numeric(16, 6))
    expected: Mapped[Decimal] = mapped_column(Numeric(16, 6))
    deviation_pct: Mapped[Decimal] = mapped_column(Numeric(16, 6))
    unit: Mapped[str]
    title_ar: Mapped[str] = mapped_column(Text)
    title_en: Mapped[str] = mapped_column(Text)
    explanation_ar: Mapped[str] = mapped_column(Text)
    explanation_en: Mapped[str] = mapped_column(Text)
    suggested_action_ar: Mapped[str] = mapped_column(Text)
    suggested_action_en: Mapped[str] = mapped_column(Text)
    evidence: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(default="open")
    detected_at: Mapped[datetime] = mapped_column(UTCDateTime())
    fingerprint: Mapped[str] = mapped_column(unique=True)
    alert_read: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")


class Conversation(Base):
    __tablename__ = "advisor_conversations"
    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime())


class Message(Base):
    __tablename__ = "advisor_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("advisor_conversations.id"), index=True)
    role: Mapped[str]
    content: Mapped[str] = mapped_column(Text)
    sources: Mapped[list | None] = mapped_column(JSON)
    data: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime())
