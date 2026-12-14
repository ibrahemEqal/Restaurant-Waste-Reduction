"""Persist daily specials and their explicitly tagged sales."""

import sqlalchemy as sa

from alembic import op

revision = "8c9bde2746fa"
down_revision = "3ba41b29f0ab"
branch_labels = None
depends_on = None


def sales_table():
    # SQLite recreates sales and skips reflected unnamed checks by default.
    checks = (
        (sa.CheckConstraint("qty > 0 AND unit_price >= 0"),)
        if op.get_bind().dialect.name == "sqlite"
        else ()
    )
    return op.batch_alter_table("sales", table_args=checks)


def upgrade():
    op.create_table(
        "specials",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("menu_item_id", sa.Integer(), sa.ForeignKey("menu_items.id"), nullable=False),
        sa.Column("ingredient_id", sa.Integer(), sa.ForeignKey("ingredients.id"), nullable=True),
        sa.Column("price", sa.Numeric(12, 2), nullable=False),
        sa.Column("discount_pct", sa.Numeric(5, 4), nullable=False),
        sa.Column("special_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("target_portions", sa.Integer(), nullable=False),
        sa.Column("at_risk_qty", sa.Numeric(12, 3), nullable=False),
        sa.Column("at_risk_value", sa.Numeric(12, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("date", "menu_item_id"),
        sa.UniqueConstraint("date", "ingredient_id"),
    )
    with sales_table() as batch:
        batch.add_column(sa.Column("special_id", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("special_qty_used", sa.Numeric(12, 3), nullable=True))
        batch.create_foreign_key("fk_sales_special", "specials", ["special_id"], ["id"])
        batch.create_index("ix_sales_special_id", ["special_id"])


def downgrade():
    with sales_table() as batch:
        batch.drop_index("ix_sales_special_id")
        batch.drop_constraint("fk_sales_special", type_="foreignkey")
        batch.drop_column("special_qty_used")
        batch.drop_column("special_id")
    op.drop_table("specials")
