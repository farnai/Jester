import uuid

from backend.app.core.database import db_manager
from tests.backend.test_social_profiles import client


def test_owned_interest_lens_applies_before_pagination_and_respects_visibility():
    run = uuid.uuid4().hex
    viewer, peer, other, hidden = [uuid.uuid4() for _ in range(4)]
    with db_manager.get_connection() as db:
        options = db.execute(
            "select i.id from public.interests i join public.interest_categories c on c.id=i.category_id "
            "where i.status='active' and c.status='active' limit 2"
        ).fetchall()
        assert len(options) == 2
        shared, not_owned = [row["id"] for row in options]
        for n, uid in enumerate((viewer, peer, other, hidden)):
            db.execute(
                "insert into auth.users(id,email,raw_user_meta_data,role,aud) "
                "values(%s,%s,'{}','authenticated','authenticated')",
                (uid, f"facet-{uid}@example.invalid"),
            )
            db.execute(
                "insert into public.profiles(id,display_name,is_discoverable) values(%s,%s,%s) "
                "on conflict(id) do update set display_name=excluded.display_name,is_discoverable=excluded.is_discoverable",
                (uid, f"facet-{run}-{n}", uid != hidden),
            )
            db.execute(
                "insert into public.birth_data(user_id,birth_date,birth_timezone,birth_time_precision) "
                "values(%s,'1995-01-01','UTC','unknown') on conflict(user_id) do nothing", (uid,),
            )
        for uid, item in ((viewer, shared), (peer, shared), (hidden, shared), (other, not_owned)):
            db.execute("insert into public.user_interests(user_id,interest_id) values(%s,%s) on conflict do nothing", (uid, item))
    api = client(viewer)
    route = "/v1/discovery/people"
    filters = {"q": f"facet-{run}", "limit": 1, "interest_id": str(shared)}
    response = api.get(route, params=filters)
    assert response.status_code == 200, response.text
    data = response.json()
    assert [item["id"] for item in data["items"]] == [str(peer)]
    assert str(shared) in data["items"][0]["common_interest_ids"]
    assert data["next_cursor"] is None
    assert api.get(route, params={**filters, "interest_id": str(not_owned)}).json()["items"] == []
