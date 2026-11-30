from fastapi import APIRouter, Depends, Response, status
import psycopg

from backend.app.auth.dependencies import get_current_user, require_adult_user
from backend.app.auth.models import AuthenticatedUser
from backend.app.core.canonical import canonical_pair
from backend.app.core.database import get_db
from backend.app.core.errors import JesterAPIException, PrivacySafeNotFoundException
from backend.app.support.models import (
    AccountDeletionRequestCreate,
    AccountDeletionRequestResponse,
    AccountDeletionStatusResponse,
    UserReportCreate,
    UserReportResponse,
)

router = APIRouter(prefix="/support", tags=["support"])


@router.post("/reports", response_model=UserReportResponse, status_code=status.HTTP_201_CREATED)
async def create_user_report(
    payload: UserReportCreate,
    current_user: AuthenticatedUser = Depends(require_adult_user),
    db: psycopg.Connection = Depends(get_db),
) -> UserReportResponse:
    """
    Submits a moderation report. Requires verified 18+ social access.
    Optionally creates or transitions a canonical blocked connection against reported_user_id.
    """
    if payload.reported_user_id and payload.reported_user_id == current_user.id:
        raise JesterAPIException(
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="self_report_not_allowed",
            message="საკუთარი ანგარიშის დარეპორტება შეუძლებელია.",
        )

    clean_details = payload.details.strip() if payload.details else None
    clean_target_id = payload.target_id.strip() if payload.target_id else None
    blocked_target = False

    with db.transaction():
        with db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.user_reports (
                    reporter_id, reported_user_id, target_type, target_id, reason_category, details
                )
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING *;
                """,
                (
                    current_user.id,
                    payload.reported_user_id,
                    payload.target_type,
                    clean_target_id,
                    payload.reason_category,
                    clean_details,
                ),
            )
            report_row = cur.fetchone()

            if payload.also_block and payload.reported_user_id:
                user_a, user_b = canonical_pair(current_user.id, payload.reported_user_id)
                cur.execute(
                    "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0));",
                    (f"connection:{user_a}:{user_b}",),
                )
                cur.execute(
                    "SELECT id FROM public.connections WHERE user_a_id = %s AND user_b_id = %s FOR UPDATE;",
                    (user_a, user_b),
                )
                existing = cur.fetchone()
                if existing:
                    cur.execute(
                        """
                        UPDATE public.connections
                        SET status = 'blocked', blocked_by = %s, updated_at = now()
                        WHERE id = %s;
                        """,
                        (current_user.id, existing["id"]),
                    )
                else:
                    cur.execute(
                        """
                        INSERT INTO public.connections (user_a_id, user_b_id, status, initiated_by, blocked_by)
                        VALUES (%s, %s, 'blocked', %s, %s);
                        """,
                        (user_a, user_b, current_user.id, current_user.id),
                    )
                blocked_target = True

    return UserReportResponse(**report_row, blocked_target=blocked_target)


@router.get("/reports/me", response_model=list[UserReportResponse])
async def list_my_reports(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: psycopg.Connection = Depends(get_db),
) -> list[UserReportResponse]:
    """Lists moderation reports submitted strictly by the authenticated user."""
    with db.cursor() as cur:
        cur.execute(
            """
            SELECT *
            FROM public.user_reports
            WHERE reporter_id = %s
            ORDER BY created_at DESC
            LIMIT 50;
            """,
            (current_user.id,),
        )
        rows = cur.fetchall()
    return [UserReportResponse(**row) for row in rows]


@router.post(
    "/account-deletion-request",
    response_model=AccountDeletionRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
async def request_account_deletion(
    payload: AccountDeletionRequestCreate,
    response: Response,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: psycopg.Connection = Depends(get_db),
) -> AccountDeletionRequestResponse:
    """
    Records a non-destructive account deletion request for Founder/support review.
    Never executes DELETE on auth.users or public.profiles.
    Idempotently returns an existing pending request with HTTP 200.
    """
    clean_reason = payload.reason.strip() if payload.reason else None

    with db.transaction():
        with db.cursor() as cur:
            cur.execute(
                """
                SELECT *
                FROM public.account_deletion_requests
                WHERE user_id = %s AND status = 'pending'
                FOR UPDATE;
                """,
                (current_user.id,),
            )
            existing = cur.fetchone()
            if existing:
                if payload.hide_profile:
                    cur.execute(
                        "UPDATE public.profiles SET is_discoverable = false, updated_at = now() WHERE id = %s;",
                        (current_user.id,),
                    )
                response.status_code = status.HTTP_200_OK
                return AccountDeletionRequestResponse(**existing)

            cur.execute(
                """
                INSERT INTO public.account_deletion_requests (user_id, reason, status)
                VALUES (%s, %s, 'pending')
                RETURNING *;
                """,
                (current_user.id, clean_reason),
            )
            created = cur.fetchone()

            if payload.hide_profile:
                cur.execute(
                    "UPDATE public.profiles SET is_discoverable = false, updated_at = now() WHERE id = %s;",
                    (current_user.id,),
                )

    return AccountDeletionRequestResponse(**created)


@router.get("/account-deletion-request", response_model=AccountDeletionStatusResponse)
async def get_account_deletion_status(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: psycopg.Connection = Depends(get_db),
) -> AccountDeletionStatusResponse:
    """Returns the latest account deletion request for the authenticated user."""
    with db.cursor() as cur:
        cur.execute(
            """
            SELECT *
            FROM public.account_deletion_requests
            WHERE user_id = %s
            ORDER BY updated_at DESC, requested_at DESC
            LIMIT 1;
            """,
            (current_user.id,),
        )
        row = cur.fetchone()

    if not row:
        return AccountDeletionStatusResponse(has_pending_request=False, request=None)

    req = AccountDeletionRequestResponse(**row)
    return AccountDeletionStatusResponse(
        has_pending_request=(req.status == "pending"),
        request=req,
    )


@router.post("/account-deletion-request/cancel", response_model=AccountDeletionRequestResponse)
async def cancel_account_deletion_request(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: psycopg.Connection = Depends(get_db),
) -> AccountDeletionRequestResponse:
    """Cancels an active pending account deletion request owned by the authenticated user."""
    with db.transaction():
        with db.cursor() as cur:
            cur.execute(
                """
                UPDATE public.account_deletion_requests
                SET status = 'cancelled', cancelled_at = now(), updated_at = now()
                WHERE user_id = %s AND status = 'pending'
                RETURNING *;
                """,
                (current_user.id,),
            )
            row = cur.fetchone()

    if not row:
        raise PrivacySafeNotFoundException("აქტიური ანგარიშის წაშლის მოთხოვნა ვერ მოიძებნა.")

    return AccountDeletionRequestResponse(**row)
