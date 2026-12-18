# Discovery and social profiles

This describes implemented local behavior, reconciled with source on 2026-12-18. It began as Wave 3. The larger Discovery Preferences & Feed Engine V1 remains a separate specification: ranking, intent partitioning, behavioral telemetry and photo eligibility gates are not implemented here.

## API

`GET /v1/discovery/people` requires bearer authentication; the viewer is its JWT subject.

| Parameter | Contract |
| --- | --- |
| `limit` | Default 12; integer 1–24 |
| `after` | Exclusive UUID cursor from `next_cursor` |
| `q` | Trimmed, case-insensitive literal display-name substring, maximum 80 characters |
| `city_id` | Exact canonical current-city UUID; never birth location |
| `shared_only` | At least one mutually declared active interest in an active category |
| `order` | `id` (default) or `newest` |
| `interest_id` | One exact, mutually declared active interest UUID in an active category; non-owned interests produce no results. |

Response: `{items: DiscoveryPerson[], next_cursor: UUID | null}`. Default ordering is ascending immutable profile UUID, not ranking; `order=newest` sorts by creation time. The cursor contract is defined for `id` ordering. The cursor is the last returned UUID when another page exists. This is not a snapshot: eligibility changes apply to subsequent requests; newly inserted lower UUIDs appear after restarting. Names and biographies are never deduplication keys.

Items contain safe identity, ordered Wave 2 photo metadata, active interests, `common_interest_ids`, `same_city`, canonical `connection_id` and `connection_state` (`none`, `pending_out`, `pending_in`, `accepted`). Safe astrology and an optional corpus presence observation come only from fresh stored ascendant/Sun signals. Missing/stale signals yield no invented sign or hook. When both people have fresh stored placements, the server returns a real Synastry V2 `compatibility_score`, `compatibility_dimensions` and an optional `friendship_tag`; otherwise they are `null`. Only people whose birth date shows 18 or older are eligible.

`GET /v1/interpretations/discovery-people` retains its list response and viewer-impersonation rejection, accepts the same pagination/filter parameters, and delegates to the bounded service. Clients needing `next_cursor` use the new endpoint. 

## Privacy and performance

SQL excludes self, non-discoverable profiles and blocking in both directions before pagination. A nonempty page uses three batched SELECTs: bounded candidate rows, photo metadata and interests. There is no per-person query or chart recalculation. Compatibility is computed in memory from placements already fetched in the first SELECT. Database filtering may scan rows; this is not a constant-time claim. Migration `030_discovery_pagination.sql` adds partial UUID and city/UUID indexes without changing data, columns, grants or RLS. Plan write-lock tolerance before applying ordinary index creation to a large deployment; the checked local database is small.

`astro_private` placements and birth dates are read on the server to compute the score, age and eligibility. They are never serialized. Birth-data version is consulted only to reject stale stored safe signals. Exact coordinates and birth details never enter the DTO; only age in years does.

Wave 2's authenticated photo proxy accepts `?size=card`, using the same private authorization and storage path. Output is WebP bounded to 720×900 with `Cache-Control: private, no-store`. Default full-size behavior is unchanged. Each card request currently reads/decodes the original; persistent thumbnails are not implemented. Legacy public avatars retain their existing boundary.

Unmount/account changes abort downloads and revoke blob URLs. The full Person gallery retains Wave 2 thumbnail behavior.

## UI

Discover offers a grid (default) and a list (`?view=list`). The earlier swipe deck was removed. The browsing format is an [open design question](design/README.md), so this section records the present interface, not a target.

- Moving between people writes no dislike, rejection, match or telemetry.
- The connect action opens a confirmation dialog. Only explicit Send creates the canonical request; Escape/cancel sends nothing.
- URL state preserves filters, view and active person through profile navigation. Cached pages support return; direct return links fetch bounded pages as needed. Discovery refreshes periodically and on mount/focus. Already viewed pixels cannot be retroactively revoked.
- Interest filters, name search and city filtering are available.
- Shared connection controls reflect outgoing pending, incoming accept/decline and accepted conversation/Why. No Likes or Matches model is added.
- Person Profile orders identity, biography, interests, connection, brief allowed preview and collapsed safe astrology. Mobile connection actions remain above navigation. Opening the disclosure fetches astrology without gating identity rendering. Strangers receive no accepted-only Why link.

## Release boundary

Local-only. The API enforces 18+ from the self-reported birth date. Users can submit reports and request account deletion; a moderator workspace and Architecture v1.2's other public launch gates remain outstanding. Wave 2's legacy-public-media and unscheduled cleanup-worker limitations remain. Consent rules follow [FDR-2026-01](FOUNDER_DECISION_RECORDS.md#fdr-2026-01-photo-first-human-discovery--touch-native-swipe-interaction-policy). The current visuals have no Founder approval.
