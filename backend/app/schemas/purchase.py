import uuid
from datetime import datetime

from sqlmodel import Field, SQLModel


class PurchaseCreate(SQLModel):
    title: str = Field(default="", max_length=200)
    purchase_date: datetime | None = None


class PurchaseUpdate(SQLModel):
    title: str | None = Field(default=None, max_length=200)
    purchase_date: datetime | None = None


class PurchaseResponse(SQLModel):
    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    purchase_date: datetime
    closed: bool
    total_amount: float
    items_count: int
    created_at: datetime
    updated_at: datetime


class PurchasesResponse(SQLModel):
    data: list[PurchaseResponse]
    count: int


class PurchaseItemCreate(SQLModel):
    product_name: str
    firm: str | None = None
    supplier_article: str | None = None
    description: str | None = None
    purchase_price: float = 0.0
    sale_price: float = 0.0
    discount_price: float | None = None
    quantity_oct: float = 0.0
    quantity_usp: float = 0.0
    photo_base64: str | None = None
    is_draft: bool = False


class PurchaseItemUpdate(SQLModel):
    product_name: str | None = None
    firm: str | None = None
    supplier_article: str | None = None
    description: str | None = None
    purchase_price: float | None = None
    sale_price: float | None = None
    discount_price: float | None = None
    quantity_oct: float | None = None
    quantity_usp: float | None = None
    photo_base64: str | None = None
    is_draft: bool | None = None


class PurchaseItemResponse(SQLModel):
    id: uuid.UUID
    purchase_id: uuid.UUID
    product_name: str
    firm: str | None = None
    supplier_article: str | None = None
    description: str | None = None
    purchase_price: float
    sale_price: float
    discount_price: float | None = None
    quantity_oct: float
    quantity_usp: float
    photo_base64: str | None = None
    is_draft: bool
    created_at: datetime
    updated_at: datetime


class PurchaseWithItemsResponse(PurchaseResponse):
    items: list[PurchaseItemResponse]


class PurchaseDraftsResponse(SQLModel):
    data: list[PurchaseItemResponse]
    count: int
