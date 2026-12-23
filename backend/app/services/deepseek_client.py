"""DeepSeek API 流式客户端。"""
from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


class UpstreamError(Exception):
    def __init__(self, code: str, message: str):
        self.code = code
        self.message = message
        super().__init__(f"{code}: {message}")


@dataclass
class StreamDelta:
    content: str = ""
    reasoning_content: str = ""
    usage: dict[str, int] | None = None
    finished: bool = False


class DeepSeekClient:
    def __init__(self, api_key: str | None = None, base_url: str | None = None):
        self.api_key = api_key if api_key is not None else settings.DEEPSEEK_API_KEY
        self.base_url = (base_url or settings.DEEPSEEK_BASE_URL).rstrip("/")
        self.timeout = settings.DEEPSEEK_TIMEOUT

    async def stream_chat(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str = "deepseek-chat",
        temperature: float = 1.0,
        max_tokens: int = 4096,
    ) -> AsyncIterator[StreamDelta]:
        if not self.api_key or self.api_key.startswith("sk-xxxx"):
            raise UpstreamError("missing_api_key", "未配置有效的 DEEPSEEK_API_KEY")

        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        # reasoner 模型不接受 temperature
        body: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "stream": True,
            "max_tokens": max_tokens,
            "stream_options": {"include_usage": True},
        }
        if model != "deepseek-reasoner":
            body["temperature"] = temperature

        async with httpx.AsyncClient(timeout=httpx.Timeout(self.timeout, connect=10.0)) as client:
            try:
                async with client.stream("POST", url, headers=headers, json=body) as resp:
                    if resp.status_code == 429:
                        raise UpstreamError("upstream_429", "上游限流，请稍后重试")
                    if resp.status_code == 402:
                        raise UpstreamError("upstream_402", "上游账户余额不足")
                    if resp.status_code >= 400:
                        text = await resp.aread()
                        raise UpstreamError(
                            f"upstream_{resp.status_code}",
                            text.decode("utf-8", errors="ignore")[:500] or "上游请求失败",
                        )

                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            yield StreamDelta(finished=True)
                            return
                        try:
                            payload = json.loads(data)
                        except json.JSONDecodeError:
                            continue

                        usage = payload.get("usage")
                        choices = payload.get("choices") or []
                        if not choices:
                            if usage:
                                yield StreamDelta(
                                    usage={
                                        "prompt_tokens": usage.get("prompt_tokens", 0),
                                        "completion_tokens": usage.get("completion_tokens", 0),
                                    }
                                )
                            continue

                        delta = choices[0].get("delta") or {}
                        yield StreamDelta(
                            content=delta.get("content") or "",
                            reasoning_content=delta.get("reasoning_content") or "",
                            usage=(
                                {
                                    "prompt_tokens": usage.get("prompt_tokens", 0),
                                    "completion_tokens": usage.get("completion_tokens", 0),
                                }
                                if usage
                                else None
                            ),
                        )
            except UpstreamError:
                raise
            except httpx.TimeoutException as exc:
                raise UpstreamError("upstream_timeout", "上游请求超时") from exc
            except httpx.HTTPError as exc:
                logger.exception("DeepSeek HTTP error")
                raise UpstreamError("upstream_network", f"网络错误: {exc}") from exc
