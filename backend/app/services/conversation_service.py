"""会话与消息业务逻辑。"""
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import Conversation
from app.models.message import Message, MessageRole
from app.schemas.conversation import (
    ConversationCreate,
    ConversationListOut,
    ConversationOut,
    ConversationUpdate,
    MessageListOut,
    MessageOut,
)


async def get_owned_conversation(
    db: AsyncSession, conversation_id: int, user_id: int
) -> Conversation:
    conv = await db.get(Conversation, conversation_id)
    if conv is None or conv.is_deleted or conv.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="会话不存在")
    return conv


async def create_conversation(
    db: AsyncSession, user_id: int, data: ConversationCreate
) -> ConversationOut:
    conv = Conversation(
        user_id=user_id,
        title=data.title or "新对话",
        model=data.model or "deepseek-chat",
        temperature=Decimal("1.00"),
        max_tokens=4096,
        is_pinned=False,
        is_deleted=False,
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return ConversationOut.model_validate(conv)


async def list_conversations(
    db: AsyncSession,
    user_id: int,
    page: int = 1,
    size: int = 20,
    keyword: str | None = None,
) -> ConversationListOut:
    page = max(page, 1)
    size = min(max(size, 1), 100)

    base = select(Conversation).where(
        Conversation.user_id == user_id,
        Conversation.is_deleted.is_(False),
    )
    if keyword:
        base = base.where(Conversation.title.ilike(f"%{keyword}%"))

    total = (
        await db.execute(select(func.count()).select_from(base.subquery()))
    ).scalar_one()

    rows = (
        await db.execute(
            base.order_by(
                Conversation.is_pinned.desc(),
                Conversation.updated_at.desc(),
            )
            .offset((page - 1) * size)
            .limit(size)
        )
    ).scalars().all()

    items: list[ConversationOut] = []
    for conv in rows:
        last = (
            await db.execute(
                select(Message)
                .where(Message.conversation_id == conv.id)
                .order_by(Message.id.desc())
                .limit(1)
            )
        ).scalars().first()
        out = ConversationOut.model_validate(conv)
        if last:
            out.last_message = last.content[:80]
        items.append(out)

    return ConversationListOut(items=items, total=total, page=page, size=size)


async def get_conversation(
    db: AsyncSession, conversation_id: int, user_id: int
) -> ConversationOut:
    conv = await get_owned_conversation(db, conversation_id, user_id)
    return ConversationOut.model_validate(conv)


async def update_conversation(
    db: AsyncSession, conversation_id: int, user_id: int, data: ConversationUpdate
) -> ConversationOut:
    conv = await get_owned_conversation(db, conversation_id, user_id)
    payload = data.model_dump(exclude_unset=True)
    if "temperature" in payload and payload["temperature"] is not None:
        payload["temperature"] = Decimal(str(payload["temperature"]))
    for key, value in payload.items():
        setattr(conv, key, value)
    await db.commit()
    await db.refresh(conv)
    return ConversationOut.model_validate(conv)


async def soft_delete_conversation(
    db: AsyncSession, conversation_id: int, user_id: int
) -> None:
    conv = await get_owned_conversation(db, conversation_id, user_id)
    conv.is_deleted = True
    await db.commit()


async def list_messages(
    db: AsyncSession,
    conversation_id: int,
    user_id: int,
    before_id: int | None = None,
    size: int = 50,
) -> MessageListOut:
    await get_owned_conversation(db, conversation_id, user_id)
    size = min(max(size, 1), 100)

    q = select(Message).where(Message.conversation_id == conversation_id)
    if before_id is not None:
        q = q.where(Message.id < before_id)

    rows = (
        await db.execute(q.order_by(Message.id.desc()).limit(size + 1))
    ).scalars().all()

    has_more = len(rows) > size
    rows = list(reversed(rows[:size]))
    return MessageListOut(
        items=[MessageOut.model_validate(m) for m in rows],
        has_more=has_more,
    )


async def delete_message(
    db: AsyncSession, message_id: int, user_id: int
) -> None:
    msg = await db.get(Message, message_id)
    if msg is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="消息不存在")
    await get_owned_conversation(db, msg.conversation_id, user_id)
    await db.delete(msg)
    await db.commit()


async def maybe_update_title_from_first_message(
    db: AsyncSession, conv: Conversation, content: str
) -> None:
    """首条用户消息后，用前 20 字更新标题。"""
    if conv.title != "新对话":
        return
    count = (
        await db.execute(
            select(func.count())
            .select_from(Message)
            .where(
                Message.conversation_id == conv.id,
                Message.role == MessageRole.user,
            )
        )
    ).scalar_one()
    if count <= 1:
        conv.title = content.strip()[:20] or "新对话"
        await db.commit()
