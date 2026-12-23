"""SSE 事件格式化工具。"""
import json
from typing import Any


def format_sse(event: str, data: Any) -> str:
    """将 event + data 格式化为 SSE 文本块。"""
    payload = json.dumps(data, ensure_ascii=False, default=str)
    return f"event: {event}\ndata: {payload}\n\n"
