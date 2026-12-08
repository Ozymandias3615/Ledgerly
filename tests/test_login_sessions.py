from datetime import timedelta

import asyncio

import jwt
import pytest

import server as app_module
from .conftest import auth_headers, register_and_login

pytestmark = pytest.mark.asyncio

ADMIN_EMAIL = sorted(app_module.ADMIN_EMAILS)[0]


async def login(client, email, origin=None):
    headers = {"Origin": origin} if origin else {}
    r = await client.post("/api/auth/login", json={"email": email, "password": "password123"}, headers=headers)
    client.cookies.clear()
    assert r.status_code == 200, r.text
    return r.json()["token"]


async def setup_user(client, email="user@example.com"):
    token, data = await register_and_login(client, email=email)
    client.cookies.clear()
    return token, data["user_id"]


async def setup_admin(client):
    token, _ = await register_and_login(client, email=ADMIN_EMAIL, name="Admin")
    client.cookies.clear()
    return auth_headers(token)


def old_style_token(user_id, email, age=timedelta(days=3)):
    """Exactly what create_access_token issued before sessions were tracked."""
    return jwt.encode(
        {"sub": user_id, "email": email, "exp": app_module.now_utc() - age + timedelta(days=30), "type": "access"},
        app_module.JWT_SECRET, algorithm=app_module.JWT_ALGORITHM,
    )


async def status(client, token):
    return (await client.get("/api/auth/me", headers=auth_headers(token))).status_code


async def make_untracked(user_id):
    """Puts an account back to how it looked before this feature existed."""
    await app_module.db.login_sessions.delete_many({})
    await app_module.db.users.update_one(
        {"user_id": user_id}, {"$unset": {"last_login_at": "", "last_active_at": ""}})


async def test_logins_are_recorded_with_app_and_shown_to_admin(client):
    admin = await setup_admin(client)
    _, user_id = await setup_user(client)
    await login(client, "user@example.com", origin="http://localhost:5174")

    d = (await client.get(f"/api/admin/users/{user_id}", headers=admin)).json()
    assert d["active_sessions"] == 3  # register + two logins
    assert d["recent_logins"][0]["app"] == "Pulse"
    assert d["recent_logins"][0]["method"] == "password"
    assert d["user"]["last_login_at"] and d["last_active"]

    listed = {u["user_id"]: u for u in (await client.get("/api/admin/users", headers=admin)).json()["users"]}
    assert listed[user_id]["last_login_at"] == d["user"]["last_login_at"]
    health = (await client.get("/api/admin/health", headers=admin)).json()
    assert health["active_sessions"] == 5
    assert health["active_users_7d"] == 2


async def test_failed_login_is_not_recorded(client):
    _, user_id = await setup_user(client)
    before = await app_module.db.login_sessions.count_documents({})
    r = await client.post("/api/auth/login", json={"email": "user@example.com", "password": "wrong-password"})
    assert r.status_code == 401
    assert await app_module.db.login_sessions.count_documents({}) == before


async def test_existing_sign_ins_and_data_survive_the_upgrade(client):
    token, user_id = await setup_user(client)
    r = await client.post("/api/notes", json={"body": "Keep me", "page": "/reports"}, headers=auth_headers(token))
    assert r.status_code == 200
    await make_untracked(user_id)
    collections = [c for c in await app_module.db.list_collection_names() if c != "login_sessions"]
    before = {c: await app_module.db[c].find({}).to_list(None) for c in collections}

    await app_module.app.router.startup()  # the deploy
    old = old_style_token(user_id, "user@example.com")
    assert await status(client, old) == 200
    assert await status(client, old) == 200

    after = {c: await app_module.db[c].find({}).to_list(None) for c in collections}
    for u in after["users"]:
        # The only permitted difference: two added timestamps.
        u.pop("last_login_at")
        u.pop("last_active_at")
    assert after == before
    assert await app_module.db.login_sessions.count_documents({"user_id": user_id}) == 1


async def test_parallel_first_requests_with_an_old_token_all_succeed(client):
    _, user_id = await setup_user(client)
    await make_untracked(user_id)
    old = old_style_token(user_id, "user@example.com")
    assert await asyncio.gather(*(status(client, old) for _ in range(8))) == [200] * 8
    assert await app_module.db.login_sessions.count_documents({}) == 1


async def test_revoke_signs_out_only_that_user_including_unseen_old_tokens(client):
    admin = await setup_admin(client)
    token, user_id = await setup_user(client)
    other, other_id = await setup_user(client, email="other@example.com")
    seen, unseen = (old_style_token(user_id, "user@example.com", timedelta(days=n)) for n in (1, 2))
    other_old = old_style_token(other_id, "other@example.com")
    assert await status(client, seen) == 200

    assert (await client.post(f"/api/admin/users/{user_id}/revoke-sessions", headers=admin)).json() == {"revoked": 3}

    for t in (token, seen, unseen):
        assert await status(client, t) == 401
    for t in (other, other_old):
        assert await status(client, t) == 200
    assert (await client.get("/api/admin/users", headers=admin)).status_code == 200
    # They can sign straight back in.
    assert await status(client, await login(client, "user@example.com")) == 200


async def test_password_reset_signs_out_existing_sessions(client):
    admin = await setup_admin(client)
    token, user_id = await setup_user(client)
    r = await client.post(f"/api/admin/users/{user_id}/reset-password", headers=admin)
    assert await status(client, token) == 401
    r = await client.post("/api/auth/login", json={"email": "user@example.com", "password": r.json()["temporary_password"]})
    assert r.status_code == 200


async def test_logout_ends_only_this_device(client):
    phone, user_id = await setup_user(client)
    laptop = await login(client, "user@example.com")
    old = old_style_token(user_id, "user@example.com")
    for t in (phone, old):
        assert (await client.post("/api/auth/logout", headers=auth_headers(t))).status_code == 200
        assert await status(client, t) == 401
    assert await status(client, laptop) == 200
    assert (await client.post("/api/auth/logout", headers=auth_headers("garbage"))).status_code == 200


async def test_desktop_cookie_login_and_logout(client):
    await setup_user(client)
    r = await client.post("/api/auth/login", json={"email": "user@example.com", "password": "password123"})
    cookie = {"Cookie": f"access_token={r.json()['token']}"}
    client.cookies.clear()
    assert (await client.get("/api/auth/me", headers=cookie)).status_code == 200
    await client.post("/api/auth/logout", headers=cookie)
    assert (await client.get("/api/auth/me", headers=cookie)).status_code == 401


async def test_activity_ignores_background_polling(client):
    token, user_id = await setup_user(client)
    stale = (app_module.now_utc() - timedelta(days=2)).isoformat()
    await app_module.db.users.update_one({"user_id": user_id}, {"$set": {"last_active_at": stale}})

    async def last_active():
        return (await app_module.db.users.find_one({"user_id": user_id}))["last_active_at"]

    assert (await client.get("/api/notifications", headers=auth_headers(token))).status_code == 200
    assert (await client.get("/api/support/threads", headers=auth_headers(token))).status_code == 200
    assert await last_active() == stale
    me = (await client.get("/api/auth/me", headers=auth_headers(token))).json()
    assert await last_active() > stale
    assert not {"last_login_at", "last_active_at", "sessions_revoked_at"} & me.keys()


async def test_google_sign_in_is_recorded(client, monkeypatch):
    monkeypatch.setattr(app_module, "FIREBASE_PROJECT_ID", "test")
    monkeypatch.setattr(app_module.google_id_token, "verify_firebase_token",
                        lambda *a, **k: {"email": "g@example.com", "name": "G"})
    r = (await client.post("/api/auth/firebase-session", json={"id_token": "x"})).json()
    assert r["pending"] and await app_module.db.login_sessions.count_documents({}) == 0
    r = await client.post("/api/auth/firebase-session/complete", json={"pending_token": r["pending_token"], "create_business": False})
    assert r.status_code == 200, r.text
    r = await client.post("/api/auth/firebase-session", json={"id_token": "x"})
    assert r.status_code == 200, r.text
    client.cookies.clear()
    assert await status(client, r.json()["token"]) == 200
    assert await app_module.db.login_sessions.count_documents({"method": "google"}) == 2


async def test_deleting_an_account_deletes_its_login_records(client):
    token, user_id = await setup_user(client)
    r = await client.request("DELETE", "/api/account", json={"password": "password123"}, headers=auth_headers(token))
    assert r.status_code == 200, r.text
    assert await app_module.db.login_sessions.count_documents({"user_id": user_id}) == 0
