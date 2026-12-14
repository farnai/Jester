import json
import uuid
from fastapi import APIRouter, Depends, status
import psycopg

from backend.app.auth.dependencies import get_current_user, require_adult_user
from backend.app.auth.models import AuthenticatedUser
from backend.app.core.database import get_db
from backend.app.core.errors import ForbiddenException, JesterAPIException, PrivacySafeNotFoundException
from backend.app.connections.models import ConnectionCreate, ConnectionResponse, ConnectionTransition
from backend.app.core.canonical import canonical_pair, canonical_pair_seed

router = APIRouter(prefix="/connections", tags=["connections"])


def get_canonical_pair(u1: uuid.UUID, u2: uuid.UUID) -> tuple[uuid.UUID, uuid.UUID]:
    """
    Application-layer wrapper around core canonical_pair that preserves existing
    JesterAPIException behavior for HTTP endpoints.
    """
    try:
        return canonical_pair(u1, u2)
    except ValueError as e:
        raise JesterAPIException(status_code=400, message="Cannot connect with yourself", error_code="invalid_pair") from e


get_canonical_pair_seed = canonical_pair_seed


@router.get("", response_model=list[ConnectionResponse])
async def list_my_connections(
    current_user: AuthenticatedUser = Depends(require_adult_user),
    db: psycopg.Connection = Depends(get_db),
) -> list[ConnectionResponse]:
    with db.cursor() as cur:
        # Blocker sees blocked connection; blocked user does not.
        # Non-blocked discoverable counterparts include safe summary metadata.
        cur.execute("""
            SELECT
                c.*,
                p.display_name AS other_display_name,
                p.avatar_url AS other_avatar_url,
                CASE WHEN c.status <> 'blocked' AND coalesce(p.is_discoverable, false) THEN p.city ELSE NULL END AS other_city,
                CASE WHEN c.status <> 'blocked' AND coalesce(p.is_discoverable, false) THEN p.occupation ELSE NULL END AS other_occupation,
                CASE WHEN c.status <> 'blocked' AND coalesce(p.is_discoverable, false) THEN a.sun_sign ELSE NULL END AS other_sun_sign,
                CASE
                    WHEN c.status <> 'blocked' AND coalesce(p.is_discoverable, false) THEN (
                        SELECT count(*)::int
                        FROM public.user_interests theirs
                        JOIN public.user_interests mine
                            ON mine.interest_id = theirs.interest_id AND mine.user_id = %s
                        JOIN public.interests i ON i.id = theirs.interest_id AND i.status = 'active'
                        WHERE theirs.user_id = p.id
                    )
                    ELSE 0
                END AS common_interests_count
            FROM public.connections c
            LEFT JOIN public.profiles p
                ON p.id = CASE WHEN c.user_a_id = %s THEN c.user_b_id ELSE c.user_a_id END
                AND p.is_discoverable
                AND c.status <> 'blocked'
            LEFT JOIN public.astro_safe_profile a
                ON a.user_id = p.id
            WHERE (c.status <> 'blocked' AND (c.user_a_id = %s OR c.user_b_id = %s))
               OR (c.status = 'blocked' AND c.blocked_by = %s)
            ORDER BY c.updated_at DESC;
        """, (current_user.id, current_user.id, current_user.id, current_user.id, current_user.id))
        rows = cur.fetchall()
        return [ConnectionResponse(**r) for r in rows]


@router.post("", response_model=ConnectionResponse, status_code=status.HTTP_201_CREATED)
async def create_connection_request(
    payload: ConnectionCreate,
    current_user: AuthenticatedUser = Depends(require_adult_user),
    db: psycopg.Connection = Depends(get_db),
) -> ConnectionResponse:
    user_a, user_b = get_canonical_pair(current_user.id, payload.target_user_id)

    with db.transaction():
        with db.cursor() as cur:
            cur.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (f"connection:{user_a}:{user_b}",))
            # Check if already blocked
            cur.execute("SELECT public.is_user_blocked(%s, %s) as is_blocked;", (user_a, user_b))
            res = cur.fetchone()
            if res and res["is_blocked"]:
                raise PrivacySafeNotFoundException("Connection not found")

            # Check existing connection
            cur.execute("SELECT * FROM public.connections WHERE user_a_id = %s AND user_b_id = %s FOR UPDATE;", (user_a, user_b))
            existing = cur.fetchone()
            if existing:
                if existing["status"] == "blocked":
                    raise PrivacySafeNotFoundException("Connection not found")
                if existing["status"] in ["pending", "accepted"]:
                    return ConnectionResponse(**existing)
                # Reactivate if previously removed/declined
                cur.execute("""
                    UPDATE public.connections 
                    SET status = 'pending', initiated_by = %s, blocked_by = NULL
                    WHERE id = %s RETURNING *;
                """, (current_user.id, existing["id"]))
                conn_row = cur.fetchone()
            else:
                cur.execute("""
                    INSERT INTO public.connections (user_a_id, user_b_id, status, initiated_by)
                    VALUES (%s, %s, 'pending', %s)
                    RETURNING *;
                """, (user_a, user_b, current_user.id))
                conn_row = cur.fetchone()

            # EVENT 1: Connection request created -> Notification for payload.target_user_id
            cur.execute("SELECT display_name FROM public.profiles WHERE id = %s;", (current_user.id,))
            prof = cur.fetchone()
            actor_name = prof["display_name"] if prof and prof.get("display_name") else None

            notif_payload = {
                "connection_id": str(conn_row["id"]),
                "actor_id": str(current_user.id),
                "other_user_id": str(current_user.id),
                "actor_name": actor_name or "Someone",
                "message": f"{actor_name or 'Someone'} გამოგიგზავნათ კავშირის მოთხოვნა",
            }

            # Check if unread notification already exists to guarantee idempotency
            cur.execute("""
                SELECT id FROM public.notifications
                WHERE user_id = %s AND type = 'connection_request'
                  AND (payload->>'connection_id') = %s
                  AND read_at IS NULL;
            """, (payload.target_user_id, str(conn_row["id"])))
            existing_notif = cur.fetchone()

            if not existing_notif:
                cur.execute("""
                    INSERT INTO public.notifications (user_id, type, payload)
                    VALUES (%s, 'connection_request', %s);
                """, (payload.target_user_id, json.dumps(notif_payload)))

            return ConnectionResponse(**conn_row)


@router.post("/{connection_id}/transition", response_model=ConnectionResponse)
async def transition_connection(
    connection_id: uuid.UUID,
    payload: ConnectionTransition,
    current_user: AuthenticatedUser = Depends(require_adult_user),
    db: psycopg.Connection = Depends(get_db),
) -> ConnectionResponse:
    with db.transaction():
        with db.cursor() as cur:
            cur.execute("SELECT * FROM public.connections WHERE id = %s FOR UPDATE;", (connection_id,))
            conn = cur.fetchone()
            if not conn:
                raise PrivacySafeNotFoundException("Connection not found")

            # Must be participant
            if current_user.id not in [conn["user_a_id"], conn["user_b_id"]]:
                raise PrivacySafeNotFoundException("Connection not found")

            curr_status = conn["status"]
            action = payload.action

            # A blocked participant cannot replace blocked_by via block, or clear
            # the block via remove. Only the original blocker may unblock.
            if curr_status == "blocked":
                if conn["blocked_by"] != current_user.id:
                    raise PrivacySafeNotFoundException("Connection not found")
                if action == "block":
                    return ConnectionResponse(**conn)
                if action != "unblock":
                    raise JesterAPIException(400, "invalid_transition", "Unblock explicitly before another transition")

            if action == "accept":
                if curr_status != "pending" or conn["initiated_by"] == current_user.id:
                    raise JesterAPIException(status_code=400, message="Cannot accept this connection", error_code="invalid_transition")
                new_status, blocked_by = "accepted", None

            elif action == "decline":
                if curr_status != "pending" or conn["initiated_by"] == current_user.id:
                    raise JesterAPIException(status_code=400, message="Cannot decline this connection", error_code="invalid_transition")
                new_status, blocked_by = "declined", None

            elif action == "block":
                new_status, blocked_by = "blocked", current_user.id

            elif action == "unblock":
                if curr_status != "blocked" or conn["blocked_by"] != current_user.id:
                    raise ForbiddenException("Only the blocker can unblock")
                # Rule #5: unblock transitions to removed, does not auto-restore accepted
                new_status, blocked_by = "removed", None

            elif action == "remove":
                new_status, blocked_by = "removed", None
            else:
                raise JesterAPIException(status_code=400, message="Unknown action", error_code="invalid_action")

            cur.execute("""
                UPDATE public.connections 
                SET status = %s, blocked_by = %s
                WHERE id = %s RETURNING *;
            """, (new_status, blocked_by, connection_id))
            conn_row = cur.fetchone()

            # EVENT 2: Connection accepted -> Notification for initiator (conn["initiated_by"])
            if action == "accept":
                cur.execute("SELECT display_name FROM public.profiles WHERE id = %s;", (current_user.id,))
                prof = cur.fetchone()
                actor_name = prof["display_name"] if prof and prof.get("display_name") else None

                notif_payload = {
                    "connection_id": str(connection_id),
                    "actor_id": str(current_user.id),
                    "other_user_id": str(current_user.id),
                    "actor_name": actor_name or "Someone",
                    "message": f"{actor_name or 'Someone'} დათანხმდა თქვენს კავშირის მოთხოვნას",
                }

                # Check if unread notification already exists to guarantee idempotency
                cur.execute("""
                    SELECT id FROM public.notifications
                    WHERE user_id = %s AND type = 'connection_accepted'
                      AND (payload->>'connection_id') = %s
                      AND read_at IS NULL;
                """, (conn["initiated_by"], str(connection_id)))
                existing_notif = cur.fetchone()

                if not existing_notif:
                    cur.execute("""
                        INSERT INTO public.notifications (user_id, type, payload)
                        VALUES (%s, 'connection_accepted', %s);
                    """, (conn["initiated_by"], json.dumps(notif_payload)))

            return ConnectionResponse(**conn_row)

