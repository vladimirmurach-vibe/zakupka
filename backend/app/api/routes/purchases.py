import io
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from sqlmodel import col, func, select

from app.api.deps import CurrentUser, SessionDep
from app.models import Message, Purchase, PurchaseItem
from app.services.purchase_export import build_purchase_export_zip
from app.schemas.purchase import (
    PurchaseCreate,
    PurchaseDraftsResponse,
    PurchaseItemCreate,
    PurchaseItemResponse,
    PurchaseItemUpdate,
    PurchaseResponse,
    PurchasesResponse,
    PurchaseUpdate,
    PurchaseWithItemsResponse,
)

router = APIRouter(prefix="/purchases", tags=["purchases"])
items_router = APIRouter(prefix="/items", tags=["purchase-items"])


def _touch_updated_at(entity: Purchase | PurchaseItem) -> None:
    entity.updated_at = datetime.now(timezone.utc)


def _not_deleted() -> Any:
    return col(Purchase.deleted_at).is_(None)


def _recalculate_purchase_totals(session: SessionDep, purchase: Purchase) -> None:
    items = session.exec(
        select(PurchaseItem).where(
            PurchaseItem.purchase_id == purchase.id,
            PurchaseItem.is_draft == False,  # noqa: E712
        )
    ).all()
    purchase.items_count = len(items)
    purchase.total_amount = sum(
        item.purchase_price * (item.quantity_oct + item.quantity_usp) for item in items
    )


def _get_user_purchase(
    session: SessionDep,
    current_user: CurrentUser,
    purchase_id: uuid.UUID,
    *,
    allow_closed: bool = True,
) -> Purchase:
    purchase = session.get(Purchase, purchase_id)
    if not purchase or purchase.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Purchase not found")
    if purchase.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if not allow_closed and purchase.closed:
        raise HTTPException(status_code=400, detail="Purchase is closed")
    return purchase


def _get_purchase_item(
    session: SessionDep, current_user: CurrentUser, item_id: uuid.UUID
) -> PurchaseItem:
    item = session.get(PurchaseItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Purchase item not found")
    _get_user_purchase(session, current_user, item.purchase_id)
    return item


def _list_purchases_query(
    session: SessionDep,
    current_user: CurrentUser,
    *,
    closed: bool,
    skip: int,
    limit: int,
) -> PurchasesResponse:
    base_filter = (
        Purchase.user_id == current_user.id,
        Purchase.closed == closed,
        _not_deleted(),
    )
    count = session.exec(
        select(func.count()).select_from(Purchase).where(*base_filter)
    ).one()
    purchases = session.exec(
        select(Purchase)
        .where(*base_filter)
        .order_by(col(Purchase.created_at).desc())
        .offset(skip)
        .limit(limit)
    ).all()
    return PurchasesResponse(
        data=[PurchaseResponse.model_validate(p) for p in purchases],
        count=count,
    )


@router.get("/", response_model=PurchasesResponse)
def read_open_purchases(
    session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100
) -> Any:
    """Список открытых (не закрытых) закупок."""
    return _list_purchases_query(
        session, current_user, closed=False, skip=skip, limit=limit
    )


@router.get("/closed", response_model=PurchasesResponse)
def read_closed_purchases(
    session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100
) -> Any:
    """Список закрытых закупок."""
    return _list_purchases_query(
        session, current_user, closed=True, skip=skip, limit=limit
    )


@router.get("/drafts", response_model=PurchaseDraftsResponse)
def read_draft_items(
    session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100
) -> Any:
    """Список черновиков позиций текущего пользователя."""
    statement = (
        select(PurchaseItem)
        .join(Purchase)
        .where(
            Purchase.user_id == current_user.id,
            Purchase.deleted_at.is_(None),  # type: ignore[union-attr]
            PurchaseItem.is_draft == True,  # noqa: E712
        )
        .order_by(col(PurchaseItem.created_at).desc())
    )
    count = session.exec(
        select(func.count())
        .select_from(PurchaseItem)
        .join(Purchase)
        .where(
            Purchase.user_id == current_user.id,
            Purchase.deleted_at.is_(None),  # type: ignore[union-attr]
            PurchaseItem.is_draft == True,  # noqa: E712
        )
    ).one()
    items = session.exec(statement.offset(skip).limit(limit)).all()
    return PurchaseDraftsResponse(
        data=[PurchaseItemResponse.model_validate(i) for i in items],
        count=count,
    )


@router.post("/", response_model=PurchaseResponse)
def create_purchase(
    *, session: SessionDep, current_user: CurrentUser, purchase_in: PurchaseCreate
) -> Any:
    purchase = Purchase(
        title=purchase_in.title,
        user_id=current_user.id,
    )
    if purchase_in.purchase_date is not None:
        purchase.purchase_date = purchase_in.purchase_date
    session.add(purchase)
    session.commit()
    session.refresh(purchase)
    return purchase


@router.get("/{id}", response_model=PurchaseWithItemsResponse)
def read_purchase(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Any:
    purchase = _get_user_purchase(session, current_user, id)
    items = session.exec(
        select(PurchaseItem)
        .where(
            PurchaseItem.purchase_id == purchase.id,
            PurchaseItem.is_draft == False,  # noqa: E712
        )
        .order_by(col(PurchaseItem.created_at).desc())
    ).all()
    return PurchaseWithItemsResponse(
        **PurchaseResponse.model_validate(purchase).model_dump(),
        items=[PurchaseItemResponse.model_validate(item) for item in items],
    )


@router.put("/{id}", response_model=PurchaseResponse)
def update_purchase(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    purchase_in: PurchaseUpdate,
) -> Any:
    purchase = _get_user_purchase(
        session, current_user, id, allow_closed=False
    )
    update_dict = purchase_in.model_dump(exclude_unset=True)
    allowed = {k: v for k, v in update_dict.items() if k in {"title", "purchase_date"}}
    purchase.sqlmodel_update(allowed)
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    session.refresh(purchase)
    return purchase


@router.delete("/{id}")
def delete_purchase(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Message:
    purchase = _get_user_purchase(session, current_user, id)
    purchase.deleted_at = datetime.now(timezone.utc)
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    return Message(message="Purchase deleted successfully")


@router.post("/{id}/export")
@router.get("/{id}/export")
def export_purchase(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> StreamingResponse:
    """Экспорт закупки в DOCX (ZIP с отделами Основной и Распродажа)."""
    purchase = _get_user_purchase(session, current_user, id)
    items = session.exec(
        select(PurchaseItem)
        .where(
            PurchaseItem.purchase_id == purchase.id,
            PurchaseItem.is_draft == False,  # noqa: E712
        )
        .order_by(col(PurchaseItem.created_at).asc())
    ).all()

    zip_bytes, zip_filename = build_purchase_export_zip(purchase, items)
    return StreamingResponse(
        io.BytesIO(zip_bytes),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{zip_filename}"',
        },
    )


@router.post("/{id}/close", response_model=PurchaseResponse)
def close_purchase(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Any:
    purchase = _get_user_purchase(
        session, current_user, id, allow_closed=False
    )
    draft_count = session.exec(
        select(func.count())
        .select_from(PurchaseItem)
        .where(
            PurchaseItem.purchase_id == purchase.id,
            PurchaseItem.is_draft == True,  # noqa: E712
        )
    ).one()
    if draft_count > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot close purchase with draft items",
        )
    purchase.closed = True
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    session.refresh(purchase)
    return purchase


@router.post("/{id}/items", response_model=PurchaseItemResponse)
def create_purchase_item(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    item_in: PurchaseItemCreate,
) -> Any:
    purchase = _get_user_purchase(
        session, current_user, id, allow_closed=False
    )
    item = PurchaseItem.model_validate(item_in, update={"purchase_id": purchase.id})
    session.add(item)
    session.commit()
    session.refresh(item)
    _recalculate_purchase_totals(session, purchase)
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    session.refresh(item)
    return item


@items_router.put("/{item_id}", response_model=PurchaseItemResponse)
def update_purchase_item(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    item_id: uuid.UUID,
    item_in: PurchaseItemUpdate,
) -> Any:
    item = _get_purchase_item(session, current_user, item_id)
    purchase = _get_user_purchase(
        session, current_user, item.purchase_id, allow_closed=False
    )
    update_dict = item_in.model_dump(exclude_unset=True)
    item.sqlmodel_update(update_dict)
    _touch_updated_at(item)
    session.add(item)
    session.commit()
    session.refresh(item)
    _recalculate_purchase_totals(session, purchase)
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    session.refresh(item)
    return item


@items_router.delete("/{item_id}")
def delete_purchase_item(
    session: SessionDep, current_user: CurrentUser, item_id: uuid.UUID
) -> Message:
    item = _get_purchase_item(session, current_user, item_id)
    purchase = _get_user_purchase(
        session, current_user, item.purchase_id, allow_closed=False
    )
    session.delete(item)
    session.commit()
    _recalculate_purchase_totals(session, purchase)
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    return Message(message="Purchase item deleted successfully")


@items_router.post("/{item_id}/complete-draft", response_model=PurchaseItemResponse)
def complete_draft_item(
    session: SessionDep, current_user: CurrentUser, item_id: uuid.UUID
) -> Any:
    item = _get_purchase_item(session, current_user, item_id)
    if not item.is_draft:
        raise HTTPException(status_code=400, detail="Item is not a draft")
    purchase = _get_user_purchase(
        session, current_user, item.purchase_id, allow_closed=False
    )
    item.is_draft = False
    _touch_updated_at(item)
    session.add(item)
    session.commit()
    session.refresh(item)
    _recalculate_purchase_totals(session, purchase)
    _touch_updated_at(purchase)
    session.add(purchase)
    session.commit()
    session.refresh(item)
    return item
