"""会话与消息相关 Pydantic schema。"""
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=32)


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=100)
    is_pinned: bool | None = None
    model: str | None = Field(default=None, max_length=32)
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int | None = Field(default=None, ge=1, le=8192)
    system_prompt: str | None = None


class ConversationOut(BaseModel):
    id: int
    title: str
    model: str
    system_prompt: str | None = None
    temperature: Decimal
    max_tokens: int
    is_pinned: bool
    created_at: datetime
    updated_at: datetime
    last_message: str | None = None

    model_config = {"from_attributes": True}


class ConversationListOut(BaseModel):
    items: list[ConversationOut]
    total: int
    page: int
    size: int


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    role: str
    content: str
    reasoning_content: str | None = None
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    finished: bool
    created_at: datetime
    search_results: list[dict] | None = None

    model_config = {"from_attributes": True}


class MessageListOut(BaseModel):
    items: list[MessageOut]
    has_more: bool


class ModelInfo(BaseModel):
    id: str
    name: str
    description: str = ""


class ChatStreamRequest(BaseModel):
    conversation_id: int
    content: str = Field(..., min_length=1, max_length=16000)
    model: str | None = None
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int | None = Field(default=None, ge=1, le=8192)
    web_search: bool = False
