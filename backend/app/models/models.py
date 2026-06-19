import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, Text
from sqlmodel import Field, Relationship, SQLModel


def get_datetime_utc() -> datetime:
    return datetime.now(timezone.utc)


class Purchase(SQLModel, table=True):
    __tablename__ = "purchases"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="user.id", ondelete="CASCADE")
    title: str = Field(default="", max_length=200)
    purchase_date: datetime = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    closed: bool = Field(default=False, sa_column=Column(Boolean, nullable=False))
    total_amount: float = Field(default=0.0, sa_column=Column(Float, nullable=False))
    items_count: int = Field(default=0, sa_column=Column(Integer, nullable=False))
    deleted_at: datetime | None = Field(
        default=None,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )

    user: Optional["User"] = Relationship(back_populates="purchases")  # noqa: F821
    items: list["PurchaseItem"] = Relationship(
        back_populates="purchase", cascade_delete=True
    )


class PurchaseItem(SQLModel, table=True):
    __tablename__ = "purchase_items"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    purchase_id: uuid.UUID = Field(
        foreign_key="purchases.id", ondelete="CASCADE"
    )
    product_name: str = Field(index=True)
    firm: str | None = Field(default=None, max_length=255)
    supplier_article: str | None = Field(default=None, max_length=100, index=True)
    description: str | None = Field(default=None, max_length=500)
    purchase_price: float = Field(default=0.0, sa_column=Column(Float, nullable=False))
    sale_price: float = Field(default=0.0, sa_column=Column(Float, nullable=False))
    discount_price: float | None = Field(
        default=None, sa_column=Column(Float, nullable=True)
    )
    quantity_oct: float = Field(default=0.0, sa_column=Column(Float, nullable=False))
    quantity_usp: float = Field(default=0.0, sa_column=Column(Float, nullable=False))
    photo_base64: str | None = Field(
        default=None, sa_column=Column(Text, nullable=True)
    )
    is_draft: bool = Field(default=False, sa_column=Column(Boolean, nullable=False))
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )

    purchase: Optional[Purchase] = Relationship(back_populates="items")


class RecognizeRequest(SQLModel):
    text: str


class RecognizeImageRequest(SQLModel):
    image_base64: str


class RecognizeResponse(SQLModel):
    product_name: str
    article: str
    price: float
    firm: str = ""
    quantity_oct: float = 0.0
    quantity_usp: float = 0.0
