import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

ReportTargetType = Literal["profile", "message", "conversation", "other"]
ReportReasonCategory = Literal[
    "harassment",
    "spam",
    "impersonation",
    "inappropriate_content",
    "underage_concern",
    "other",
]
ReportStatus = Literal["open", "reviewing", "resolved", "dismissed"]
DeletionRequestStatus = Literal["pending", "cancelled", "processed"]


class UserReportCreate(BaseModel):
    reported_user_id: uuid.UUID | None = None
    target_type: ReportTargetType = "profile"
    target_id: str | None = Field(default=None, max_length=128)
    reason_category: ReportReasonCategory
    details: str | None = Field(default=None, max_length=1000)
    also_block: bool = False


class UserReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reporter_id: uuid.UUID
    reported_user_id: uuid.UUID | None = None
    target_type: ReportTargetType
    target_id: str | None = None
    reason_category: ReportReasonCategory
    details: str | None = None
    status: ReportStatus
    blocked_target: bool = False
    created_at: datetime
    updated_at: datetime


class AccountDeletionRequestCreate(BaseModel):
    reason: str | None = Field(default=None, max_length=1000)
    hide_profile: bool = True


class AccountDeletionRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    reason: str | None = None
    status: DeletionRequestStatus
    requested_at: datetime
    cancelled_at: datetime | None = None
    updated_at: datetime


class AccountDeletionStatusResponse(BaseModel):
    has_pending_request: bool
    request: AccountDeletionRequestResponse | None = None
