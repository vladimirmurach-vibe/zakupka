"""add purchase totals and soft delete

Revision ID: b7c4e8f2a1d0
Revises: 39bde475d1d3
Create Date: 2026-06-16 13:20:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "b7c4e8f2a1d0"
down_revision = "39bde475d1d3"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "purchases",
        sa.Column("total_amount", sa.Float(), nullable=False, server_default="0"),
    )
    op.add_column(
        "purchases",
        sa.Column("items_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "purchases",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.alter_column("purchases", "total_amount", server_default=None)
    op.alter_column("purchases", "items_count", server_default=None)


def downgrade():
    op.drop_column("purchases", "deleted_at")
    op.drop_column("purchases", "items_count")
    op.drop_column("purchases", "total_amount")
