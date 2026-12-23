"""会话 CRUD / 越权 / 消息列表测试。"""
import pytest

PASSWORD = "Passw0rd123"


async def _register(client, username: str, email: str):
    resp = await client.post(
        "/api/auth/register",
        json={"username": username, "email": email, "password": PASSWORD},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def test_conversation_crud(client, auth_headers):
    # create
    r = await client.post(
        "/api/conversations",
        headers=auth_headers,
        json={"title": "测试会话", "model": "deepseek-chat"},
    )
    assert r.status_code == 201
    conv = r.json()
    assert conv["title"] == "测试会话"
    cid = conv["id"]

    # list
    r = await client.get("/api/conversations", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["total"] == 1

    # get
    r = await client.get(f"/api/conversations/{cid}", headers=auth_headers)
    assert r.status_code == 200

    # patch
    r = await client.patch(
        f"/api/conversations/{cid}",
        headers=auth_headers,
        json={"title": "改名", "is_pinned": True, "temperature": 0.7},
    )
    assert r.status_code == 200
    assert r.json()["title"] == "改名"
    assert r.json()["is_pinned"] is True

    # search
    r = await client.get("/api/conversations?keyword=改", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["total"] == 1

    # soft delete
    r = await client.delete(f"/api/conversations/{cid}", headers=auth_headers)
    assert r.status_code == 204
    r = await client.get("/api/conversations", headers=auth_headers)
    assert r.json()["total"] == 0
    r = await client.get(f"/api/conversations/{cid}", headers=auth_headers)
    assert r.status_code == 404


async def test_cross_user_access_404(client):
    u1 = await _register(client, "user1", "u1@example.com")
    u2 = await _register(client, "user2", "u2@example.com")
    h1 = {"Authorization": f"Bearer {u1['token']}"}
    h2 = {"Authorization": f"Bearer {u2['token']}"}

    r = await client.post("/api/conversations", headers=h1, json={})
    cid = r.json()["id"]

    r = await client.get(f"/api/conversations/{cid}", headers=h2)
    assert r.status_code == 404
    r = await client.patch(
        f"/api/conversations/{cid}", headers=h2, json={"title": "hack"}
    )
    assert r.status_code == 404
    r = await client.delete(f"/api/conversations/{cid}", headers=h2)
    assert r.status_code == 404


async def test_models_list(client, auth_headers):
    r = await client.get("/api/models", headers=auth_headers)
    assert r.status_code == 200
    ids = {m["id"] for m in r.json()}
    assert "deepseek-chat" in ids
    assert "deepseek-reasoner" in ids


async def test_messages_empty(client, auth_headers):
    r = await client.post("/api/conversations", headers=auth_headers, json={})
    cid = r.json()["id"]
    r = await client.get(f"/api/conversations/{cid}/messages", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["items"] == []
    assert r.json()["has_more"] is False
