"""测试夹具：独立测试库；会话级建表，每测清空数据。"""
import os

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.models import conversation, message, user  # noqa: F401

TEST_DB_URL = os.getenv(
    "TEST_DATABASE_URL",
    "mysql+aiomysql://root:root@127.0.0.1:3306/db_dyz_test?charset=utf8mb4",
)


@pytest.fixture(scope="session")
async def engine():
    from app.core.database import Base

    eng = create_async_engine(TEST_DB_URL, poolclass=NullPool)
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()


@pytest.fixture()
async def client(engine):
    from app.core.database import Base, get_db
    from app.main import app

    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    # 按依赖逆序清空，避免 FK 冲突
    async with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            await conn.execute(text(f"DELETE FROM `{table.name}`"))

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c

    app.dependency_overrides.clear()


@pytest.fixture()
async def auth_headers(client):
    resp = await client.post(
        "/api/auth/register",
        json={
            "username": "alice",
            "email": "alice@example.com",
            "password": "Passw0rd123",
        },
    )
    assert resp.status_code == 201, resp.text
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}"}
