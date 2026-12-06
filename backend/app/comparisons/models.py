import uuid
from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


from backend.app.interpretation.models import DeepAnalysisPayload, ResolvedInterpretation


class CompareRequest(BaseModel):
    target_user_id: uuid.UUID
    scoring_version: Literal["v1", "v2"] = "v1"


class CompatibilitySignal(BaseModel):
    type: str
    category: str | None = None
    strength: str
    source_aspects: list[str] = Field(default_factory=list)
    label: str | None = None
    description: str | None = None


class StructuredCompatibilityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID | None = None
    target_user_id: uuid.UUID
    score: float
    dimensions: dict[str, float] = Field(default_factory=dict)
    friction_index: float | None = None
    balance_label: str | None = None
    context_lenses: list[dict[str, Any]] = Field(default_factory=list)
    signals: list[dict[str, Any]] = Field(default_factory=list)
    interpretation: ResolvedInterpretation | None = None
    connection_invitation: ResolvedInterpretation | None = None
    best_topics: list[str] = Field(default_factory=list)
    conversation_starters: list[str] = Field(default_factory=list)
    conversation_starter_details: list[dict[str, Any]] = Field(default_factory=list)
    data_quality: dict[str, Any] = Field(default_factory=dict)
    deep_analysis: DeepAnalysisPayload | None = None
    engine_version: str = "synastry-v1.0.0"
    calculated_at: datetime

