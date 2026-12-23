"""认证链路测试：注册 / 登录 / me / 异常分支。"""
import pytest

PASSWORD = "Passw0rd123"


@pytest.fixture()
async def registered_user(client):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "alice", "email": "alice@example.com", "password": PASSWORD},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def test_register_success(client):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "bob", "email": "bob@example.com", "password": PASSWORD},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["token"]
    assert data["user"]["username"] == "bob"
    assert data["user"]["email"] == "bob@example.com"
    # 永不返回密码哈希
    assert "password_hash" not in data["user"]


async def test_register_duplicate_username(client, registered_user):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "alice", "email": "other@example.com", "password": PASSWORD},
    )
    assert resp.status_code == 409


async def test_register_duplicate_email(client, registered_user):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "other", "email": "alice@example.com", "password": PASSWORD},
    )
    assert resp.status_code == 409


async def test_register_weak_password(client):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "weak", "email": "weak@example.com", "password": "short"},
    )
    assert resp.status_code == 422


async def test_register_invalid_email(client):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "bem", "email": "not-an-email", "password": PASSWORD},
    )
    assert resp.status_code == 422


async def test_login_success(client, registered_user):
    resp = await client.post(
        "/api/auth/login",
        json={"username": "alice", "password": PASSWORD},
    )
    assert resp.status_code == 200
    assert resp.json()["user"]["id"] == registered_user["user"]["id"]


async def test_login_wrong_password(client, registered_user):
    resp = await client.post(
        "/api/auth/login",
        json={"username": "alice", "password": "WrongPass123"},
    )
    assert resp.status_code == 401


async def test_login_nonexistent_user(client):
    resp = await client.post(
        "/api/auth/login",
        json={"username": "ghost", "password": PASSWORD},
    )
    assert resp.status_code == 401


async def test_me_with_token(client, registered_user):
    token = registered_user["token"]
    resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.json()["username"] == "alice"


async def test_me_without_token(client):
    resp = await client.get("/api/auth/me")
    assert resp.status_code == 401


async def test_me_with_invalid_token(client):
    resp = await client.get("/api/auth/me", headers={"Authorization": "Bearer bogus"})
    assert resp.status_code == 401


async def test_full_flow(client):
    # 注册 → 登录 → me 完整闭环
    r1 = await client.post(
        "/api/auth/register",
        json={"username": "carol", "email": "carol@example.com", "password": PASSWORD},
    )
    assert r1.status_code == 201
    r2 = await client.post(
        "/api/auth/login",
        json={"username": "carol", "password": PASSWORD},
    )
    assert r2.status_code == 200
    r3 = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {r2.json()['token']}"}
    )
    assert r3.status_code == 200
    assert r3.json()["email"] == "carol@example.com"
