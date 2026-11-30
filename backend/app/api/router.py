from fastapi import APIRouter

from backend.app.api.health import health_root_router, health_v1_router
from backend.app.users.router import router as users_router
from backend.app.profiles.router import router as profiles_router
from backend.app.profiles.photos import router as photos_router
from backend.app.discovery.router import router as discovery_router
from backend.app.astrology.router import router as astrology_router
from backend.app.connections.router import router as connections_router
from backend.app.comparisons.router import router as comparisons_router
from backend.app.conversations.router import router as conversations_router
from backend.app.notifications.router import router as notifications_router
from backend.app.interpretation.router import router as interpretation_router
from backend.app.geo.router import router as geo_router
from backend.app.interests.router import router as interests_router
from backend.app.enrichment.router import router as enrichment_router
from backend.app.wallet.router import router as wallet_router
from backend.app.ai_gateway.router import router as ai_gateway_router
from backend.app.support.router import router as support_router

api_router = APIRouter()

# Root system health endpoint: GET /healthz
api_router.include_router(health_root_router)

# Versioned API routes under /v1 prefix
api_v1_router = APIRouter(prefix="/v1")
api_v1_router.include_router(health_v1_router)  # GET /v1/health
api_v1_router.include_router(users_router)
api_v1_router.include_router(profiles_router)
api_v1_router.include_router(photos_router)
api_v1_router.include_router(discovery_router)
api_v1_router.include_router(astrology_router)
api_v1_router.include_router(connections_router)
api_v1_router.include_router(comparisons_router)
api_v1_router.include_router(conversations_router)
api_v1_router.include_router(notifications_router)
api_v1_router.include_router(interpretation_router)
api_v1_router.include_router(geo_router)
api_v1_router.include_router(interests_router)
api_v1_router.include_router(enrichment_router)
api_v1_router.include_router(wallet_router)
api_v1_router.include_router(ai_gateway_router)
api_v1_router.include_router(support_router)

api_router.include_router(api_v1_router)
