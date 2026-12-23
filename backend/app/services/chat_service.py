"""聊天服务：上下文组装、SSE 生成、落库、停止处理。"""
from __future__ import annotations

import logging
import time
from collections.abc import AsyncIterator
from decimal import Decimal
from typing import Any

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.conversation import Conversation
from app.models.message import Message, MessageRole
from app.schemas.conversation import ChatStreamRequest
from app.services import conversation_service, search_service
from app.services.deepseek_client import DeepSeekClient, UpstreamError
from app.utils.sse import format_sse

logger = logging.getLogger(__name__)


def _estimate_tokens(text: str) -> int:
    # 粗估：中文约 1.5 字/token，英文约 4 字/token —— 取偏保守的 len/2
    return max(1, len(text) // 2)


def _build_messages(
    conv: Conversation,
    history: list[Message],
    search_context: str = "",
    *,
    inject_realtime: bool = True,
) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = []
    system_parts: list[str] = []
    if conv.system_prompt:
        system_parts.append(conv.system_prompt)
    if search_context:
        system_parts.append(search_context)
    elif inject_realtime:
        system_parts.append(search_service.realtime_system_prompt())
    if system_parts:
        messages.append({"role": "system", "content": "\n\n".join(system_parts)})

    total_tokens = sum(_estimate_tokens(m.get("content", "")) for m in messages)
    # 从旧到新，超出窗口时丢弃最早的
    selected: list[Message] = []
    for msg in reversed(history):
        cost = _estimate_tokens(msg.content)
        if len(selected) >= settings.CONTEXT_MAX_MESSAGES:
            break
        if total_tokens + cost > settings.CONTEXT_MAX_TOKENS:
            break
        selected.append(msg)
        total_tokens += cost
    selected.reverse()

    for msg in selected:
        messages.append({"role": msg.role.value, "content": msg.content})
    return messages


async def stream_chat(
    db: AsyncSession,
    user_id: int,
    body: ChatStreamRequest,
    request: Request,
    client: DeepSeekClient | None = None,
) -> AsyncIterator[str]:
    conv = await conversation_service.get_owned_conversation(
        db, body.conversation_id, user_id
    )

    # 更新会话参数（若请求携带）
    if body.model:
        conv.model = body.model
    if body.temperature is not None and conv.model != "deepseek-reasoner":
        conv.temperature = Decimal(str(body.temperature))
    if body.max_tokens is not None:
        conv.max_tokens = body.max_tokens
    await db.commit()
    await db.refresh(conv)

    user_msg = Message(
        conversation_id=conv.id,
        role=MessageRole.user,
        content=body.content,
        finished=True,
    )
    db.add(user_msg)
    await db.commit()
    await db.refresh(user_msg)
    await conversation_service.maybe_update_title_from_first_message(
        db, conv, body.content
    )

    search_results: list[dict] = []
    search_context = ""
    if body.web_search:
        try:
            search_results = await search_service.web_search(body.content, limit=5)
        except Exception as exc:  # noqa: BLE001
            logger.warning("search degraded: %s", exc)
            search_results = []
        search_context = search_service.format_search_context(
            search_results, query=body.content
        )
        # 仅展示真正搜到的网页；时间类问题可附带服务器时间卡片
        display: list[dict] = list(search_results)
        if search_service.is_time_query(body.content):
            display = [
                {
                    "title": "服务器实时时间（北京时间）",
                    "url": "",
                    "snippet": search_service.format_now_cn(),
                },
                *display,
            ]
        if display:
            yield format_sse("search", {"results": display})
    else:
        # 未开联网也静默带上时间，仅用于答「今天几号」
        search_context = search_service.realtime_system_prompt()

    history = (
        await db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.id.asc())
        )
    ).scalars().all()

    messages = _build_messages(conv, list(history), search_context=search_context)
    ds = client or DeepSeekClient()

    content_buf = ""
    reasoning_buf = ""
    usage: dict[str, int] | None = None
    finished = True
    assistant_saved = False
    last_ping = time.monotonic()
    _ = request  # 保留参数：客户端 abort 时由 ASGI 取消生成器

    try:
        async for delta in ds.stream_chat(
            messages,
            model=conv.model,
            temperature=float(conv.temperature),
            max_tokens=conv.max_tokens,
        ):
            # 心跳：防止反向代理空闲断开
            now = time.monotonic()
            if now - last_ping >= 15:
                yield format_sse("ping", {})
                last_ping = now

            if delta.usage:
                usage = delta.usage
            if delta.content:
                content_buf += delta.content
                yield format_sse("delta", {"content": delta.content})
            if delta.reasoning_content:
                reasoning_buf += delta.reasoning_content
                yield format_sse("reasoning", {"content": delta.reasoning_content})
            if delta.finished:
                break

        assistant = Message(
            conversation_id=conv.id,
            role=MessageRole.assistant,
            content=content_buf or "(已停止生成)",
            reasoning_content=reasoning_buf or None,
            prompt_tokens=usage.get("prompt_tokens") if usage else None,
            completion_tokens=usage.get("completion_tokens") if usage else None,
            finished=finished and bool(content_buf),
        )
        db.add(assistant)
        conv.title = conv.title  # touch updated_at
        await db.commit()
        await db.refresh(assistant)
        assistant_saved = True

        yield format_sse(
            "done",
            {
                "message_id": assistant.id,
                "usage": usage or {"prompt_tokens": 0, "completion_tokens": 0},
                "finished": assistant.finished,
                "title": conv.title,
            },
        )
    except GeneratorExit:
        finished = False
        if not assistant_saved and (content_buf or reasoning_buf):
            try:
                partial = Message(
                    conversation_id=conv.id,
                    role=MessageRole.assistant,
                    content=content_buf or "(已停止生成)",
                    reasoning_content=reasoning_buf or None,
                    finished=False,
                )
                db.add(partial)
                await db.commit()
            except Exception:  # noqa: BLE001
                await db.rollback()
        raise
    except UpstreamError as exc:
        try:
            await db.delete(user_msg)
            await db.commit()
        except Exception:  # noqa: BLE001
            await db.rollback()
        yield format_sse(
            "error",
            {"code": exc.code, "message": exc.message, "rollback": True},
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("stream_chat failed")
        if not assistant_saved and (content_buf or reasoning_buf):
            try:
                partial = Message(
                    conversation_id=conv.id,
                    role=MessageRole.assistant,
                    content=content_buf or "(生成中断)",
                    reasoning_content=reasoning_buf or None,
                    finished=False,
                )
                db.add(partial)
                await db.commit()
            except Exception:  # noqa: BLE001
                await db.rollback()
        yield format_sse(
            "error",
            {"code": "internal_error", "message": str(exc), "rollback": False},
        )
