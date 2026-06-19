"""add_purchases_with_items

Revision ID: 39bde475d1d3
Revises: a3b8c9d1e2f4
Create Date: 2026-06-16 10:04:43.836322

"""
from alembic import op
import sqlalchemy as sa


revision = "39bde475d1d3"
down_revision = "a3b8c9d1e2f4"
branch_labels = None
depends_on = None


def upgrade():
    # --- purchases ---
    op.add_column(
        "purchases",
        sa.Column("closed", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "purchases",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.drop_column("purchases", "total_amount")
    op.drop_column("purchases", "items_count")
    op.alter_column("purchases", "closed", server_default=None)

    # --- purchase_items ---
    op.drop_index("ix_purchase_items_article", table_name="purchase_items")

    op.add_column("purchase_items", sa.Column("firm", sa.String(length=255), nullable=True))
    op.add_column(
        "purchase_items",
        sa.Column("supplier_article", sa.String(length=100), nullable=True),
    )
    op.add_column(
        "purchase_items", sa.Column("description", sa.String(length=500), nullable=True)
    )
    op.add_column(
        "purchase_items",
        sa.Column("purchase_price", sa.Float(), nullable=False, server_default="0"),
    )
    op.add_column(
        "purchase_items",
        sa.Column("sale_price", sa.Float(), nullable=False, server_default="0"),
    )
    op.add_column("purchase_items", sa.Column("discount_price", sa.Float(), nullable=True))
    op.add_column(
        "purchase_items",
        sa.Column("quantity_oct", sa.Float(), nullable=False, server_default="0"),
    )
    op.add_column(
        "purchase_items",
        sa.Column("quantity_usp", sa.Float(), nullable=False, server_default="0"),
    )
    op.add_column("purchase_items", sa.Column("photo_base64", sa.Text(), nullable=True))
    op.add_column(
        "purchase_items",
        sa.Column("is_draft", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "purchase_items",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # migrate legacy data
    op.execute(
        """
        UPDATE purchase_items SET
            purchase_price = COALESCE(price_per_unit::float, 0),
            sale_price = COALESCE(price_per_unit::float, 0),
            supplier_article = article,
            quantity_oct = COALESCE(quantity::float, 0),
            quantity_usp = 0
        """
    )

    op.drop_column("purchase_items", "article")
    op.drop_column("purchase_items", "price_per_unit")
    op.drop_column("purchase_items", "quantity")
    op.drop_column("purchase_items", "raw_ocr_text")
    op.drop_column("purchase_items", "raw_ai_response")

    op.alter_column("purchase_items", "purchase_price", server_default=None)
    op.alter_column("purchase_items", "sale_price", server_default=None)
    op.alter_column("purchase_items", "quantity_oct", server_default=None)
    op.alter_column("purchase_items", "quantity_usp", server_default=None)
    op.alter_column("purchase_items", "is_draft", server_default=None)

    op.create_index(
        op.f("ix_purchase_items_supplier_article"),
        "purchase_items",
        ["supplier_article"],
        unique=False,
    )


def downgrade():
    op.drop_index(op.f("ix_purchase_items_supplier_article"), table_name="purchase_items")

    op.add_column(
        "purchase_items",
        sa.Column("raw_ai_response", sa.String(), nullable=True),
    )
    op.add_column(
        "purchase_items", sa.Column("raw_ocr_text", sa.String(), nullable=True)
    )
    op.add_column(
        "purchase_items",
        sa.Column("quantity", sa.Numeric(precision=10, scale=3), nullable=False),
    )
    op.add_column(
        "purchase_items",
        sa.Column("price_per_unit", sa.Numeric(precision=10, scale=2), nullable=False),
    )
    op.add_column(
        "purchase_items", sa.Column("article", sa.String(), nullable=False)
    )

    op.execute(
        """
        UPDATE purchase_items SET
            article = COALESCE(supplier_article, ''),
            price_per_unit = purchase_price,
            quantity = quantity_oct
        """
    )

    op.drop_column("purchase_items", "updated_at")
    op.drop_column("purchase_items", "is_draft")
    op.drop_column("purchase_items", "photo_base64")
    op.drop_column("purchase_items", "quantity_usp")
    op.drop_column("purchase_items", "quantity_oct")
    op.drop_column("purchase_items", "discount_price")
    op.drop_column("purchase_items", "sale_price")
    op.drop_column("purchase_items", "purchase_price")
    op.drop_column("purchase_items", "description")
    op.drop_column("purchase_items", "supplier_article")
    op.drop_column("purchase_items", "firm")

    op.create_index(
        "ix_purchase_items_article", "purchase_items", ["article"], unique=False
    )

    op.add_column(
        "purchases",
        sa.Column("items_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "purchases",
        sa.Column(
            "total_amount",
            sa.Numeric(precision=10, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.drop_column("purchases", "updated_at")
    op.drop_column("purchases", "closed")
