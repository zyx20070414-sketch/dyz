"""SSE 流式聊天测试（Mock DeepSeek）。"""
import json
from collections.abc import AsyncIterator

import pytest

from app.services.deepseek_client import StreamDelta, UpstreamError


class FakeDeepSeekClient:
    def __init__(self, chunks: list[StreamDelta] | None = None, error: Exception | None = None):
        self.chunks = chunks or [
            StreamDelta(reasoning_content="先想一想"),
            StreamDelta(content="你好"),
            StreamDelta(content="世界"),
            StreamDelta(usage={"prompt_tokens": 10, "completion_tokens": 5}, finished=True),
        ]
        self.error = error

    async def stream_chat(self, *args, **kwargs) -> AsyncIterator[StreamDelta]:
        if self.error:
            raise self.error
        for c in self.chunks:
            yield c


def _parse_sse(text: str) -> list[tuple[str, dict]]:
    events = []
    blocks = text.split("\n\n")
    for block in blocks:
        if not block.strip():
            continue
        event = None
        data = None
        for line in block.split("\n"):
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data = json.loads(line[5:].strip())
        if event and data is not None:
            events.append((event, data))
    return events


@pytest.fixture()
async def conv_id(client, auth_headers):
    r = await client.post("/api/conversations", headers=auth_headers, json={})
    return r.json()["id"]


async def test_stream_success(client, auth_headers, conv_id, monkeypatch):
    fake = FakeDeepSeekClient()

    async def _fake_stream(db, user_id, body, request, client=None):
        from app.services import chat_service as cs

        async for chunk in cs.stream_chat(db, user_id, body, request, client=fake):
            yield chunk

    from app.api.routes import chat as chat_route
    from app.services import chat_service as cs

    monkeypatch.setattr(cs, "DeepSeekClient", lambda: fake)
    # Also patch search to avoid network
    async def _no_search(query, limit=5):
        return [{"title": "t", "url": "https://example.com", "snippet": "s"}]

    monkeypatch.setattr(
        "app.services.search_service.web_search", _no_search
    )

    r = await client.post(
        "/api/chat/stream",
        headers=auth_headers,
        json={
            "conversation_id": conv_id,
            "content": "打个招呼",
            "model": "deepseek-reasoner",
            "web_search": True,
        },
    )
    assert r.status_code == 200
    events = _parse_sse(r.text)
    names = [e[0] for e in events]
    assert "search" in names
    assert "reasoning" in names
    assert "delta" in names
    assert "done" in names
    assert names[-1] == "done"

    # 消息已落库
    r = await client.get(
        f"/api/conversations/{conv_id}/messages", headers=auth_headers
    )
    items = r.json()["items"]
    assert len(items) == 2
    assert items[0]["role"] == "user"
    assert items[1]["role"] == "assistant"
    assert "你好" in items[1]["content"]
    assert items[1]["reasoning_content"]


async def test_stream_upstream_error_rollback(client, auth_headers, conv_id, monkeypatch):
    fake = FakeDeepSeekClient(error=UpstreamError("upstream_429", "限流"))

    monkeypatch.setattr(
        "app.services.chat_service.DeepSeekClient", lambda: fake
    )

    r = await client.post(
        "/api/chat/stream",
        headers=auth_headers,
        json={"conversation_id": conv_id, "content": "失败用例"},
    )
    assert r.status_code == 200
    events = _parse_sse(r.text)
    assert events[-1][0] == "error"
    assert events[-1][1]["rollback"] is True

    r = await client.get(
        f"/api/conversations/{conv_id}/messages", headers=auth_headers
    )
    assert r.json()["items"] == []
