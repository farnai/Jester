from typing import Any
import uuid
from pydantic import BaseModel, Field


class DailyEnergyContextInput(BaseModel):
    date: str | None = Field(default=None, max_length=32)
    label: str | None = Field(default=None, max_length=120)
    observation: str | None = Field(default=None, max_length=500)


class AiSurfaceContextInput(BaseModel):
    surface: str = Field(default="ai", max_length=32)
    title: str | None = Field(default=None, max_length=140)
    summary: str | None = Field(default=None, max_length=500)
    target_user_id: uuid.UUID | None = None
    target_name: str | None = Field(default=None, max_length=80)
    shared_interests: list[str] = Field(default_factory=list, max_length=8)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    conversation_id: str | None = Field(default=None, max_length=128)
    idempotency_key: str | None = Field(default=None, max_length=128)
    daily_context: DailyEnergyContextInput | None = None
    surface_context: AiSurfaceContextInput | None = None


class AiUnlockPackRequest(BaseModel):
    idempotency_key: str = Field(..., min_length=4, max_length=128)


class AiUsageInfo(BaseModel):
    remaining_free_questions: int
    is_paid_user: bool = False
    gift_available: bool = False
    gift_claimed: bool = False
    gift_questions_amount: int = 5
    paid_credits: int = 0
    promo_gift_enabled: bool = True
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    latency_ms: float | None = None


class AiChatResponse(BaseModel):
    conversation_id: str
    response: str
    model: str
    provider: str = "jester-ai"
    usage: AiUsageInfo | None = None


class AiQuotaResponse(BaseModel):
    user_id: str
    remaining_free_questions: int
    is_paid_user: bool
    allowed: bool
    gift_available: bool = False
    gift_claimed: bool = False
    gift_questions_amount: int = 5
    paid_credits: int = 0
    promo_gift_enabled: bool = True
    wallet_balance: int = 0
    pack_stars_cost: int = 5
    pack_questions_amount: int = 5


class AiMessageItem(BaseModel):
    role: str
    content: str


class AiConversationHistoryResponse(BaseModel):
    conversation_id: str
    messages: list[AiMessageItem] = Field(default_factory=list)
    extra: dict[str, Any] = Field(default_factory=dict)
