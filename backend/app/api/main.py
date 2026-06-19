from fastapi import APIRouter

from app.api.routes import items, login, private, purchases, recognize, users, utils
from app.core.config import settings

api_router = APIRouter()
api_router.include_router(login.router)
api_router.include_router(users.router)
api_router.include_router(utils.router)
api_router.include_router(items.router)

warehouse_router = APIRouter(prefix="/api")
warehouse_router.include_router(recognize.router)
warehouse_router.include_router(purchases.router)
warehouse_router.include_router(purchases.items_router)

if settings.ENVIRONMENT == "local":
    api_router.include_router(private.router)
