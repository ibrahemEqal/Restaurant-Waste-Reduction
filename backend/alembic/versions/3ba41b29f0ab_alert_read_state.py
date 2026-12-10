"""Persist read state for anomaly alerts."""

import sqlalchemy as sa

from alembic import op

revision = "3ba41b29f0ab"
down_revision = "714891327f4b"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "anomalies",
        sa.Column("alert_read", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table(
        "iot_readings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("device_id", sa.String(100), nullable=False),
        sa.Column("weight_kg", sa.Numeric(12, 3), nullable=False),
        sa.Column("measured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.CheckConstraint("weight_kg > 0"),
    )
    op.create_index("ix_iot_readings_status", "iot_readings", ["status"])


def downgrade():
    op.drop_index("ix_iot_readings_status", table_name="iot_readings")
    op.drop_table("iot_readings")
    op.drop_column("anomalies", "alert_read")
