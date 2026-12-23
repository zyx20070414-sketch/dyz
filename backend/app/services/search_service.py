"""联网搜索：快速多源检索 + 静默注入服务器时间。"""
from __future__ import annotations

import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone
from html import unescape
from urllib.parse import quote_plus, unquote

import httpx

logger = logging.getLogger(__name__)

TZ = timezone(timedelta(hours=8), name="Asia/Shanghai")
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)
WEEKDAYS = ("星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日")
SEARCH_BUDGET_SEC = 3.5

_GREETINGS = {
    "你好",
    "您好",
    "嗨",
    "哈喽",
    "hello",
    "hi",
    "hey",
    "早上好",
    "中午好",
    "下午好",
    "晚上好",
    "在吗",
    "在不在",
}

_TIME_HINT = re.compile(
    r"(今天|明天|昨天|星期|周几|几号|日期|几点|现在|时间|realtime|date|today|tomorrow)",
    re.I,
)
_QUESTION_HINT = re.compile(
    r"[?？]|什么|谁|哪|怎么|为何|为什么|多少|是不是|如何|怎样|吗|呢|介绍|讲解|对比"
)


def now_beijing() -> datetime:
    return datetime.now(TZ)


def format_now_cn() -> str:
    now = now_beijing()
    return (
        f"{now.year}年{now.month}月{now.day}日 "
        f"{WEEKDAYS[now.weekday()]} "
        f"{now.strftime('%H:%M:%S')}（北京时间）"
    )


def is_time_query(query: str) -> bool:
    return bool(_TIME_HINT.search(query or ""))


def should_skip_external_search(query: str) -> bool:
    """寒暄、极短无意义输入不触发外网检索，避免乱搜昵称/乱码。"""
    q = (query or "").strip()
    if not q:
        return True
    if q.lower() in _GREETINGS or q in _GREETINGS:
        return True
    # 明确问句 / 时间问题 → 需要搜
    if is_time_query(q) or _QUESTION_HINT.search(q):
        return False
    # 很短且不像问句（如 nihao1、asdf）
    if len(q) <= 10 and re.fullmatch(r"[\w\-]+", q, flags=re.UNICODE):
        return True
    return False


def realtime_system_prompt() -> str:
    """静默注入时间：仅在被问及时使用，不要求每句都提日期。"""
    return (
        f"当前服务器时间：{format_now_cn()}。\n"
        "仅当用户询问日期、时间、星期等相关问题时，用上述时间准确回答；"
        "普通闲聊、翻译、写作等任务不要主动提及日期或时间。"
    )


def _strip_tags(html: str) -> str:
    text = re.sub(r"<[^>]+>", " ", html)
    text = unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _parse_ddg_results(html: str, limit: int = 5) -> list[dict]:
    results: list[dict] = []
    pattern = re.compile(
        r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)</a>'
        r'.*?(?:<a[^>]+class="result__snippet"[^>]*>(.*?)</a>|'
        r'<div[^>]+class="result__snippet"[^>]*>(.*?)</div>)',
        re.DOTALL | re.IGNORECASE,
    )
    for match in pattern.finditer(html):
        href, title_html, snip_a, snip_b = match.groups()
        snippet_html = snip_a or snip_b or ""
        url = href
        m = re.search(r"uddg=([^&]+)", href)
        if m:
            url = unquote(m.group(1))
        results.append(
            {
                "title": _strip_tags(title_html)[:200],
                "url": url,
                "snippet": _strip_tags(snippet_html)[:400],
            }
        )
        if len(results) >= limit:
            break
    return results


async def _search_ddg_instant(client: httpx.AsyncClient, query: str) -> list[dict]:
    resp = await client.get(
        "https://api.duckduckgo.com/",
        params={"q": query, "format": "json", "no_html": "1", "skip_disambig": "1"},
    )
    if resp.status_code != 200:
        return []
    data = resp.json()
    results: list[dict] = []
    if data.get("AbstractText"):
        results.append(
            {
                "title": data.get("Heading") or "摘要",
                "url": data.get("AbstractURL") or "https://duckduckgo.com",
                "snippet": data["AbstractText"][:400],
            }
        )
    for topic in (data.get("RelatedTopics") or [])[:5]:
        if "Text" in topic and "FirstURL" in topic:
            results.append(
                {
                    "title": topic["Text"][:80],
                    "url": topic["FirstURL"],
                    "snippet": topic["Text"][:400],
                }
            )
    return results[:5]


async def _search_bing(client: httpx.AsyncClient, query: str) -> list[dict]:
    url = f"https://www.bing.com/search?q={quote_plus(query)}&setlang=zh-CN"
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "zh-CN,zh;q=0.9"}
    resp = await client.get(url, headers=headers)
    if resp.status_code != 200:
        return []
    blocks = re.findall(
        r'<li class="b_algo".*?</li>',
        resp.text,
        flags=re.DOTALL | re.IGNORECASE,
    )
    results: list[dict] = []
    for block in blocks:
        m = re.search(
            r'<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>',
            block,
            flags=re.DOTALL | re.IGNORECASE,
        )
        if not m:
            continue
        url_href, title_html = m.groups()
        snip_m = re.search(r"<p[^>]*>(.*?)</p>", block, flags=re.DOTALL | re.IGNORECASE)
        results.append(
            {
                "title": _strip_tags(title_html)[:200],
                "url": url_href,
                "snippet": _strip_tags(snip_m.group(1))[:400] if snip_m else "",
            }
        )
        if len(results) >= 5:
            break
    return results


async def web_search(query: str, limit: int = 5) -> list[dict]:
    query = query.strip()
    if not query or should_skip_external_search(query):
        return []

    async def _run() -> list[dict]:
        timeout = httpx.Timeout(2.5, connect=1.5)
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            for searcher in (_search_ddg_instant, _search_bing):
                try:
                    results = await searcher(client, query)
                    if results:
                        return results[:limit]
                except Exception as exc:  # noqa: BLE001
                    logger.warning("web_search %s failed: %s", searcher.__name__, exc)
        return []

    try:
        return await asyncio.wait_for(_run(), timeout=SEARCH_BUDGET_SEC)
    except asyncio.TimeoutError:
        logger.warning("web_search timed out after %.1fs", SEARCH_BUDGET_SEC)
        return []


def format_search_context(results: list[dict], query: str = "") -> str:
    lines = [realtime_system_prompt()]
    if not results:
        return "\n".join(lines)

    lines.append(
        "下面是联网搜索结果，仅在与用户问题真正相关时参考；"
        "若不相关请完全忽略，像正常聊天一样回答，不要复述无关链接或账号。"
        "不要在回答里主动罗列「搜索来源」，也不要无故提及今天日期。"
    )
    if query:
        lines.append(f"用户问题：{query}")
    for i, item in enumerate(results, 1):
        lines.append(
            f"{i}. {item.get('title', '')}\n"
            f"   链接: {item.get('url', '')}\n"
            f"   摘要: {item.get('snippet', '')}"
        )
    return "\n".join(lines)
