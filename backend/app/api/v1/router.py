from fastapi import APIRouter

from app.api.v1 import (
    ai,
    audit,
    auth,
    categories,
    dashboard,
    documents,
    notifications,
    petitions,
    reports,
    settings,
    users,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(categories.router)
api_router.include_router(petitions.router)
api_router.include_router(documents.router)
api_router.include_router(ai.router)
api_router.include_router(dashboard.router)
api_router.include_router(notifications.router)
api_router.include_router(reports.router)
api_router.include_router(audit.router)
api_router.include_router(settings.router)
